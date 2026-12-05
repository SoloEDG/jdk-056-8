import type { Vec2 } from "./types";

/** 确定性伪随机数（mulberry32），保证回放/导出/重算的读数与解释可复现 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(...nums: number[]): number {
  let h = 2166136261;
  for (const n of nums) {
    h ^= Math.floor(n * 1000) | 0;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 圆盘内均匀采样 */
export function sampleDisk(rng: () => number, radius: number): Vec2 {
  const r = radius * Math.sqrt(rng());
  const angle = rng() * Math.PI * 2;
  return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
}

export function dist2(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function fmt(value: number, digits = 1): string {
  return value.toFixed(digits);
}
