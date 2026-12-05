import { useEffect, useRef } from "react";
import type { AnalysisParams, FrameAnalysis, LayerKey, Scenario, Vec2, PairVerdict } from "../model/types";
import { STATUS_META } from "../model/types";

const W = 960;
const H = 640;
const S = 8.6; // px per meter
const CX = 480;
const CY = 332;

const toScreen = (p: Vec2) => ({ x: CX + p.x * S, y: CY - p.y * S });

interface HitSegment {
  key: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function distToSegment(px: number, py: number, h: HitSegment): number {
  const dx = h.x2 - h.x1;
  const dy = h.y2 - h.y1;
  const len2 = dx * dx + dy * dy || 1;
  let u = ((px - h.x1) * dx + (py - h.y1) * dy) / len2;
  u = Math.max(0, Math.min(1, u));
  const x = h.x1 + u * dx;
  const y = h.y1 + u * dy;
  return Math.hypot(px - x, py - y);
}

export function RangeCanvas({
  scn,
  frame,
  params,
  layers,
  focusKey,
  onSelectPair,
}: {
  scn: Scenario;
  frame: FrameAnalysis;
  params: AnalysisParams;
  layers: Record<LayerKey, boolean>;
  focusKey: string;
  onSelectPair?: (key: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitsRef = useRef<HitSegment[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hitsRef.current = [];

    // ---- 背景 ----
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0a1128");
    bg.addColorStop(0.55, "#0c1630");
    bg.addColorStop(1, "#0a1226");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    let starSeed = 12345;
    const starRnd = () => {
      starSeed = (starSeed * 1664525 + 1013904223) >>> 0;
      return starSeed / 4294967296;
    };
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = `rgba(199,214,255,${0.12 + starRnd() * 0.25})`;
      ctx.fillRect(starRnd() * W, starRnd() * H * 0.8, 1.2, 1.2);
    }

    // ---- 世界网格 ----
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(99,124,180,.13)";
    ctx.font = "9px IBM Plex Mono, monospace";
    ctx.fillStyle = "rgba(148,163,184,.55)";
    for (let x = -45; x <= 45; x += 5) {
      const a = toScreen({ x, y: -28 });
      const b = toScreen({ x, y: 24 });
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      if (x % 10 === 0 && x !== 0) ctx.fillText(`${x}`, a.x + 3, H - 12);
    }
    for (let y = -25; y <= 25; y += 5) {
      const a = toScreen({ x: -46, y });
      const b = toScreen({ x: 46, y });
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      if (y % 10 === 0 && y !== 0) ctx.fillText(`${y}`, 8, a.y + 3);
    }
    // 坐标轴
    ctx.strokeStyle = "rgba(148,163,184,.3)";
    ctx.beginPath();
    ctx.moveTo(toScreen({ x: -46, y: 0 }).x, toScreen({ x: -46, y: 0 }).y);
    ctx.lineTo(toScreen({ x: 46, y: 0 }).x, toScreen({ x: 46, y: 0 }).y);
    ctx.stroke();

    // ---- 组中心计划航迹 ----
    if (layers.tracks) {
      for (const group of Object.values(scn.groups)) {
        ctx.strokeStyle = group.color + "40";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([3, 6]);
        ctx.beginPath();
        group.keyframes.forEach((kf, i) => {
          const p = toScreen(kf.center);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
        for (const kf of group.keyframes) {
          const p = toScreen(kf.center);
          ctx.fillStyle = group.color + "66";
          ctx.beginPath();
          ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // ---- 舞台（遮挡体） ----
    const st = scn.stage.rect;
    const stTL = toScreen({ x: st.x, y: st.y + st.h });
    const stW = st.w * S;
    const stH = st.h * S;
    const blockedNow = frame.availableAnchors < 4;
    ctx.save();
    ctx.fillStyle = "rgba(100,116,139,.22)";
    ctx.fillRect(stTL.x, stTL.y, stW, stH);
    ctx.beginPath();
    ctx.rect(stTL.x, stTL.y, stW, stH);
    ctx.clip();
    ctx.strokeStyle = "rgba(148,163,184,.28)";
    ctx.lineWidth = 1;
    for (let d = -stH; d < stW + stH; d += 9) {
      ctx.beginPath();
      ctx.moveTo(stTL.x + d, stTL.y + stH);
      ctx.lineTo(stTL.x + d + stH, stTL.y);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = blockedNow ? "rgba(251,191,36,.8)" : "rgba(148,163,184,.6)";
    ctx.lineWidth = blockedNow ? 2 : 1.4;
    ctx.setLineDash(blockedNow ? [7, 4] : []);
    ctx.strokeRect(stTL.x, stTL.y, stW, stH);
    ctx.setLineDash([]);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 12px PingFang SC, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(scn.stage.label, stTL.x + stW / 2, stTL.y + stH / 2 + 4);
    if (blockedNow) {
      ctx.fillStyle = "#fcd34d";
      ctx.font = "10px IBM Plex Mono, monospace";
      ctx.fillText(`OCCLUSION ${scn.stage.occlusion[0]}–${scn.stage.occlusion[1]}s`, stTL.x + stW / 2, stTL.y + stH / 2 + 18);
    }

    // ---- 锚点 ----
    for (const anchor of scn.anchors) {
      const state = frame.anchors.find((a) => a.id === anchor.id)!;
      const p = toScreen(anchor.pos);
      if (!state.available) {
        const stageCenter = toScreen({ x: st.x + st.w / 2, y: st.y + st.h / 2 });
        ctx.strokeStyle = "rgba(248,113,113,.3)";
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(stageCenter.x, stageCenter.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = state.available ? "#34d399" : "#334155";
      ctx.strokeStyle = state.available ? "#a7f3d0" : "#f87171";
      ctx.lineWidth = 1.6;
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.restore();
      ctx.textAlign = "center";
      ctx.font = "600 11px PingFang SC, sans-serif";
      ctx.fillStyle = "#e2e8f0";
      ctx.fillText(anchor.name, p.x, p.y - 13);
      ctx.font = "10px IBM Plex Mono, monospace";
      ctx.fillStyle = state.available ? "#6ee7b7" : "#fca5a5";
      ctx.fillText(state.available ? "锚点在窗" : "舞台遮挡", p.x, p.y + 22);
    }

    // ---- 目标图案（计划）三角形 ----
    if (layers.labels || layers.links) {
      for (const group of Object.values(scn.groups)) {
        const members = scn.aircraft.filter((a) => a.group === group.id);
        const pts = members.map((a) => toScreen(frame.nominal[a.id]));
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        ctx.fillStyle = group.color + "0d";
        ctx.fill();
        ctx.strokeStyle = group.color + "73";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // ---- 同一组可实现位置解释：三角副本 + 样本云 + 保守域圆 ----
    if (layers.cloud) {
      for (const config of frame.configs) {
        for (const group of Object.values(scn.groups)) {
          const members = scn.aircraft.filter((a) => a.group === group.id);
          const pts = members.map((a) => toScreen(config.positions[a.id]));
          ctx.beginPath();
          pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.closePath();
          ctx.strokeStyle = group.color + "0e";
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        for (const ac of scn.aircraft) {
          const p = toScreen(config.positions[ac.id]);
          ctx.fillStyle = scn.groups[ac.group].color + "33";
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (const ac of scn.aircraft) {
        const p = toScreen(frame.nominal[ac.id]);
        const radiusPx = (frame.radius[ac.id] + 0) * S; // 独立不确定半径
        ctx.strokeStyle = scn.groups[ac.group].color + (ac.relativeOnly ? "88" : "40");
        ctx.lineWidth = 1;
        ctx.setLineDash(ac.relativeOnly ? [2, 4] : [4, 5]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, radiusPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // 共用偏差 β 的整体平移域（以组中心画一个 β 圆提示）
      for (const group of Object.values(scn.groups)) {
        const p = toScreen(frame.groupCenter[group.id]);
        ctx.strokeStyle = "rgba(226,232,240,.28)";
        ctx.setLineDash([1, 5]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, params.anchorBias * S, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    const drawPill = (x: number, y: number, lines: string[], color: string, strong = false) => {
      ctx.font = `${strong ? "600 " : ""}${strong ? 11.5 : 10}px IBM Plex Mono, PingFang SC, monospace`;
      const widths = lines.map((l) => ctx.measureText(l).width);
      const w = Math.max(...widths) + 14;
      const h = lines.length * 14 + 8;
      const rx = x - w / 2;
      const ry = y - h / 2;
      ctx.fillStyle = "rgba(5,11,26,.88)";
      ctx.strokeStyle = color + (strong ? "cc" : "66");
      ctx.lineWidth = 1;
      roundRect(ctx, rx, ry, w, h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = "center";
      lines.forEach((line, i) => {
        ctx.fillStyle = i === 0 ? color : "#cbd5e1";
        ctx.fillText(line, x, ry + 15 + i * 14);
      });
      return { w, h };
    };

    const drawPairLink = (verdict: PairVerdict, emphasis: boolean) => {
      const p1 = toScreen(frame.nominal[verdict.a]);
      const p2 = toScreen(frame.nominal[verdict.b]);
      const meta = STATUS_META[verdict.status];
      const isFocus = verdict.key === focusKey;
      hitsRef.current.push({ key: verdict.key, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });

      if (verdict.scope === "cross" && !emphasis && verdict.status === "proven-safe") {
        ctx.strokeStyle = "rgba(148,163,184,.16)";
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 6]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.setLineDash([]);
        return;
      }

      const width = emphasis ? 13 : verdict.scope === "cross" ? 9 : 5;
      ctx.strokeStyle = meta.color + (emphasis ? "26" : "18");
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      ctx.strokeStyle = meta.color;
      ctx.lineWidth = emphasis ? 2.4 : 1.8;
      ctx.setLineDash(verdict.status === "proven-safe" ? [] : [7, 5]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineCap = "butt";

      // 端点刻度
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d;
      const ny = dx / d;
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 1.4;
      for (const p of [p1, p2]) {
        ctx.beginPath();
        ctx.moveTo(p.x - nx * 5, p.y - ny * 5);
        ctx.lineTo(p.x + nx * 5, p.y + ny * 5);
        ctx.stroke();
      }

      if (layers.labels) {
        const mx = (p1.x + p2.x) / 2 + nx * (emphasis ? 64 : 10);
        const my = (p1.y + p2.y) / 2 + ny * (emphasis ? 64 : 10);
        if (verdict.scope === "intra-A" || verdict.scope === "intra-B") {
          const tag =
            verdict.status === "proven-safe"
              ? `≥${verdict.certLo.toFixed(1)} m`
              : `[${verdict.certLo.toFixed(1)},${verdict.certHi.toFixed(1)}]`;
          drawPill(mx, my, [tag], meta.color);
        } else if (emphasis || verdict.status !== "proven-safe") {
          let detail = `可行 [${verdict.certLo.toFixed(1)}, ${verdict.certHi.toFixed(1)}] m · D=${params.safeDistance.toFixed(1)}`;
          if (verdict.measured && verdict.reading) {
            detail += ` · r=${verdict.reading.value.toFixed(2)}±${params.rangeError.toFixed(2)}`;
          }
          const lines = [`${verdict.a}–${verdict.b}  ${meta.short}`, detail];
          drawPill(mx, my, lines, meta.color, true);
        }
      }
    };

    // ---- 机间间距层：内部已证明链路 + 跨组风险边界 ----
    if (layers.links || layers.risk) {
      for (const verdict of frame.pairs) {
        if (verdict.scope !== "cross") {
          if (layers.links) drawPairLink(verdict, false);
        } else if (verdict.key === focusKey || verdict.status !== "proven-safe") {
          if (layers.risk || verdict.key === focusKey) drawPairLink(verdict, true);
        } else if (layers.links) {
          drawPairLink(verdict, false);
        }
      }
    }

    // ---- 飞机节点（标称图案位置） ----
    for (const ac of scn.aircraft) {
      const p = toScreen(frame.nominal[ac.id]);
      const groupColor = scn.groups[ac.group].color;
      const focused = frame.pairs.some(
        (pd) => pd.key === focusKey && (pd.a === ac.id || pd.b === ac.id),
      );
      const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, focused ? 16 : 11);
      halo.addColorStop(0, groupColor + "aa");
      halo.addColorStop(1, groupColor + "00");
      ctx.fillStyle = halo;
      ctx.fillRect(p.x - 16, p.y - 16, 32, 32);

      if (focused) {
        const fv = frame.pairs.find((pd) => pd.key === focusKey)!;
        ctx.strokeStyle = STATUS_META[fv.status].color + "cc";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (ac.relativeOnly) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = "#0b1226";
        ctx.strokeStyle = "#f0abfc";
        ctx.lineWidth = 2;
        ctx.fillRect(-5.5, -5.5, 11, 11);
        ctx.strokeRect(-5.5, -5.5, 11, 11);
        ctx.restore();
        ctx.fillStyle = "#f0abfc";
        ctx.font = "700 8px IBM Plex Mono, monospace";
        ctx.textAlign = "center";
        ctx.fillText("R", p.x + 8, p.y - 7);
      } else {
        ctx.fillStyle = "#0b1226";
        ctx.strokeStyle = groupColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = groupColor;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      if (layers.labels) {
        ctx.font = "700 12px IBM Plex Mono, PingFang SC, monospace";
        ctx.textAlign = "center";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(4,10,24,.92)";
        ctx.strokeText(ac.id, p.x, p.y - 13);
        ctx.fillStyle = "#f1f5f9";
        ctx.fillText(ac.id, p.x, p.y - 13);
      }
    }

    // ---- 比例尺 ----
    ctx.strokeStyle = "rgba(226,232,240,.7)";
    ctx.lineWidth = 2;
    const scaleX = 24;
    const scaleY = H - 26;
    ctx.beginPath();
    ctx.moveTo(scaleX, scaleY);
    ctx.lineTo(scaleX + 10 * S, scaleY);
    ctx.moveTo(scaleX, scaleY - 5);
    ctx.lineTo(scaleX, scaleY + 5);
    ctx.moveTo(scaleX + 10 * S, scaleY - 5);
    ctx.lineTo(scaleX + 10 * S, scaleY + 5);
    ctx.stroke();
    ctx.fillStyle = "rgba(226,232,240,.7)";
    ctx.font = "10px IBM Plex Mono, monospace";
    ctx.textAlign = "left";
    ctx.fillText("10 m", scaleX + 4 * S, scaleY - 8);
    const attribution = `俯视平面 · 坐标单位 m · 同一组 N=${frame.configs.length} 个可实现解释`;
    ctx.textAlign = "right";
    ctx.font = "10px IBM Plex Mono, PingFang SC, sans-serif";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(4,10,24,.92)";
    ctx.strokeText(attribution, W - 16, 22);
    ctx.fillStyle = "rgba(226,232,240,.72)";
    ctx.fillText(attribution, W - 16, 22);
  }, [scn, frame, layers, focusKey, params.safeDistance, params.anchorBias, params.rangeError]);

  function handleClick(event: React.MouseEvent<HTMLCanvasElement>) {
    if (!onSelectPair) return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * W;
    const y = ((event.clientY - rect.top) / rect.height) * H;
    let best: HitSegment | null = null;
    let bestD = 12;
    for (const hit of hitsRef.current) {
      const d = distToSegment(x, y, hit);
      if (d < bestD) {
        bestD = d;
        best = hit;
      }
    }
    if (best) onSelectPair(best.key);
  }

  function handleMove(event: React.MouseEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * W;
    const y = ((event.clientY - rect.top) / rect.height) * H;
    const hit = hitsRef.current.some((h) => distToSegment(x, y, h) < 12);
    canvas.style.cursor = hit ? "pointer" : "default";
  }

  return (
    <canvas
      ref={canvasRef}
      className="rs-canvas"
      role="img"
      aria-label="机间测距可行域预览：目标图案偏差域、已证明间距与无法排除的接近"
      onClick={handleClick}
      onMouseMove={handleMove}
    />
  );
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
