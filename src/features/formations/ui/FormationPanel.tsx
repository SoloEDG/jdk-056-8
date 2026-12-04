import type { Formation, ShapeKind } from "../../../shared/document";
export function FormationPanel({
  formations,
  active,
  select,
  update,
}: {
  formations: Formation[];
  active: string;
  select: (id: string) => void;
  update: (formation: Formation) => void;
}) {
  const current = formations.find((formation) => formation.id === active)!;
  return (
    <section>
      <h2>编队图形</h2>
      <ol className="formation-list">
        {formations.map((formation, index) => (
          <li key={formation.id}>
            <button aria-pressed={active === formation.id} onClick={() => select(formation.id)}>
              <span className="mono">{String(index + 1).padStart(2, "0")}</span>
              {formation.name}
            </button>
          </li>
        ))}
      </ol>
      <label>
        图形
        <select
          aria-label="编队图形"
          value={current.kind}
          onChange={(event) => update({ ...current, kind: event.target.value as ShapeKind })}
        >
          <option value="ring">光环</option>
          <option value="heart">心形</option>
          <option value="wave">光潮</option>
          <option value="star">星芒</option>
        </select>
      </label>
      {(["x", "y", "z"] as const).map((axis) => (
        <label key={axis}>
          {axis.toUpperCase()} 位置 <output>{current.center[axis]} m</output>
          <input
            aria-label={axis.toUpperCase() + "位置"}
            type="range"
            min={axis === "z" ? 30 : -30}
            max={axis === "z" ? 80 : 30}
            value={current.center[axis]}
            onChange={(event) =>
              update({ ...current, center: { ...current.center, [axis]: +event.target.value } })
            }
          />
        </label>
      ))}
      <label>
        图形尺度 <output>{current.scale} m</output>
        <input
          aria-label="图形尺度"
          type="range"
          min="15"
          max="35"
          value={current.scale}
          onChange={(event) => update({ ...current, scale: +event.target.value })}
        />
      </label>
    </section>
  );
}
