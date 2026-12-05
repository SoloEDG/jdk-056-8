import type {
  CrossAdd,
  RangeLink,
  RangeReading,
  Scenario,
  Vec2,
  GroupTrack,
  AircraftSpec,
} from "./types";
import { mulberry32 } from "./prng";

export const T_MAX = 48;
export const FRAME_DT = 0.5;
export const DEFAULT_SAFE_DISTANCE = 7;
export const DEFAULT_ANCHOR_BIAS = 1.5;
export const DEFAULT_RANGE_ERROR = 0.5;
/** 交汇保持时窗：跨组测距在该静稳阶段内持续有效 */
export const RENDEZVOUS_WINDOW: [number, number] = [20, 38];
/** 舞台遮挡东锚的时窗 */
export const STAGE_OCCLUSION: [number, number] = [18, 34];

const GROUP_A: GroupTrack = {
  id: "A",
  name: "甲队 · 星羽组",
  short: "甲 A",
  color: "#67e8f9",
  keyframes: [
    { t: 0, center: { x: -24, y: 5 } },
    { t: 8, center: { x: -24, y: 5 } },
    { t: 20, center: { x: -10, y: 0 } },
    { t: 38, center: { x: -10, y: 0 } },
    { t: 48, center: { x: -24, y: 5 } },
  ],
};

const GROUP_B: GroupTrack = {
  id: "B",
  name: "乙队 · 流光组",
  short: "乙 B",
  color: "#c4b5fd",
  keyframes: [
    { t: 0, center: { x: 24, y: -5 } },
    { t: 8, center: { x: 24, y: -5 } },
    { t: 20, center: { x: 10, y: 0 } },
    { t: 38, center: { x: 10, y: 0 } },
    { t: 48, center: { x: 24, y: -5 } },
  ],
};

/**
 * 六架飞机：甲队 A1–A3、乙队 B1–B3。
 * A1 / B1 是相向的领机（跨组最近对）。
 * B3 为纯相对节点：无独立绝对定位，只靠 B1/B2 的机间测距解算。
 */
const AIRCRAFT: AircraftSpec[] = [
  { id: "A1", name: "甲-01 领机", group: "A", local: { x: 5.5, y: 0 } },
  { id: "A2", name: "甲-02 左翼", group: "A", local: { x: -4, y: 5.2 } },
  { id: "A3", name: "甲-03 右翼", group: "A", local: { x: -4, y: -5.2 } },
  { id: "B1", name: "乙-01 领机", group: "B", local: { x: -5.5, y: 0 } },
  { id: "B2", name: "乙-02 左翼", group: "B", local: { x: 4, y: 5.2 } },
  {
    id: "B3",
    name: "乙-03 相对节点",
    group: "B",
    local: { x: 4, y: -5.2 },
    relativeOnly: true,
  },
];

/** 四个地面定位锚点；东锚在舞台遮挡时窗内不可用 */
const ANCHORS: Scenario["anchors"] = [
  { id: "AN-WN", name: "西北锚 W1", pos: { x: -38, y: 15 }, windows: [[0, 48]] },
  { id: "AN-WS", name: "西南锚 W2", pos: { x: -38, y: -24 }, windows: [[0, 48]] },
  { id: "AN-EN", name: "东北锚 E1", pos: { x: 38, y: 15 }, windows: [[0, 18], [34, 48]] },
  { id: "AN-ES", name: "东南锚 E2", pos: { x: 38, y: -24 }, windows: [[0, 18], [34, 48]] },
];

const INTERNAL_LINKS: RangeLink[] = [
  { id: "L-A12", a: "A1", b: "A2", scope: "intra-A", nativeError: DEFAULT_RANGE_ERROR, window: [0, T_MAX] },
  { id: "L-A13", a: "A1", b: "A3", scope: "intra-A", nativeError: DEFAULT_RANGE_ERROR, window: [0, T_MAX] },
  { id: "L-A23", a: "A2", b: "A3", scope: "intra-A", nativeError: DEFAULT_RANGE_ERROR, window: [0, T_MAX] },
  { id: "L-B12", a: "B1", b: "B2", scope: "intra-B", nativeError: DEFAULT_RANGE_ERROR, window: [0, T_MAX] },
  { id: "L-B13", a: "B1", b: "B3", scope: "intra-B", nativeError: DEFAULT_RANGE_ERROR, window: [0, T_MAX] },
  { id: "L-B23", a: "B2", b: "B3", scope: "intra-B", nativeError: DEFAULT_RANGE_ERROR, window: [0, T_MAX] },
];

export const CROSS_LINK_ID = "L-CROSS";
export const CROSS_PAIR: [string, string] = ["A1", "B1"];

export function sampleTrack(group: GroupTrack, t: number): Vec2 {
  const kf = group.keyframes;
  if (t <= kf[0].t) return { ...kf[0].center };
  for (let i = 0; i < kf.length - 1; i++) {
    const p = kf[i];
    const q = kf[i + 1];
    if (t >= p.t && t <= q.t) {
      const u = q.t === p.t ? 0 : (t - p.t) / (q.t - p.t);
      return { x: p.center.x + (q.center.x - p.center.x) * u, y: p.center.y + (q.center.y - p.center.y) * u };
    }
  }
  return { ...kf[kf.length - 1].center };
}

/** 隐藏真值：锚点坐标系存在共用偏差 b，各组另有独立实现偏移 w_g */
const TRUTH = {
  bias: { x: 0.8, y: 0.6 } as Vec2,
  w: {
    A: { x: -0.7, y: 0.3 },
    B: { x: 0.6, y: -0.4 },
  } as Record<GroupTrack["id"], Vec2>,
};

export function truthPosition(scn: Scenario, aircraftId: string, t: number): Vec2 {
  const ac = scn.aircraft.find((item) => item.id === aircraftId)!;
  const center = sampleTrack(scn.groups[ac.group], t);
  const b = scn.truth.bias;
  const w = scn.truth.w[ac.group];
  return {
    x: center.x + ac.local.x - b.x + w.x,
    y: center.y + ac.local.y - b.y + w.y,
  };
}

/** 相位时刻的规程测距原始记录（距离在刚性组内不随平移变化，噪声逐次独立） */
const SCHEDULE_TIMES = [0, 8, 20, 38, 48];

function buildScheduleReadings(scn: Scenario): RangeReading[] {
  const readings: RangeReading[] = [];
  INTERNAL_LINKS.forEach((link, li) => {
    SCHEDULE_TIMES.forEach((t, pi) => {
      const rng = mulberry32(0x51a7 + li * 131 + pi * 17);
      const p = truthPosition(scn, link.a, t);
      const q = truthPosition(scn, link.b, t);
      const trueDistance = Math.hypot(p.x - q.x, p.y - q.y);
      const noise = (rng() * 2 - 1) * link.nativeError * 0.85;
      readings.push({
        id: `R-${link.id.slice(2)}-${String(pi + 1).padStart(2, "0")}`,
        linkId: link.id,
        t,
        value: Math.round((trueDistance + noise) * 100) / 100,
        error: link.nativeError,
        origin: "schedule",
        note: "规程机间测距",
      });
    });
  });
  return readings;
}

let cached: Scenario | null = null;

export function getScenario(): Scenario {
  if (cached) return cached;
  const scn: Scenario = {
    name: "夜场双组交汇 · 锚点遮挡研判场景",
    tMax: T_MAX,
    dt: FRAME_DT,
    stage: {
      rect: { x: -11, y: -21, w: 22, h: 10 },
      label: "舞台 / 棚架（地面遮挡体）",
      occlusion: STAGE_OCCLUSION,
      blockedAnchors: ["AN-EN", "AN-ES"],
    },
    anchors: ANCHORS,
    aircraft: AIRCRAFT,
    groups: { A: GROUP_A, B: GROUP_B },
    links: INTERNAL_LINKS,
    scheduleReadings: [],
    truth: TRUTH,
  };
  scn.scheduleReadings = buildScheduleReadings(scn);
  cached = scn;
  return scn;
}

/** 操作员新增跨组测距的原始读数：由隐藏真值 + 有界噪声生成，保证故事自洽 */
export function makeCrossReading(scn: Scenario, add: CrossAdd): RangeReading {
  const rng = mulberry32(0xc055 ^ Math.round(add.t * 1000));
  const p = truthPosition(scn, CROSS_PAIR[0], add.t);
  const q = truthPosition(scn, CROSS_PAIR[1], add.t);
  const trueDistance = Math.hypot(p.x - q.x, p.y - q.y);
  const noise = (rng() * 2 - 1) * add.error * 0.8;
  return {
    id: "R-OP-CROSS-01",
    linkId: CROSS_LINK_ID,
    t: add.t,
    value: Math.round((trueDistance + noise) * 100) / 100,
    error: add.error,
    origin: "operator",
    note: "操作员新增跨组测距",
  };
}

/** 新增跨组链路的可用时窗：静稳交汇段内持续有效，机动段只约束当时帧 */
export function crossWindowFor(t: number): [number, number] {
  const [rs, re] = RENDEZVOUS_WINDOW;
  if (t >= rs && t <= re) return [t, re];
  return [t, t];
}

export function buildLinks(add: CrossAdd | null): RangeLink[] {
  if (!add) return INTERNAL_LINKS;
  return [
    ...INTERNAL_LINKS,
    {
      id: CROSS_LINK_ID,
      a: CROSS_PAIR[0],
      b: CROSS_PAIR[1],
      scope: "cross",
      nativeError: add.error,
      window: crossWindowFor(add.t),
    },
  ];
}

export function buildReadings(scn: Scenario, add: CrossAdd | null): RangeReading[] {
  return add ? [...scn.scheduleReadings, makeCrossReading(scn, add)] : scn.scheduleReadings;
}

export function frameTimes(tMax = T_MAX, dt = FRAME_DT): number[] {
  const count = Math.round(tMax / dt);
  return Array.from({ length: count + 1 }, (_, i) => Math.round(i * dt * 100) / 100);
}

/** 把任意播放时刻量化到分析帧网格 */
export function quantizeTime(t: number, dt = FRAME_DT, tMax = T_MAX): number {
  const clamped = Math.max(0, Math.min(tMax, t));
  return Math.round(clamped / dt) * dt;
}
