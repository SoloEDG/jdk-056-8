import type { Vec3 } from "../../../shared/document";
export function project(point: Vec3, top: boolean) {
  return top
    ? { x: 450 + point.x * 5, y: 250 + point.y * 7 }
    : { x: 450 + point.x * 5 + point.y * 2.1, y: 555 - point.z * 5 + point.y * 1.4 };
}
