import type { FlightPath, Vec3 } from "../../../shared/document";
export function bezier(path: FlightPath, t: number): Vec3 {
  const [p0, p1, p2, p3] = path.points;
  const u = 1 - t;
  return {
    x: u ** 3 * p0.x + 3 * u ** 2 * t * p1.x + 3 * u * t ** 2 * p2.x + t ** 3 * p3.x,
    y: u ** 3 * p0.y + 3 * u ** 2 * t * p1.y + 3 * u * t ** 2 * p2.y + t ** 3 * p3.y,
    z: u ** 3 * p0.z + 3 * u ** 2 * t * p1.z + 3 * u * t ** 2 * p2.z + t ** 3 * p3.z,
  };
}
export function bezierSpeed(path: FlightPath, t: number) {
  const [a, b, c, d] = path.points;
  const axis = (key: keyof Vec3) =>
    3 *
    ((1 - t) ** 2 * (b[key] - a[key]) +
      2 * (1 - t) * t * (c[key] - b[key]) +
      t ** 2 * (d[key] - c[key]));
  return Math.hypot(axis("x"), axis("y"), axis("z"));
}
