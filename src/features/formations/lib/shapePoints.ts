import type { Formation, Vec3 } from "../../../shared/document";
export function shapePoints(formation: Formation, count: number): Vec3[] {
  return Array.from({ length: count }, (_, index) => {
    const t = (index / count) * Math.PI * 2;
    let x = Math.cos(t);
    let z = Math.sin(t);
    if (formation.kind === "heart") {
      x = Math.pow(Math.sin(t), 3);
      z = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17;
    }
    if (formation.kind === "star") {
      const radius = 0.68 + 0.32 * Math.cos(5 * t);
      x *= radius;
      z *= radius;
    }
    if (formation.kind === "wave") {
      x = (index / (count - 1)) * 2 - 1;
      z = Math.sin(x * Math.PI * 1.8) * 0.5;
    }
    return {
      x: formation.center.x + x * formation.scale,
      y: formation.center.y + Math.sin(t * 3) * 2,
      z: formation.center.z + z * formation.scale,
    };
  });
}
