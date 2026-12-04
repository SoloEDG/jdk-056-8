import type { ShowPlan } from "../../../shared/document";
export function locationAt(plan: ShowPlan, time: number) {
  const moving = plan.legs.find((leg) => time >= leg.start && time < leg.end);
  if (moving)
    return { leg: moving, progress: (time - moving.start) / moving.duration, formation: null };
  const arrived = plan.legs.filter((leg) => time >= leg.end).at(-1);
  return {
    leg: null,
    progress: 0,
    formation: plan.formations.find(
      (formation) => formation.id === (arrived?.to ?? plan.formations[0].id),
    )!,
  };
}
