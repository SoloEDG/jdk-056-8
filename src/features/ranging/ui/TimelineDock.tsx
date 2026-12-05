import { Play, Pause, RotateCcw, CheckCircle2, AlertTriangle, XCircle, Info, Flag, Plus } from "lucide-react";
import type { CrossAdd, FrameAnalysis, Statement } from "../model/types";
import { STATUS_META } from "../model/types";

const PHASES = [
  { label: "双组就位", range: "0–8s", seek: 4 },
  { label: "接近机动", range: "8–20s", seek: 14 },
  { label: "交汇保持", range: "20–38s", seek: 29 },
  { label: "撤离分离", range: "38–48s", seek: 43 },
];

const TONE_ICON = {
  ok: CheckCircle2,
  warn: AlertTriangle,
  bad: XCircle,
  info: Info,
} as const;

const TONE_COLOR = {
  ok: "#34d399",
  warn: "#fbbf24",
  bad: "#f87171",
  info: "#7dd3fc",
} as const;

export function TimelineDock({
  frames,
  frameIndex,
  time,
  tMax,
  running,
  add,
  onSeek,
  onToggle,
}: {
  frames: FrameAnalysis[];
  frameIndex: number;
  time: number;
  tMax: number;
  running: boolean;
  add: CrossAdd | null;
  onSeek: (t: number) => void;
  onToggle: () => void;
}) {
  const current = frames[frameIndex];
  const statements: Statement[] = current?.statements ?? [];

  function seekFromRibbon(event: React.MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const idx = Math.min(frames.length - 1, Math.floor(ratio * frames.length));
    onSeek(frames[idx].t);
  }

  return (
    <section className="rs-dock">
      <div className="rs-transport">
        <button className="rs-btn rs-btn-primary" onClick={onToggle} aria-label={running ? "暂停回放" : "播放回放"}>
          {running ? <Pause size={15} /> : <Play size={15} />}
          {running ? "暂停" : "回放研判"}
        </button>
        <button
          className="rs-btn rs-btn-icon"
          onClick={() => onSeek(0)}
          title="回到起点"
          aria-label="回到起点"
        >
          <RotateCcw size={15} />
        </button>
        <span className="rs-clock rs-mono">
          t = {time.toFixed(1)} <small>/ {tMax.toFixed(0)} s</small>
        </span>
        <div className="rs-phases">
          {PHASES.map((phase) => (
            <button key={phase.label} className="rs-phase-btn" onClick={() => onSeek(phase.seek)}>
              <strong>{phase.label}</strong>
              <span className="rs-mono">{phase.range}</span>
            </button>
          ))}
        </div>
      </div>

      <input
        className="rs-time-slider"
        aria-label="回放时刻"
        type="range"
        min={0}
        max={tMax}
        step={0.1}
        value={time}
        onChange={(e) => onSeek(Number(e.target.value))}
      />

      <div className="rs-ribbon-wrap">
        <div
          className="rs-ribbon"
          onClick={seekFromRibbon}
          role="slider"
          aria-label="各时刻安全结论轨道，点击跳转"
          aria-valuenow={Math.round(time)}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") onSeek(Math.max(0, time - 0.5));
            if (e.key === "ArrowRight") onSeek(Math.min(tMax, time + 0.5));
          }}
        >
          <span className="rs-ribbon-occlusion" style={{ left: `${(18 / tMax) * 100}%`, width: `${((34 - 18) / tMax) * 100}%` }} />
          {frames.map((f, i) => (
            <span
              key={f.t}
              className="rs-ribbon-seg"
              style={{ background: STATUS_META[f.overall].color, opacity: i === frameIndex ? 1 : 0.55 }}
              title={`t=${f.t.toFixed(1)}s：${STATUS_META[f.overall].label}`}
            />
          ))}
          <span className="rs-ribbon-cursor" style={{ left: `${(current?.t ?? 0 / 1) / tMax * 100}%` }} />
          <span className="rs-marker rs-marker-block" style={{ left: `${(18 / tMax) * 100}%` }} title="东锚开始被舞台遮挡 18s">
            <Flag size={10} />
          </span>
          <span className="rs-marker rs-marker-block" style={{ left: `${(34 / tMax) * 100}%` }} title="东锚时窗恢复 34s">
            <Flag size={10} />
          </span>
          {add ? (
            <span className="rs-marker rs-marker-cross" style={{ left: `${(add.t / tMax) * 100}%` }} title={`新增跨组测距 @ ${add.t}s`}>
              <Plus size={11} strokeWidth={3.5} />
            </span>
          ) : null}
        </div>
        <div className="rs-ribbon-legend">
          <span><i style={{ background: STATUS_META["proven-safe"].color }} /> 全部裁决已证明安全</span>
          <span><i style={{ background: STATUS_META.uncertain.color }} /> 存在无法排除的接近</span>
          <span><i style={{ background: STATUS_META["proven-risk"].color }} /> 已证明冲突</span>
          <span className="rs-legend-hint">色带为逐帧结论；黄旗＝锚点时窗边界；紫标＋＝新增跨组测距</span>
        </div>
      </div>

      <div className="rs-statements">
        <h3>
          当时成立的安全结论
          <span className="rs-mono">@ t={current?.t.toFixed(1)}s</span>
        </h3>
        <ul>
          {statements.map((s, i) => {
            const Icon = TONE_ICON[s.tone];
            return (
              <li key={i} className={`rs-statement rs-tone-${s.tone}`}>
                <Icon size={15} style={{ color: TONE_COLOR[s.tone], flex: "0 0 auto", marginTop: 2 }} />
                <span>{s.text}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
