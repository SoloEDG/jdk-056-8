import { ListOrdered, ShieldCheck, ArrowLeftRight } from "lucide-react";
import type { FrameAnalysis, RangeLink, RangeReading, VerdictStatus } from "../model/types";
import { STATUS_META } from "../model/types";

const SCOPE_TITLE: Record<string, string> = {
  cross: "跨组对 · 证据边界（重点）",
  "intra-A": "甲队内部 · 已证明间距",
  "intra-B": "乙队内部 · 已证明间距",
};

function BoundaryRow({
  verdict,
  scaleMax,
  threshold,
  active,
  onSelect,
}: {
  verdict: FrameAnalysis["pairs"][number];
  scaleMax: number;
  threshold: number;
  active: boolean;
  onSelect: (key: string) => void;
}) {
  const meta = STATUS_META[verdict.status as VerdictStatus];
  const left = (v: number) => `${Math.max(0, Math.min(100, (v / scaleMax) * 100))}%`;
  return (
    <button
      className={"rs-pair-row" + (active ? " is-active" : "")}
      aria-pressed={active}
      onClick={() => onSelect(verdict.key)}
      title={`${verdict.a}–${verdict.b}：${meta.label}`}
    >
      <div className="rs-pair-top">
        <span className="rs-pair-names">
          <ArrowLeftRight size={12} />
          {verdict.a} <span className="rs-pair-dash">↔</span> {verdict.b}
        </span>
        <span className="rs-pair-status" style={{ color: meta.color }}>
          <span className="rs-dot" style={{ background: meta.color }} />
          {meta.short}
        </span>
      </div>
      <div className="rs-bar-track">
        <span className="rs-bar-threshold" style={{ left: left(threshold) }} title={`安全阈值 D=${threshold} m`} />
        <span
          className="rs-bar-cert"
          style={{
            left: left(verdict.certLo),
            width: `${Math.max(1.2, ((verdict.certHi - verdict.certLo) / scaleMax) * 100)}%`,
            background: meta.color,
            boxShadow: `0 0 8px ${meta.color}88`,
          }}
        />
        <span
          className="rs-bar-ensemble"
          style={{
            left: left(verdict.ensLo),
            width: `${Math.max(0.4, ((verdict.ensHi - verdict.ensLo) / scaleMax) * 100)}%`,
          }}
        />
      </div>
      <div className="rs-pair-bottom rs-mono">
        <span>
          [{verdict.certLo.toFixed(1)}, {verdict.certHi.toFixed(1)}] m
        </span>
        <span className={verdict.measured ? "rs-measured" : "rs-unmeasured"}>
          {verdict.measured && verdict.reading
            ? `原始 r=${verdict.reading.value.toFixed(2)}±${verdict.reading.error.toFixed(2)}`
            : "无直接测距 · 几何界"}
        </span>
      </div>
    </button>
  );
}

export function BoundaryPanel({
  frame,
  threshold,
  onSelectPair,
  focusKey,
}: {
  frame: FrameAnalysis;
  threshold: number;
  onSelectPair: (key: string) => void;
  focusKey: string;
}) {
  const scaleMax = Math.max(12, ...frame.pairs.map((p) => p.certHi)) * 1.04;
  const groups: Array<FrameAnalysis["pairs"][number]["scope"]> = ["cross", "intra-A", "intra-B"];
  const counts = frame.pairs.reduce<Record<VerdictStatus, number>>(
    (acc, p) => {
      acc[p.status] += 1;
      return acc;
    },
    { "proven-safe": 0, uncertain: 0, "proven-risk": 0 },
  );
  return (
    <section className="rs-card rs-boundary-card">
      <h2 className="rs-card-title">
        <ShieldCheck size={15} /> 风险边界裁决
        <span className="rs-counts">
          <i style={{ color: STATUS_META["proven-safe"].color }}>{counts["proven-safe"]} 证安</i>
          <i style={{ color: STATUS_META.uncertain.color }}>{counts.uncertain} 存疑</i>
          <i style={{ color: STATUS_META["proven-risk"].color }}>{counts["proven-risk"]} 冲突</i>
        </span>
      </h2>
      <p className="rs-note rs-bar-legend">
        色条＝保守证明区间；白细线＝同一组 {frame.configs.length} 个可实现解释的样本界；竖线＝阈值 D。点击行在预览中定位。
      </p>
      <div className="rs-pair-list">
        {groups.map((scope) => (
          <div key={scope} className="rs-pair-group">
            <h3>{SCOPE_TITLE[scope]}</h3>
            {frame.pairs
              .filter((p) => p.scope === scope)
              .map((p) => (
                <BoundaryRow
                  key={p.key}
                  verdict={p}
                  scaleMax={scaleMax}
                  threshold={threshold}
                  active={p.key === focusKey}
                  onSelect={onSelectPair}
                />
              ))}
          </div>
        ))}
      </div>
    </section>
  );
}

export function LedgerPanel({ readings, links }: { readings: RangeReading[]; links: RangeLink[] }) {
  const linkOf = new Map(links.map((l) => [l.id, l]));
  const sorted = [...readings].sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));
  const operatorCount = readings.filter((r) => r.origin === "operator").length;
  return (
    <section className="rs-card rs-ledger-card">
      <h2 className="rs-card-title">
        <ListOrdered size={15} /> 原始测距台账
        <span className="rs-counts">
          <i className="rs-mono">{readings.length} 条</i>
          {operatorCount > 0 ? <i style={{ color: "#d8b4fe" }}>{operatorCount} 条新增</i> : null}
        </span>
      </h2>
      <ul className="rs-ledger">
        {sorted.map((r) => {
          const link = linkOf.get(r.linkId);
          return (
            <li key={r.id} className={r.origin === "operator" ? "is-operator" : ""}>
              <span className="rs-ledger-time rs-mono">{r.t.toFixed(1)}s</span>
              <span className="rs-ledger-pair">
                {link ? `${link.a}–${link.b}` : r.linkId}
                {r.origin === "operator" ? <em className="rs-badge-operator">新增</em> : null}
              </span>
              <span className="rs-ledger-value rs-mono">
                {r.value.toFixed(2)}
                <small>±{r.error.toFixed(2)}</small>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="rs-note">原始读数与误差界原样保留；回放逐帧引用，下载 JSON 含完整台账与各时刻结论。</p>
    </section>
  );
}
