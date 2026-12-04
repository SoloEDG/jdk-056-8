import type { Conflict, ShowPlan } from "../../../shared/document";
export function safetySummary(plan: ShowPlan, conflicts: Conflict[]) {
  return {
    count: conflicts.length,
    speed: Math.max(...plan.legs.map((leg) => leg.peakSpeed)),
    shortest: Math.min(...conflicts.map((conflict) => conflict.distance)),
  };
}
