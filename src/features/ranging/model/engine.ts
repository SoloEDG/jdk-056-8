import type {
  AnalysisParams,
  Config,
  FrameAnalysis,
  PairVerdict,
  RangeLink,
  RangeReading,
  Scenario,
  Statement,
  Vec2,
  VerdictStatus,
} from "./types";
import { pairKey } from "./types";
import { dist2, hashSeed, mulberry32, sampleDisk, fmt } from "./prng";
import { frameTimes, sampleTrack } from "./scenario";

export const ENSEMBLE_SIZE = 180;
const PROJECT_SWEEPS = 6;

const STATUS_RANK: Record<VerdictStatus, number> = {
  "proven-safe": 0,
  uncertain: 1,
  "proven-risk": 2,
};

export function worstStatus(statuses: VerdictStatus[]): VerdictStatus {
  return statuses.reduce<VerdictStatus>(
    (worst, s) => (STATUS_RANK[s] > STATUS_RANK[worst] ? s : worst),
    "proven-safe",
  );
}

function latestReading(readings: RangeReading[], linkId: string, t: number): RangeReading | undefined {
  let current: RangeReading | undefined;
  for (const reading of readings) {
    if (reading.linkId === linkId && reading.t <= t + 1e-9) {
      if (!current || reading.t > current.t) current = reading;
    }
  }
  return current;
}

interface ActiveConstraint {
  key: string;
  a: string;
  b: string;
  reading: RangeReading;
  lo: number;
  hi: number;
}

/** 交替投影：把一组联合解释投影到全部在窗测距环带上（稀疏图，收敛稳定） */
function projectOntoRanges(positions: Record<string, Vec2>, constraints: ActiveConstraint[]): void {
  for (let sweep = 0; sweep < PROJECT_SWEEPS; sweep++) {
    for (const c of constraints) {
      const p = positions[c.a];
      const q = positions[c.b];
      let dx = q.x - p.x;
      let dy = q.y - p.y;
      let d = Math.hypot(dx, dy);
      if (d < 1e-9) {
        dx = 1;
        dy = 0;
        d = 1;
      }
      const ux = dx / d;
      const uy = dy / d;
      if (d < c.lo) {
        const delta = (c.lo - d) / 2;
        p.x -= ux * delta;
        p.y -= uy * delta;
        q.x += ux * delta;
        q.y += uy * delta;
      } else if (d > c.hi) {
        const delta = (d - c.hi) / 2;
        p.x += ux * delta;
        p.y += uy * delta;
        q.x -= ux * delta;
        q.y -= uy * delta;
      }
    }
  }
}

export function analyzeFrame(
  scn: Scenario,
  t: number,
  links: RangeLink[],
  readings: RangeReading[],
  params: AnalysisParams,
): FrameAnalysis {
  const aircraft = scn.aircraft;

  // ---- 目标（计划）图案在该时刻的标称位置 ----
  const nominal: Record<string, Vec2> = {};
  const groupCenter: Record<"A" | "B", Vec2> = {
    A: sampleTrack(scn.groups.A, t),
    B: sampleTrack(scn.groups.B, t),
  };
  for (const ac of aircraft) nominal[ac.id] = { x: groupCenter[ac.group].x + ac.local.x, y: groupCenter[ac.group].y + ac.local.y };

  // ---- 锚点可用时窗 ----
  const anchorStates = scn.anchors.map((anchor) => ({
    id: anchor.id,
    available: anchor.windows.some(([s, e]) => t >= s - 1e-9 && t <= e + 1e-9),
  }));
  const availableAnchors = anchorStates.filter((a) => a.available).length;
  const n = availableAnchors;
  const [occStart] = scn.stage.occlusion;
  const blockedDur = n < 4 ? Math.max(0, Math.min(16, t - occStart)) : 0;
  const baseFix = n >= 4 ? 0.7 : n === 2 ? 1.3 : 3.0;
  const drift = n < 4 ? Math.min(1.0, 0.07 * blockedDur) : 0;
  const independentRadius: Record<"A" | "B", number> = {
    A: baseFix + drift,
    B: baseFix + drift,
  };
  const thetaBound = n < 4 ? 0.02 : 0.012;

  // 每架飞机用于无测距对几何界的保守半径（不含共用锚偏——共用偏在机间距离中抵消）
  const radius: Record<string, number> = {};
  for (const ac of aircraft) {
    radius[ac.id] = independentRadius[ac.group] + thetaBound * Math.hypot(ac.local.x, ac.local.y);
  }

  // ---- 在窗链路与当前原始读数 ----
  const constraints: ActiveConstraint[] = [];
  const activeByKey = new Map<string, ActiveConstraint>();
  const activeReadingIds: string[] = [];
  let crossActive = false;
  let crossAddAt: number | undefined;
  for (const link of links) {
    const [ws, we] = link.window;
    if (t < ws - 1e-9 || t > we + 1e-9) continue;
    const reading = latestReading(readings, link.id, t);
    if (!reading) continue;
    const constraint: ActiveConstraint = {
      key: pairKey(link.a, link.b),
      a: link.a,
      b: link.b,
      reading,
      lo: reading.value - params.rangeError,
      hi: reading.value + params.rangeError,
    };
    constraints.push(constraint);
    activeByKey.set(constraint.key, constraint);
    activeReadingIds.push(reading.id);
    if (link.scope === "cross") {
      crossActive = true;
      crossAddAt = reading.t;
    }
  }

  // ---- 同一组联合可实现位置解释（所有层共用这一份） ----
  const seed = hashSeed(Math.round(t * 10));
  const configs: Config[] = [];
  for (let i = 0; i < ENSEMBLE_SIZE; i++) {
    const rng = mulberry32((seed ^ Math.imul(i + 1, 2654435761)) >>> 0);
    // 共用锚偏 b：同一解释内两个小组共享，整体平移、在机间距离中抵消
    const b = sampleDisk(rng, params.anchorBias);
    const wA = sampleDisk(rng, independentRadius.A);
    const wB = sampleDisk(rng, independentRadius.B);
    const thA = (rng() * 2 - 1) * thetaBound;
    const thB = (rng() * 2 - 1) * thetaBound;

    const positions: Record<string, Vec2> = {};
    for (const ac of aircraft) {
      const center = groupCenter[ac.group];
      const theta = ac.group === "A" ? thA : thB;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const lx = ac.local.x * cos - ac.local.y * sin;
      const ly = ac.local.x * sin + ac.local.y * cos;
      const w = ac.group === "A" ? wA : wB;
      positions[ac.id] = {
        x: center.x + lx - b.x + w.x,
        y: center.y + ly - b.y + w.y,
      };
    }
    projectOntoRanges(positions, constraints);

    const dist: Record<string, number> = {};
    for (let i2 = 0; i2 < aircraft.length; i2++) {
      for (let j = i2 + 1; j < aircraft.length; j++) {
        const a = aircraft[i2].id;
        const bId = aircraft[j].id;
        dist[pairKey(a, bId)] = dist2(positions[a], positions[bId]);
      }
    }
    configs.push({ positions, dist });
  }

  // ---- 15 个飞机对的风险边界裁决 ----
  const pairs: PairVerdict[] = [];
  for (let i = 0; i < aircraft.length; i++) {
    for (let j = i + 1; j < aircraft.length; j++) {
      const a = aircraft[i].id;
      const bId = aircraft[j].id;
      const key = pairKey(a, bId);
      const acA = aircraft[i];
      const acB = aircraft[j];
      const scope: PairVerdict["scope"] =
        acA.group === acB.group ? (acA.group === "A" ? "intra-A" : "intra-B") : "cross";
      const active = activeByKey.get(key);
      let certLo: number;
      let certHi: number;
      let measured = false;
      let reading: RangeReading | undefined;
      if (active) {
        measured = true;
        reading = active.reading;
        certLo = active.lo;
        certHi = active.hi;
      } else {
        const d0 = dist2(nominal[a], nominal[bId]);
        certLo = Math.max(0, d0 - radius[a] - radius[bId]);
        certHi = d0 + radius[a] + radius[bId];
      }
      const samples = configs.map((c) => c.dist[key]);
      const ensLo = Math.min(...samples);
      const ensHi = Math.max(...samples);
      const status: VerdictStatus =
        certLo >= params.safeDistance - 1e-9
          ? "proven-safe"
          : certHi < params.safeDistance - 1e-9
            ? "proven-risk"
            : "uncertain";
      pairs.push({ key, a, b: bId, scope, measured, reading, certLo, certHi, ensLo, ensHi, status });
    }
  }

  const overall = worstStatus(pairs.map((p) => p.status));
  const statements = buildStatements(scn, t, params, {
    anchorStates,
    availableAnchors,
    independentRadius,
    radius,
    pairs,
    crossActive,
    crossAddAt,
  });

  return {
    t,
    nominal,
    groupCenter,
    anchors: anchorStates,
    availableAnchors: n,
    independentRadius,
    radius,
    thetaBound,
    configs,
    pairs,
    overall,
    statements,
    activeReadingIds,
    crossActive,
    crossAddAt,
  };
}

interface StatementCtx {
  anchorStates: FrameAnalysis["anchors"];
  availableAnchors: number;
  independentRadius: Record<"A" | "B", number>;
  radius: Record<string, number>;
  pairs: PairVerdict[];
  crossActive: boolean;
  crossAddAt?: number;
}

function statement(text: string, tone: Statement["tone"]): Statement {
  return { text, tone };
}

function buildStatements(
  scn: Scenario,
  t: number,
  params: AnalysisParams,
  ctx: StatementCtx,
): Statement[] {
  const out: Statement[] = [];
  const D = params.safeDistance;
  const beta = params.anchorBias;
  const eps = params.rangeError;

  if (ctx.availableAnchors >= 4) {
    out.push(
      statement(
        `锚点时窗 ${ctx.availableAnchors}/4 在窗，绝对定位完整；锚点共用偏差界 β≤${fmt(beta)} m 仍会让整组图案共同平移。`,
        "info",
      ),
    );
  } else if (ctx.availableAnchors === 2) {
    const blockedNames = scn.stage.blockedAnchors
      .map((id) => scn.anchors.find((a) => a.id === id)?.name ?? id)
      .join("、");
    const [s, e] = scn.stage.occlusion;
    out.push(
      statement(
        `舞台遮挡 ${blockedNames}（时窗 ${fmt(s, 0)}–${fmt(e, 0)} s），仅剩 ${ctx.availableAnchors} 个锚点在窗，绝对定位降级为 ±${fmt(ctx.independentRadius.A)} m。`,
        "warn",
      ),
    );
  } else {
    out.push(statement("全部定位锚点不在可用时窗：飞机没有独立绝对位置，只能依赖机间测距与航位推算。", "bad"));
  }

  const devMax = beta + Math.max(...Object.values(ctx.radius));
  out.push(
    statement(
      `锚点共用偏差 β 为两组共享：图案绝对偏差域半径约 ${fmt(devMax)} m（可整体偏离目标）；该平移在机间距离中抵消，不削弱内部间距证明。`,
      "info",
    ),
  );

  for (const scope of ["intra-A", "intra-B"] as const) {
    const intra = ctx.pairs.filter((p) => p.scope === scope);
    const groupName = scope === "intra-A" ? "甲队" : "乙队";
    const bad = intra.filter((p) => p.status !== "proven-safe");
    const tightest = [...intra].sort((a, b) => a.certLo - b.certLo)[0];
    if (bad.length === 0) {
      out.push(
        statement(
          `${groupName}内部 ${intra.length} 对机间测距的保守下界均 ≥ D=${fmt(D)} m；最紧 ${tightest.a}–${tightest.b} 区间 [${fmt(tightest.certLo)}, ${fmt(tightest.certHi)}] m，内部安全间距已证明。`,
          "ok",
        ),
      );
    } else {
      const p = bad[0];
      out.push(
        statement(
          `${groupName}内部 ${p.a}–${p.b} 间距区间 [${fmt(p.certLo)}, ${fmt(p.certHi)}] m 与 D=${fmt(D)} 相交，内部仍有无法排除的接近。`,
          p.status === "proven-risk" ? "bad" : "warn",
        ),
      );
    }
  }

  const focus = ctx.pairs.find((p) => p.key === pairKey("A1", "B1"))!;
  if (ctx.crossActive && focus.reading) {
    const r = focus.reading.value;
    if (focus.status === "proven-safe") {
      out.push(
        statement(
          `新增跨组测距 A1–B1：原始读数 r=${fmt(r, 2)} m（±${fmt(eps, 2)}），相应可能域收窄至 [${fmt(focus.certLo, 2)}, ${fmt(focus.certHi, 2)}] m，下界 ≥ D=${fmt(D)} m —— 跨组最近间距已证明安全，且只收窄了该跨组域。`,
          "ok",
        ),
      );
    } else if (focus.status === "proven-risk") {
      out.push(
        statement(
          `新增跨组测距 A1–B1：r=${fmt(r, 2)} m ±${fmt(eps, 2)}，域收窄至 [${fmt(focus.certLo, 2)}, ${fmt(focus.certHi, 2)}] m，上界仍 < D=${fmt(D)} m —— 跨组冲突被证明。`,
          "bad",
        ),
      );
    } else {
      out.push(
        statement(
          `新增跨组测距 A1–B1：r=${fmt(r, 2)} m ±${fmt(eps, 2)}，域收窄至 [${fmt(focus.certLo, 2)}, ${fmt(focus.certHi, 2)}] m，但仍跨过 D=${fmt(D)} m，需更小误差或再加测距。`,
          "warn",
        ),
      );
    }
  } else if (focus.status === "uncertain") {
    out.push(
      statement(
        `跨组 A1–B1 尚无跨组测距：由两组独立不确定域得到可行距离 [${fmt(focus.certLo)}, ${fmt(focus.certHi)}] m，跨过 D=${fmt(D)} m —— 同一解释集合中存在间距不足的实现，无法排除接近。`,
        "warn",
      ),
    );
  } else if (focus.status === "proven-safe") {
    out.push(
      statement(
        `跨组 A1–B1 虽无直接测距，几何界 [${fmt(focus.certLo)}, ${fmt(focus.certHi)}] m 的下界 ≥ D=${fmt(D)} m，当前证据下不冲突。`,
        "ok",
      ),
    );
  } else {
    out.push(
      statement(
        `跨组 A1–B1 几何界 [${fmt(focus.certLo)}, ${fmt(focus.certHi)}] m 上界 < D=${fmt(D)} m，已证明存在冲突。`,
        "bad",
      ),
    );
  }

  const crossPairs = ctx.pairs.filter((p) => p.scope === "cross");
  const crossUncertain = crossPairs.filter((p) => p.status === "uncertain").length;
  const crossRisk = crossPairs.filter((p) => p.status === "proven-risk").length;
  if (crossRisk > 0) {
    out.push(statement(`跨组 ${crossRisk} 对飞机的可行区间完全低于 D=${fmt(D)} m，需立即避让。`, "bad"));
  } else if (crossUncertain > 0) {
    out.push(
      statement(
        `跨组其余 ${crossPairs.length - 1 - crossUncertain} 对几何界安全；另有 ${crossUncertain} 对（含 A1–B1）证据不足，补充一次跨组测距只收窄对应可能域。`,
        "warn",
      ),
    );
  } else {
    out.push(statement(`全部 ${crossPairs.length} 对跨组飞机的保守边界均 ≥ D=${fmt(D)} m，两组交汇在当前证据下安全。`, "ok"));
  }

  const rel = scn.aircraft.find((a) => a.relativeOnly);
  if (rel) {
    out.push(
      statement(
        `${rel.id} 为纯相对节点，没有独立绝对位置；其位置由两条内部测距约束解算，不依赖被挡锚点，内部间距结论依然成立。`,
        "info",
      ),
    );
  }

  return out.slice(0, 7);
}

export function buildTimeline(
  scn: Scenario,
  links: RangeLink[],
  readings: RangeReading[],
  params: AnalysisParams,
): FrameAnalysis[] {
  return frameTimes(scn.tMax, scn.dt).map((t) => analyzeFrame(scn, t, links, readings, params));
}

/** 供“新增跨组测距”动作计算前后裁决变化 */
export function focusPairVerdict(frame: FrameAnalysis): PairVerdict {
  return frame.pairs.find((p) => p.key === pairKey("A1", "B1"))!;
}
