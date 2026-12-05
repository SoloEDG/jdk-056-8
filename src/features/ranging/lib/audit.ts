import type { AuditEvent, FrameAnalysis, AnalysisParams, RangeLink, RangeReading, Scenario } from "../model/types";

export interface AuditBundleInput {
  scenario: Scenario;
  params: AnalysisParams;
  links: RangeLink[];
  readings: RangeReading[];
  frames: FrameAnalysis[];
  events: AuditEvent[];
}

function serializeFrame(frame: FrameAnalysis, params: AnalysisParams) {
  return {
    t: frame.t,
    overall: frame.overall,
    anchorStatus: frame.anchors.map((a) => ({ anchorId: a.id, available: a.available })),
    availableAnchors: frame.availableAnchors,
    independentRadius: frame.independentRadius,
    thetaBound: frame.thetaBound,
    activeReadingIds: frame.activeReadingIds,
    crossRangeActive: frame.crossActive,
    crossRangeAt: frame.crossAddAt ?? null,
    parametersAtAnalysis: params,
    safetyConclusions: frame.statements.map((s) => ({ tone: s.tone, statement: s.text })),
    pairBoundaries: frame.pairs.map((p) => ({
      key: p.key,
      a: p.a,
      b: p.b,
      scope: p.scope,
      verdict: p.status,
      certifiedIntervalM: [round(p.certLo), round(p.certHi)],
      ensembleIntervalM: [round(p.ensLo), round(p.ensHi)],
      thresholdM: params.safeDistance,
      measured: p.measured,
      rawRange: p.reading
        ? {
            id: p.reading.id,
            linkId: p.reading.linkId,
            atTimeS: p.reading.t,
            valueM: p.reading.value,
            errorBoundM: p.reading.error,
            origin: p.reading.origin,
          }
        : null,
    })),
  };
}

const round = (v: number) => Math.round(v * 1000) / 1000;

export function buildAuditBundle(input: AuditBundleInput) {
  const { scenario: scn, params, links, readings, frames, events } = input;
  return {
    format: "ranging-safety-audit",
    version: 1,
    exportedAt: new Date().toISOString(),
    coordinateSystem: "top-down plan view, meters; z altitude layer held equal in this analysis",
    scenario: {
      name: scn.name,
      tMaxSeconds: scn.tMax,
      frameStepSeconds: scn.dt,
      stage: scn.stage,
      anchors: scn.anchors,
      aircraft: scn.aircraft,
      groups: Object.values(scn.groups).map((g) => ({ id: g.id, name: g.name, keyframes: g.keyframes })),
      rangingLinks: links,
    },
    analysisParameters: params,
    /** 原始测距台账：规程读数与操作员新增读数均原样保留，不被重算覆盖 */
    rawRanges: readings.map((r) => ({
      id: r.id,
      linkId: r.linkId,
      timeS: r.t,
      valueM: r.value,
      errorBoundM: r.error,
      origin: r.origin,
      note: r.note ?? null,
    })),
    /** 回放时间轴上每一帧“当时成立”的安全结论与风险边界 */
    conclusionTimeline: frames.map((f) => serializeFrame(f, params)),
    auditEvents: events,
  };
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1500);
}

export function downloadAuditJson(input: AuditBundleInput): void {
  const bundle = buildAuditBundle(input);
  const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
  downloadTextFile(`ranging-safety-audit-${stamp}.json`, JSON.stringify(bundle, null, 2), "application/json");
}

function csvCell(value: unknown): string {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function downloadRangesCsv(readings: RangeReading[], links: RangeLink[]): void {
  const linkOf = new Map(links.map((l) => [l.id, l]));
  const header = ["readingId", "linkId", "pair", "scope", "timeS", "rawValueM", "errorBoundM", "origin", "linkWindow"];
  const rows = readings.map((r) => {
    const link = linkOf.get(r.linkId);
    return [
      r.id,
      r.linkId,
      link ? `${link.a}-${link.b}` : "",
      link?.scope ?? "",
      r.t,
      r.value,
      r.error,
      r.origin,
      link ? `${link.window[0]}-${link.window[1]}` : "",
    ]
      .map(csvCell)
      .join(",");
  });
  const csv = "﻿" + [header.join(","), ...rows].join("\n");
  const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
  downloadTextFile(`ranging-raw-ranges-${stamp}.csv`, csv, "text/csv;charset=utf-8");
}
