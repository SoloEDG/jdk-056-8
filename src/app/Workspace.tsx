import { useEffect, useMemo, useState } from "react";
import type { Formation } from "../shared/document";
import { FormationPanel, initialFormations } from "../features/formations";
import { PathPanel } from "../features/paths";
import { makePlan, TimelinePanel } from "../features/timeline";
import { checkPlan, SafetyPanel } from "../features/safety";
import { PreviewPanel, ShowCanvas } from "../features/preview";
export function Workspace() {
  const [formations, setFormations] = useState(initialFormations);
  const [active, setActive] = useState("heart");
  const [lift, setLift] = useState(5);
  const [bend, setBend] = useState(5);
  const [minimum, setMinimum] = useState(2.4);
  const [maxSpeed, setMaxSpeed] = useState(5);
  const [time, setTime] = useState(0);
  const [running, setRunning] = useState(false);
  const [top, setTop] = useState(false);
  const [trails, setTrails] = useState(true);
  const plan = useMemo(
    () => makePlan(formations, 40, maxSpeed, lift, bend),
    [formations, maxSpeed, lift, bend],
  );
  const conflicts = useMemo(() => checkPlan(plan, minimum), [plan, minimum]);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setTime((value) => value + 0.08), 80);
    return () => clearInterval(timer);
  }, [running]);
  useEffect(() => {
    if (time >= plan.total) {
      setTime(plan.total);
      setRunning(false);
    }
  }, [time, plan.total]);
  function update(formation: Formation) {
    setRunning(false);
    setFormations((previous) =>
      previous.map((item) => (item.id === formation.id ? formation : item)),
    );
  }
  function seek(value: number) {
    setRunning(false);
    setTime(value);
  }
  return (
    <div className="drone-app">
      <header>
        <div>
          <span className="eyebrow">SKY CHOREOGRAPHY</span>
          <h1>
            星序 <span>无人机夜空编队设计器</span>
          </h1>
        </div>
        <span className="mono">40 AIRCRAFT / 3D</span>
      </header>
      <main className="drone-layout">
        <aside>
          <FormationPanel
            formations={formations}
            active={active}
            select={setActive}
            update={update}
          />
          <PathPanel
            lift={lift}
            bend={bend}
            update={(nextLift, nextBend) => {
              setLift(nextLift);
              setBend(nextBend);
              setRunning(false);
            }}
          />
        </aside>
        <div className="show-center">
          <PreviewPanel
            plan={plan}
            top={top}
            setTop={setTop}
            trails={trails}
            setTrails={setTrails}
          />
          <ShowCanvas plan={plan} time={time} top={top} trails={trails} />
          <TimelinePanel
            plan={plan}
            time={time}
            seek={seek}
            running={running}
            toggle={() => {
              if (time >= plan.total) setTime(0);
              setRunning((value) => !value);
            }}
            active={active}
            update={update}
          />
        </div>
        <aside>
          <SafetyPanel
            plan={plan}
            conflicts={conflicts}
            minimum={minimum}
            maxSpeed={maxSpeed}
            seek={seek}
            limits={(nextMinimum, nextSpeed) => {
              setMinimum(nextMinimum);
              setMaxSpeed(nextSpeed);
              setRunning(false);
            }}
          />
        </aside>
      </main>
    </div>
  );
}
