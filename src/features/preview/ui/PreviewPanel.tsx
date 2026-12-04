import type { ShowPlan } from "../../../shared/document";
import { downloadPlan } from "../lib/download";
export function PreviewPanel({
  plan,
  top,
  setTop,
  trails,
  setTrails,
}: {
  plan: ShowPlan;
  top: boolean;
  setTop: (value: boolean) => void;
  trails: boolean;
  setTrails: (value: boolean) => void;
}) {
  return (
    <div className="preview-toolbar">
      <div className="segmented">
        <button aria-pressed={!top} onClick={() => setTop(false)}>
          观众视角
        </button>
        <button aria-pressed={top} onClick={() => setTop(true)}>
          俯视平面
        </button>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={trails}
          onChange={(event) => setTrails(event.target.checked)}
        />
        显示路径
      </label>
      <button onClick={() => downloadPlan(plan)}>下载编排</button>
    </div>
  );
}
