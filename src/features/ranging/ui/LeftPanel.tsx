import { Plus, Undo2, Anchor as AnchorIcon, Users, Radar, Info } from "lucide-react";
import type { AnalysisParams, CrossAdd, FrameAnalysis, Scenario } from "../model/types";
import { STATUS_META, pairKey } from "../model/types";
import { crossWindowFor } from "../model/scenario";

function ParamSlider({
  label,
  value,
  min,
  max,
  step,
  unit,
  hint,
  onChange,
  ariaLabel,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  hint?: string;
  onChange: (value: number) => void;
  ariaLabel: string;
}) {
  return (
    <label className="rs-field">
      <span className="rs-field-head">
        <span>{label}</span>
        <output className="rs-output">
          {value.toFixed(step < 0.1 ? 2 : 1)} {unit}
        </output>
      </span>
      <input
        aria-label={ariaLabel}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint ? <small className="rs-hint">{hint}</small> : null}
    </label>
  );
}

function WindowTrack({
  windows,
  time,
  tMax,
  onSeek,
  label,
}: {
  windows: Array<[number, number]>;
  time: number;
  tMax: number;
  onSeek: (t: number) => void;
  label: string;
}) {
  return (
    <div
      className="rs-window-track"
      role="slider"
      aria-label={label}
      aria-valuenow={Math.round(time)}
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        onSeek(Math.round((ratio * tMax) / 0.5) * 0.5);
      }}
      title="点击跳转到该时刻"
    >
      {windows.map(([s, e], i) => (
        <span
          key={i}
          className="rs-window-seg"
          style={{ left: `${(s / tMax) * 100}%`, width: `${((e - s) / tMax) * 100}%` }}
        />
      ))}
      <span className="rs-window-cursor" style={{ left: `${(time / tMax) * 100}%` }} />
    </div>
  );
}

export function LeftPanel({
  scn,
  params,
  onParams,
  frame,
  time,
  add,
  onAddCross,
  onRemoveCross,
  onSeek,
}: {
  scn: Scenario;
  params: AnalysisParams;
  onParams: (patch: Partial<AnalysisParams>) => void;
  frame: FrameAnalysis;
  time: number;
  add: CrossAdd | null;
  onAddCross: () => void;
  onRemoveCross: () => void;
  onSeek: (t: number) => void;
}) {
  const focus = frame.pairs.find((p) => p.key === pairKey("A1", "B1"))!;
  const focusMeta = STATUS_META[focus.status];
  const crossWindow = add ? crossWindowFor(add.t) : null;

  return (
    <>
      <section className="rs-card">
        <h2 className="rs-card-title">
          <SlidersIcon /> 研判参数
        </h2>
        <ParamSlider
          label="安全间距阈值 D"
          ariaLabel="安全间距阈值"
          value={params.safeDistance}
          min={3}
          max={12}
          step={0.5}
          unit="m"
          onChange={(v) => onParams({ safeDistance: v })}
        />
        <ParamSlider
          label="锚点共用偏差 β"
          ariaLabel="锚点共用偏差"
          value={params.anchorBias}
          min={0}
          max={3}
          step={0.1}
          unit="m"
          hint="所有锚点共享的平移偏差：只放大图案绝对偏差域，在机间距离中抵消。"
          onChange={(v) => onParams({ anchorBias: v })}
        />
        <ParamSlider
          label="每次测距误差界 ε"
          ariaLabel="每次测距误差"
          value={params.rangeError}
          min={0.1}
          max={1.5}
          step={0.05}
          unit="m"
          hint="每条机间测距按 r ± ε 形成保守可行区间，所有结论即时重算。"
          onChange={(v) => onParams({ rangeError: v })}
        />
      </section>

      <section className="rs-card">
        <h2 className="rs-card-title">
          <AnchorIcon size={15} /> 定位锚点 · 可用时窗
        </h2>
        <div className="rs-occlusion-note">
          <span className="rs-dot rs-dot-amber" />
          舞台遮挡时窗 {scn.stage.occlusion[0]}–{scn.stage.occlusion[1]} s：东锚 E1/E2 不可用
        </div>
        <ul className="rs-anchor-list">
          {scn.anchors.map((anchor) => {
            const state = frame.anchors.find((a) => a.id === anchor.id)!;
            return (
              <li key={anchor.id} className={state.available ? "is-on" : "is-off"}>
                <div className="rs-anchor-head">
                  <span className="rs-anchor-name">
                    <span className="rs-dot" style={{ background: state.available ? "#34d399" : "#f87171" }} />
                    {anchor.name}
                  </span>
                  <span className="rs-anchor-status">{state.available ? "在窗" : "遮挡"}</span>
                </div>
                <WindowTrack windows={anchor.windows} time={time} tMax={scn.tMax} onSeek={onSeek} label={`${anchor.name}时窗`} />
              </li>
            );
          })}
        </ul>
        <p className="rs-note">绿色段为锚点可用时窗；点击时窗条可回放跳转。当前在窗锚点 {frame.availableAnchors}/4。</p>
      </section>

      <section className="rs-card">
        <h2 className="rs-card-title">
          <Users size={15} /> 编队节点
        </h2>
        {Object.values(scn.groups).map((group) => {
          const members = scn.aircraft.filter((a) => a.group === group.id);
          const center = frame.groupCenter[group.id];
          return (
            <div key={group.id} className="rs-group-card" style={{ ["--group-color" as string]: group.color }}>
              <div className="rs-group-head">
                <span className="rs-group-swatch" />
                <strong>{group.name}</strong>
                <span className="rs-mono rs-group-center">
                  ({center.x.toFixed(1)}, {center.y.toFixed(1)})
                </span>
              </div>
              <div className="rs-member-chips">
                {members.map((ac) => (
                  <span key={ac.id} className={"rs-chip" + (ac.relativeOnly ? " rs-chip-rel" : "")} title={ac.name}>
                    {ac.id}
                    {ac.relativeOnly ? <em>纯相对</em> : null}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
        <p className="rs-note">
          <Info size={12} /> B3 无独立绝对位置，仅由 B1–B3、B2–B3 两次测距约束解算；两组内部均为完整测距网格。
        </p>
      </section>

      <section className="rs-card rs-cross-card">
        <h2 className="rs-card-title">
          <Radar size={15} /> 跨组测距
        </h2>
        <div className="rs-cross-state" style={{ borderColor: focusMeta.color + "66", background: focusMeta.bg }}>
          <span className="rs-cross-pair">A1 ↔ B1</span>
          <span className="rs-cross-verdict" style={{ color: focusMeta.color }}>
            {focusMeta.label}
          </span>
          <span className="rs-mono rs-cross-interval">
            可行 [{focus.certLo.toFixed(1)}, {focus.certHi.toFixed(1)}] m · D={params.safeDistance.toFixed(1)}
          </span>
        </div>
        {!add ? (
          <button className="rs-btn rs-btn-primary rs-full" onClick={onAddCross}>
            <Plus size={16} />
            在 t = {frame.t.toFixed(1)} s 增加一次跨组测距
          </button>
        ) : (
          <div className="rs-cross-record">
            <div className="rs-cross-record-row">
              <span className="rs-badge-operator">新增原始读数</span>
              <span className="rs-mono">
                r={add.value.toFixed(2)} m ±{add.error.toFixed(2)}
              </span>
            </div>
            <div className="rs-mono rs-cross-window">
              记录时刻 {add.t.toFixed(1)} s · 约束时窗 [{crossWindow![0].toFixed(1)}, {crossWindow![1].toFixed(1)}] s
            </div>
            <button className="rs-btn rs-btn-ghost rs-full" onClick={onRemoveCross}>
              <Undo2 size={15} /> 撤销该次新增（恢复原证据集）
            </button>
          </div>
        )}
        <p className="rs-note">新增测距只加入 A1–B1 一条约束，仅收窄跨组相应可能域；六组内部已证间距与锚点偏差域保持不变。</p>
      </section>
    </>
  );
}

function SlidersIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="18" x2="20" y2="18" />
      <circle cx="9" cy="6" r="2.2" fill="var(--panel)" />
      <circle cx="15" cy="12" r="2.2" fill="var(--panel)" />
      <circle cx="8" cy="18" r="2.2" fill="var(--panel)" />
    </svg>
  );
}
