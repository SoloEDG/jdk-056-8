import { useEffect, useMemo, useRef, useState } from "react";
import { Download, FileSpreadsheet, RotateCcw, RadioTower } from "lucide-react";
import type { AuditEvent, CrossAdd, LayerKey, AnalysisParams } from "../model/types";
import { STATUS_META, pairKey } from "../model/types";
import {
  DEFAULT_ANCHOR_BIAS,
  DEFAULT_RANGE_ERROR,
  DEFAULT_SAFE_DISTANCE,
  buildLinks,
  buildReadings,
  getScenario,
  makeCrossReading,
  quantizeTime,
} from "../model/scenario";
import { analyzeFrame, buildTimeline, focusPairVerdict } from "../model/engine";
import { downloadAuditJson, downloadRangesCsv } from "../lib/audit";
import { RangeCanvas } from "./RangeCanvas";
import { LeftPanel } from "./LeftPanel";
import { BoundaryPanel, LedgerPanel } from "./RightPanel";
import { TimelineDock } from "./TimelineDock";
import "../ranging.css";

const STORAGE_KEY = "ranging-safety-lab-v1";
const DEFAULT_PARAMS: AnalysisParams = {
  safeDistance: DEFAULT_SAFE_DISTANCE,
  anchorBias: DEFAULT_ANCHOR_BIAS,
  rangeError: DEFAULT_RANGE_ERROR,
};
const DEFAULT_TIME = 26;

interface PersistedState {
  params: AnalysisParams;
  add: CrossAdd | null;
}

function loadPersisted(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { params: DEFAULT_PARAMS, add: null };
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      params: { ...DEFAULT_PARAMS, ...(parsed.params ?? {}) },
      add: parsed.add ?? null,
    };
  } catch {
    return { params: DEFAULT_PARAMS, add: null };
  }
}

function makeEvent(kind: AuditEvent["kind"], detail: string, extra?: Partial<AuditEvent>): AuditEvent {
  return {
    id: `EV-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    wallTime: new Date().toISOString(),
    simTime: 0,
    kind,
    detail,
    ...extra,
  };
}

const LAYER_TOGGLES: Array<{ key: LayerKey; label: string; dot: string }> = [
  { key: "cloud", label: "可实现解释云", dot: "#67e8f9" },
  { key: "links", label: "已证明间距", dot: "#34d399" },
  { key: "risk", label: "接近风险边界", dot: "#fbbf24" },
  { key: "tracks", label: "计划航迹", dot: "#94a3b8" },
  { key: "labels", label: "编号与数值", dot: "#e2e8f0" },
];

export function RangingWorkspace() {
  const scn = useMemo(() => getScenario(), []);
  const [initial] = useState(loadPersisted);
  const [params, setParams] = useState<AnalysisParams>(initial.params);
  const [add, setAdd] = useState<CrossAdd | null>(initial.add);
  const [time, setTime] = useState(DEFAULT_TIME);
  const [running, setRunning] = useState(false);
  const [focusKey, setFocusKey] = useState<string>(pairKey("A1", "B1"));
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    cloud: true,
    links: true,
    risk: true,
    tracks: true,
    labels: true,
  });
  const [events, setEvents] = useState<AuditEvent[]>(() => [
    makeEvent(
      "reset",
      "载入场景：甲/乙两组各 3 机；4 个定位锚点，东锚 E1/E2 在 18–34 s 被舞台遮挡；6 条内部机间测距规程在窗。",
      { simTime: 0 },
    ),
  ]);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const links = useMemo(() => buildLinks(add), [add]);
  const readings = useMemo(() => buildReadings(scn, add), [scn, add]);
  const frames = useMemo(() => buildTimeline(scn, links, readings, params), [scn, links, readings, params]);

  const frameIndex = Math.max(0, Math.min(frames.length - 1, Math.round(time / scn.dt)));
  const frame = frames[frameIndex];
  const overallMeta = STATUS_META[frame.overall];

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ params, add }));
    } catch {
      /* 存储不可用时仅保留会话状态 */
    }
  }, [params, add]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setTime((value) => {
        const next = Math.min(scn.tMax, value + 0.2);
        return next;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [running, scn.tMax]);

  useEffect(() => {
    if (time >= scn.tMax) setRunning(false);
  }, [time, scn.tMax]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }

  function seek(value: number) {
    setRunning(false);
    setTime(Math.max(0, Math.min(scn.tMax, value)));
  }

  function patchParams(patch: Partial<AnalysisParams>) {
    setParams((prev) => ({ ...prev, ...patch }));
  }

  function addCrossRange() {
    const t = quantizeTime(time, scn.dt, scn.tMax);
    const error = params.rangeError;
    const reading = makeCrossReading(scn, { t, value: 0, error });
    const newAdd: CrossAdd = { t, value: reading.value, error };

    const beforeFrame = analyzeFrame(scn, t, buildLinks(null), buildReadings(scn, null), params);
    const afterLinks = buildLinks(newAdd);
    const afterReadings = buildReadings(scn, newAdd);
    const afterFrame = analyzeFrame(scn, t, afterLinks, afterReadings, params);
    const beforeStatus = focusPairVerdict(beforeFrame).status;
    const afterStatus = focusPairVerdict(afterFrame).status;

    setAdd(newAdd);
    setTime(t);
    setRunning(false);
    setFocusKey(pairKey("A1", "B1"));
    setEvents((prev) => [
      ...prev,
      makeEvent(
        "cross-added",
        `操作员在 t=${t.toFixed(1)}s 增加一次跨组测距 A1–B1：原始 r=${reading.value.toFixed(2)} m，误差界 ±${error.toFixed(2)} m；该对裁决 ${STATUS_META[beforeStatus].label} → ${STATUS_META[afterStatus].label}，仅跨组相应可能域收窄。`,
        { simTime: t, before: beforeStatus, after: afterStatus },
      ),
    ]);
    showToast(
      `跨组测距已记录 @ ${t.toFixed(1)}s：${STATUS_META[beforeStatus].label} → ${STATUS_META[afterStatus].label}`,
    );
  }

  function removeCrossRange() {
    if (!add) return;
    setAdd(null);
    setEvents((prev) => [
      ...prev,
      makeEvent(
        "cross-removed",
        `操作员撤销 t=${add.t.toFixed(1)}s 的跨组新增测距 r=${add.value.toFixed(2)} m，证据集恢复为原始规程台账，跨组可能域恢复。`,
        { simTime: add.t },
      ),
    ]);
    showToast("已撤销跨组新增测距，恢复原始证据集");
  }

  function resetAll() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setParams(DEFAULT_PARAMS);
    setAdd(null);
    setTime(DEFAULT_TIME);
    setRunning(false);
    setFocusKey(pairKey("A1", "B1"));
    setEvents([
      makeEvent("reset", "已重置为默认场景、默认参数与原始测距台账。", { simTime: DEFAULT_TIME }),
    ]);
    showToast("场景已重置");
  }

  function exportJson() {
    downloadAuditJson({ scenario: scn, params, links, readings, frames, events });
    showToast("研判记录 JSON 已下载：原始测距 + 逐时刻结论");
  }

  function exportCsv() {
    downloadRangesCsv(readings, links);
    showToast("原始测距 CSV 已下载");
  }

  return (
    <div className="ranging-app">
      <header className="rs-header">
        <div className="rs-brand">
          <span className="rs-eyebrow">
            <RadioTower size={13} /> RANGE-GEOMETRY SAFETY LAB
          </span>
          <h1 className="rs-title">
            机间测距安全研判台
            <span className="rs-title-sub">锚点遮挡 · 共用偏差 · 可行域证据 · 双组交汇</span>
          </h1>
        </div>
        <div className="rs-header-actions">
          <span className="rs-status-pill" style={{ color: overallMeta.color, borderColor: overallMeta.color + "77", background: overallMeta.bg }}>
            <span className="rs-status-live" style={{ background: overallMeta.color }} />
            当前帧：{overallMeta.label}
          </span>
          <span className="rs-header-clock rs-mono">
            t={frame.t.toFixed(1)}s · 锚点 {frame.availableAnchors}/4
          </span>
          <button className="rs-btn rs-btn-primary" onClick={exportJson}>
            <Download size={15} /> 下载研判记录
          </button>
          <button className="rs-btn rs-btn-icon" onClick={exportCsv} title="下载原始测距 CSV" aria-label="下载原始测距 CSV">
            <FileSpreadsheet size={16} />
          </button>
          <button className="rs-btn rs-btn-icon" onClick={resetAll} title="重置场景与参数" aria-label="重置场景与参数">
            <RotateCcw size={15} />
          </button>
        </div>
      </header>

      <div className="rs-layout">
        <aside className="rs-left">
          <LeftPanel
            scn={scn}
            params={params}
            onParams={patchParams}
            frame={frame}
            time={time}
            add={add}
            onAddCross={addCrossRange}
            onRemoveCross={removeCrossRange}
            onSeek={seek}
          />
        </aside>

        <main className="rs-center">
          <div className="rs-toolbar">
            <div className="rs-layer-toggles" role="group" aria-label="预览图层">
              {LAYER_TOGGLES.map((toggle) => (
                <button
                  key={toggle.key}
                  className="rs-layer-chip"
                  aria-pressed={layers[toggle.key]}
                  onClick={() => setLayers((prev) => ({ ...prev, [toggle.key]: !prev[toggle.key] }))}
                >
                  <span className="rs-layer-dot" style={{ background: layers[toggle.key] ? toggle.dot : "transparent", borderColor: toggle.dot }} />
                  {toggle.label}
                </button>
              ))}
            </div>
            <span className="rs-toolbar-hint">点击图中链路或右侧行可定位风险对</span>
          </div>

          <div className="rs-canvas-frame">
            <RangeCanvas scn={scn} frame={frame} params={params} layers={layers} focusKey={focusKey} onSelectPair={setFocusKey} />
            <div className="rs-legend" aria-hidden="true">
              <div className="rs-legend-title">预览图例 · 三类证据分层</div>
              <div className="rs-legend-item">
                <span className="rs-legend-swatch rs-sw-cloud" />
                图案绝对偏差 / 同一组 {frame.configs.length} 个可实现位置解释
              </div>
              <div className="rs-legend-item">
                <span className="rs-legend-line rs-sw-safe" />
                已证明机间间距（保守下界 ≥ D）
              </div>
              <div className="rs-legend-item">
                <span className="rs-legend-line rs-sw-uncertain" />
                无法排除的接近（可行区间跨过 D）
              </div>
              <div className="rs-legend-item">
                <span className="rs-legend-line rs-sw-risk" />
                已证明冲突（可行上界 &lt; D）
              </div>
              <div className="rs-legend-item">
                <span className="rs-legend-circle" />
                独立不确定域（不含共用锚偏，β 为共享平移）
              </div>
              <div className="rs-legend-item">
                <span className="rs-legend-diamond" />
                B3 纯相对节点（无独立绝对位置）
              </div>
            </div>
          </div>

          <TimelineDock
            frames={frames}
            frameIndex={frameIndex}
            time={time}
            tMax={scn.tMax}
            running={running}
            add={add}
            onSeek={seek}
            onToggle={() => {
              if (time >= scn.tMax) setTime(0);
              setRunning((value) => !value);
            }}
          />
        </main>

        <aside className="rs-right">
          <BoundaryPanel frame={frame} threshold={params.safeDistance} focusKey={focusKey} onSelectPair={setFocusKey} />
          <LedgerPanel readings={readings} links={links} />
        </aside>
      </div>

      {toast ? (
        <div className="rs-toast" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
