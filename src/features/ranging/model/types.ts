export type Vec2 = { x: number; y: number };

export type GroupId = "A" | "B";

export type PairScope = "intra-A" | "intra-B" | "cross";

/**
 * 证据裁决三态：
 * - proven-safe   保守可行区间下界仍 >= 安全间距（已证明安全）
 * - uncertain     可行区间跨过阈值（无法排除接近）
 * - proven-risk   可行区间上界仍 < 阈值（已证明冲突）
 */
export type VerdictStatus = "proven-safe" | "uncertain" | "proven-risk";

export type LayerKey = "cloud" | "links" | "risk" | "labels" | "tracks";

export interface AnchorSpec {
  id: string;
  name: string;
  pos: Vec2;
  /** 可用时窗（秒，闭区间）；窗外即被舞台/结构遮挡，不提供绝对定位 */
  windows: Array<[number, number]>;
}

export interface AircraftSpec {
  id: string;
  name: string;
  group: GroupId;
  /** 编队坐标系内的设计偏移（米，俯视平面） */
  local: Vec2;
  /** 纯相对节点：没有独立绝对位置，只能通过机间测距解算 */
  relativeOnly?: boolean;
}

export interface GroupKeyframe {
  t: number;
  center: Vec2;
}

export interface GroupTrack {
  id: GroupId;
  name: string;
  short: string;
  color: string;
  keyframes: GroupKeyframe[];
}

export interface StageSpec {
  rect: { x: number; y: number; w: number; h: number };
  label: string;
  /** 舞台造成锚点遮挡的时窗 */
  occlusion: [number, number];
  blockedAnchors: string[];
}

export interface RangeLink {
  id: string;
  a: string;
  b: string;
  scope: PairScope;
  /** 该链路标称每次测距误差界（米） */
  nativeError: number;
  /** 链路可用时窗（秒，闭区间） */
  window: [number, number];
}

export interface RangeReading {
  id: string;
  linkId: string;
  t: number;
  /** 原始测距读数（米） */
  value: number;
  /** 记录时附带的误差界（米），原始数据保留 */
  error: number;
  origin: "schedule" | "operator";
  note?: string;
}

export interface AnalysisParams {
  /** 安全间距阈值 D（米） */
  safeDistance: number;
  /** 锚点共用偏差界 β（米，所有锚点/整组共享的平移偏差） */
  anchorBias: number;
  /** 每次测距误差界 ε（米，分析时对所有测距约束采用的保守界） */
  rangeError: number;
}

/** 操作员在预览中新增的那一次跨组测距 */
export interface CrossAdd {
  t: number;
  value: number;
  error: number;
}

export interface PairVerdict {
  key: string;
  a: string;
  b: string;
  scope: PairScope;
  measured: boolean;
  reading?: RangeReading;
  /** 保守证明区间 [lo, hi]（米） */
  certLo: number;
  certHi: number;
  /** 同一组可实现位置解释上的距离样本极值 */
  ensLo: number;
  ensHi: number;
  status: VerdictStatus;
}

export interface Config {
  /** 一组联合可实现位置解释（所有飞机同时满足全部在窗证据） */
  positions: Record<string, Vec2>;
  /** 该解释下所有飞机对的距离，key 为 pairKey */
  dist: Record<string, number>;
}

export interface AnchorState {
  id: string;
  available: boolean;
}

export interface Statement {
  text: string;
  tone: "ok" | "warn" | "bad" | "info";
}

export interface FrameAnalysis {
  t: number;
  nominal: Record<string, Vec2>;
  groupCenter: Record<GroupId, Vec2>;
  anchors: AnchorState[];
  availableAnchors: number;
  /** 各组独立（非共用）位姿不确定半径 E_g（米） */
  independentRadius: Record<GroupId, number>;
  /** 每架飞机用于几何界的保守半径 ρ_i（米） */
  radius: Record<string, number>;
  /** 航向不确定界（弧度） */
  thetaBound: number;
  configs: Config[];
  pairs: PairVerdict[];
  overall: VerdictStatus;
  statements: Statement[];
  activeReadingIds: string[];
  crossActive: boolean;
  crossAddAt?: number;
}

export interface AuditEvent {
  id: string;
  wallTime: string;
  simTime: number;
  kind: "cross-added" | "cross-removed" | "reset";
  detail: string;
  before?: VerdictStatus;
  after?: VerdictStatus;
}

export interface Scenario {
  name: string;
  tMax: number;
  dt: number;
  stage: StageSpec;
  anchors: AnchorSpec[];
  aircraft: AircraftSpec[];
  groups: Record<GroupId, GroupTrack>;
  links: RangeLink[];
  scheduleReadings: RangeReading[];
  /** 仅用于生成原始读数的隐藏“真实世界”实现，分析引擎不可见 */
  truth: { bias: Vec2; w: Record<GroupId, Vec2> };
}

export const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

export const STATUS_META: Record<
  VerdictStatus,
  { label: string; short: string; color: string; bg: string }
> = {
  "proven-safe": { label: "已证明安全", short: "安全已证", color: "#34d399", bg: "rgba(52,211,153,.14)" },
  uncertain: { label: "无法排除接近", short: "证据不足", color: "#fbbf24", bg: "rgba(251,191,36,.14)" },
  "proven-risk": { label: "已证明冲突", short: "冲突已证", color: "#f87171", bg: "rgba(248,113,113,.16)" },
};
