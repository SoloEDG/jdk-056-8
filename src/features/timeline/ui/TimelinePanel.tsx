import type { Formation, ShowPlan } from "../../../shared/document";
export function TimelinePanel({
  plan,
  time,
  seek,
  running,
  toggle,
  active,
  update,
}: {
  plan: ShowPlan;
  time: number;
  seek: (time: number) => void;
  running: boolean;
  toggle: () => void;
  active: string;
  update: (formation: Formation) => void;
}) {
  const selected = plan.formations.find((formation) => formation.id === active)!;
  return (
    <section className="flight-timeline">
      <div className="section-heading">
        <h2>时间编排</h2>
        <div className="actions">
          <span className="mono">
            {time.toFixed(1)} / {plan.total.toFixed(1)} s
          </span>
          <button className="primary" onClick={toggle}>
            {running ? "暂停预览" : "播放演出"}
          </button>
        </div>
      </div>
      <div className="timeline-legs">
        {plan.legs.map((leg, index) => (
          <button key={leg.to} onClick={() => seek(leg.start)} style={{ flex: leg.duration }}>
            <span>
              {plan.formations[index].name} → {plan.formations[index + 1].name}
            </span>
            <strong>{leg.duration.toFixed(1)} s</strong>
          </button>
        ))}
      </div>
      <input
        aria-label="演出时刻"
        type="range"
        min="0"
        max={plan.total}
        step=".05"
        value={time}
        onChange={(event) => seek(+event.target.value)}
      />
      <div className="timing-fields">
        <label>
          停留秒数
          <input
            aria-label="停留秒数"
            type="number"
            min="1"
            max="20"
            value={selected.hold}
            onChange={(event) =>
              update({ ...selected, hold: Math.max(1, Math.min(20, +event.target.value)) })
            }
          />
        </label>
        <label>
          转场最短秒数
          <input
            aria-label="转场最短秒数"
            type="number"
            min="2"
            max="40"
            value={selected.duration}
            onChange={(event) =>
              update({ ...selected, duration: Math.max(2, Math.min(40, +event.target.value)) })
            }
          />
        </label>
      </div>
    </section>
  );
}
