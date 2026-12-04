import type { Conflict, ShowPlan } from "../../../shared/document";
import { safetySummary } from "../lib/report";
export function SafetyPanel({
  plan,
  conflicts,
  minimum,
  maxSpeed,
  limits,
  seek,
}: {
  plan: ShowPlan;
  conflicts: Conflict[];
  minimum: number;
  maxSpeed: number;
  limits: (minimum: number, maxSpeed: number) => void;
  seek: (time: number) => void;
}) {
  const summary = safetySummary(plan, conflicts);
  return (
    <section>
      <h2>
        碰撞检查{" "}
        <span className={summary.count ? "warning" : "success"}>
          {summary.count ? summary.count + " 处风险" : "采样未见风险"}
        </span>
      </h2>
      <label>
        最小间距 <output>{minimum} m</output>
        <input
          aria-label="最小间距"
          type="range"
          min="1"
          max="6"
          step=".2"
          value={minimum}
          onChange={(event) => limits(+event.target.value, maxSpeed)}
        />
      </label>
      <label>
        速度上限 <output>{maxSpeed} m/s</output>
        <input
          aria-label="速度上限"
          type="range"
          min="2"
          max="8"
          step=".5"
          value={maxSpeed}
          onChange={(event) => limits(minimum, +event.target.value)}
        />
      </label>
      <dl>
        <div>
          <dt>转场峰值速度</dt>
          <dd data-testid="peak-speed">{summary.speed.toFixed(2)} m/s</dd>
        </div>
      </dl>
      <p>曲线以 80 段检查；实际飞行需另行专业验证。</p>
      <ol className="conflicts">
        {conflicts.slice(0, 10).map((conflict, index) => (
          <li key={index}>
            <button onClick={() => seek(conflict.time)}>
              <span>
                #{conflict.first + 1} / #{conflict.second + 1}
              </span>
              <span>
                {conflict.distance.toFixed(2)} m · {conflict.time.toFixed(1)} s
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
