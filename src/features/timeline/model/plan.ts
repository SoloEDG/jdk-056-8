import type { Formation, ShowPlan } from "../../../shared/document";
import { shapePoints } from "../../formations";
import { bezierSpeed, makePaths } from "../../paths";
export function makePlan(
  formations: Formation[],
  count: number,
  maxSpeed: number,
  lift: number,
  bend: number,
): ShowPlan {
  let time = formations[0].hold;
  const legs = formations.slice(1).map((destination, index) => {
    const source = formations[index];
    const paths = makePaths(
      shapePoints(source, count),
      shapePoints(destination, count),
      lift,
      bend,
    );
    const peakParametric = Math.max(
      ...paths.flatMap((path) =>
        Array.from({ length: 65 }, (_, sample) => bezierSpeed(path, sample / 64)),
      ),
    );
    const duration = Math.max(
      destination.duration,
      Math.ceil((peakParametric / maxSpeed) * 10) / 10,
    );
    const leg = {
      from: source.id,
      to: destination.id,
      start: time,
      duration,
      end: time + duration,
      paths,
      peakSpeed: peakParametric / duration,
    };
    time = leg.end + destination.hold;
    return leg;
  });
  return { formations, legs, total: time, count };
}
