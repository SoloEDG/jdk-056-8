import type { ShowPlan, Vec3 } from "../../../shared/document";
import { locationAt } from "../../timeline";
import { shapePoints } from "../../formations";
import { bezier } from "../../paths";
export function positionsAt(plan: ShowPlan, time: number): Vec3[] {
  const location = locationAt(plan, time);
  return location.leg
    ? location.leg.paths.map((path) => bezier(path, location.progress))
    : shapePoints(location.formation!, plan.count);
}
