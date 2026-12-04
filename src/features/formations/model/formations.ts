import type { Formation } from "../../../shared/document";
export const initialFormations: Formation[] = [
  {
    id: "opening",
    name: "序幕 · 光环",
    kind: "ring",
    center: { x: 0, y: 0, z: 48 },
    scale: 25,
    hold: 4,
    duration: 9,
  },
  {
    id: "heart",
    name: "相遇 · 心形",
    kind: "heart",
    center: { x: 7, y: 0, z: 53 },
    scale: 25,
    hold: 5,
    duration: 12,
  },
  {
    id: "wave",
    name: "流动 · 光潮",
    kind: "wave",
    center: { x: -5, y: 0, z: 46 },
    scale: 25,
    hold: 4,
    duration: 10,
  },
  {
    id: "finale",
    name: "终章 · 星芒",
    kind: "star",
    center: { x: 0, y: 0, z: 52 },
    scale: 28,
    hold: 6,
    duration: 10,
  },
];
