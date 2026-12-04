export type Vec3 = { x: number; y: number; z: number };
export type ShapeKind = "ring" | "heart" | "wave" | "star";
export type Formation = {
  id: string;
  name: string;
  kind: ShapeKind;
  center: Vec3;
  scale: number;
  hold: number;
  duration: number;
};
export type FlightPath = { drone: number; points: [Vec3, Vec3, Vec3, Vec3] };
export type Leg = {
  from: string;
  to: string;
  start: number;
  duration: number;
  end: number;
  paths: FlightPath[];
  peakSpeed: number;
};
export type ShowPlan = { formations: Formation[]; legs: Leg[]; total: number; count: number };
export type Conflict = {
  first: number;
  second: number;
  time: number;
  distance: number;
  leg: number;
};
