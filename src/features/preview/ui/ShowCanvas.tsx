import { useEffect, useRef } from "react";
import type { ShowPlan } from "../../../shared/document";
import { bezier } from "../../paths";
import { positionsAt } from "../model/positions";
import { project } from "../lib/projection";
export function ShowCanvas({
  plan,
  time,
  top,
  trails,
}: {
  plan: ShowPlan;
  time: number;
  top: boolean;
  trails: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    canvas.width = 900;
    canvas.height = 600;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#0e162c";
    context.fillRect(0, 0, 900, 600);
    for (let star = 0; star < 100; star++) {
      context.fillStyle = "rgba(199,214,255,.3)";
      context.fillRect((star * 127.7) % 900, (star * 79.3) % 450, 1, 1);
    }
    context.strokeStyle = "#293453";
    context.lineWidth = 1;
    for (let value = -80; value <= 80; value += 10) {
      const a = project({ x: value, y: -35, z: 0 }, top);
      const b = project({ x: value, y: 35, z: 0 }, top);
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
    }
    if (trails)
      for (const leg of plan.legs)
        for (const path of leg.paths) {
          context.strokeStyle = "rgba(130,166,236,.10)";
          context.beginPath();
          for (let i = 0; i <= 20; i++) {
            const point = project(bezier(path, i / 20), top);
            if (i === 0) context.moveTo(point.x, point.y);
            else context.lineTo(point.x, point.y);
          }
          context.stroke();
        }
    positionsAt(plan, time).forEach((position, drone) => {
      const point = project(position, top);
      const hue = 190 + (drone / plan.count) * 125;
      const halo = context.createRadialGradient(point.x, point.y, 0, point.x, point.y, 10);
      halo.addColorStop(0, `hsla(${hue},100%,80%,.8)`);
      halo.addColorStop(1, `hsla(${hue},100%,80%,0)`);
      context.fillStyle = halo;
      context.fillRect(point.x - 10, point.y - 10, 20, 20);
      context.fillStyle = "#e3efff";
      context.beginPath();
      context.arc(point.x, point.y, 2.7, 0, Math.PI * 2);
      context.fill();
    });
  }, [plan, time, top, trails]);
  return <canvas ref={ref} aria-label="无人机演出预览" />;
}
