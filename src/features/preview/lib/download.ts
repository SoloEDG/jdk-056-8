import type { ShowPlan } from "../../../shared/document";
export function downloadPlan(plan: ShowPlan) {
  const blob = new Blob(
    [JSON.stringify({ version: 1, units: "meters-seconds", ...plan }, null, 2)],
    { type: "application/json" },
  );
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = "drone-show-plan.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
