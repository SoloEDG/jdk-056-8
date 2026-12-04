import type { FlightPath, Vec3 } from "../../../shared/document";
export function makePaths(from: Vec3[], to: Vec3[], lift: number, bend: number): FlightPath[] {
  return from.map((start, drone) => {
    const end = to[drone];
    const side = drone % 2 ? 1 : -1;
    return {
      drone,
      points: [
        start,
        {
          x: start.x + (end.x - start.x) / 3,
          y: start.y + side * bend,
          z: start.z + (end.z - start.z) / 3 + lift,
        },
        {
          x: start.x + ((end.x - start.x) * 2) / 3,
          y: end.y + side * bend,
          z: start.z + ((end.z - start.z) * 2) / 3 + lift,
        },
        end,
      ],
    };
  });
}
