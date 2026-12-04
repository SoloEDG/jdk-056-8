import type { Conflict, ShowPlan } from "../../../shared/document";
import { distance } from "../../../shared/vector";
import { bezier } from "../../paths";
import { shapePoints } from "../../formations";
export function checkPlan(plan: ShowPlan, minimum: number) {
  const conflicts: Conflict[] = [];
  plan.formations.forEach((formation, index) => {
    const points = shapePoints(formation, plan.count);
    const time = index === 0 ? 0 : plan.legs[index - 1].end;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const separation = distance(points[i], points[j]);
        if (separation < minimum)
          conflicts.push({ first: i, second: j, distance: separation, time, leg: index - 1 });
      }
    }
  });
  plan.legs.forEach((leg, legIndex) => {
    for (let i = 0; i < leg.paths.length; i++) {
      for (let j = i + 1; j < leg.paths.length; j++) {
        let best = Infinity;
        let moment = 0;
        for (let sample = 0; sample <= 80; sample++) {
          const t = sample / 80;
          const separation = distance(bezier(leg.paths[i], t), bezier(leg.paths[j], t));
          if (separation < best) {
            best = separation;
            moment = t;
          }
        }
        if (best < minimum)
          conflicts.push({
            first: i,
            second: j,
            distance: best,
            time: leg.start + moment * leg.duration,
            leg: legIndex,
          });
      }
    }
  });
  return conflicts.sort((a, b) => a.time - b.time);
}
