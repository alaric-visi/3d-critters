/**
 * ANATOMY
 * The measurements everything else is built from. The wasp is a common wasp worker. She is modelled facing +z with the
 * middle of her thorax at the origin; her head, legs and feelers are each modelled around their own joint.
 */
import * as THREE from 'three';
import { track } from '../geometry';
import { TAU, V3, bell } from '../utils';

export type Side = 1 | -1;
export const SIDES: readonly Side[] = [1, -1];

/* ---------- abdomen ---------- */

/** Where the waist joins the thorax. */
export const WAIST = V3(0, -0.06, -0.325);
/** Front of the abdomen. Distances along it are measured backwards from here. */
export const ABDOMEN_Z = -0.36;
/** Where each of the six rings starts, and where the last one ends. */
export const RINGS = [0, 0.2, 0.4, 0.575, 0.735, 0.87, 1.0] as const;
export const RING_COUNT = RINGS.length - 1;
export const girth = track([
  [0, 0.034], [0.03, 0.05], [0.07, 0.125], [0.12, 0.187], [0.2, 0.226], [0.35, 0.25], [0.5, 0.246], [0.65, 0.22], [0.8, 0.167], [0.9, 0.11], [0.97, 0.052], [1, 0.02],
]);

/* ---------- head ---------- */

/** Where the head rests, from the middle of the thorax, and where it pivots, from its own middle. */
export const HEAD_AT = V3(0, 0.005, 0.44);
export const NECK = V3(0, 0.01, -0.09);
export const SKULL = V3(0.232, 0.205, 0.115);
export const SOCKET = { jaw: V3(0.088, -0.148, 0.062), palp: V3(0.03, -0.175, 0.03), feeler: V3(0.04, 0.03, 0.106) };
/** Between the closed jaws, from the middle of the head. */
export const MOUTH = V3(0, -0.235, 0.085);

/** A direction from the middle of the head: `turn` from straight ahead towards her side, and `rise` above level. */
export const facing = (turn: number, rise: number) => V3(Math.sin(turn) * Math.cos(rise), Math.sin(rise), Math.cos(turn) * Math.cos(rise));

const EYE = { turn: 1.04, rise: 0.06, wide: 0.5, tall: 0.88 };
/** Outline of an eye: round, but for the notch in its inner edge that makes it kidney-shaped. */
const notched = (angle: number) => 1 - 0.52 * bell(angle - 0.42, 0.4);
/** The direction of a point on an eye: `out` of the way from its middle to its rim. */
export function eyeAt(angle: number, out: number, side: number) {
  const r = out * notched(angle > Math.PI ? angle - TAU : angle);
  const n = facing(EYE.turn - Math.cos(angle) * r * EYE.wide, EYE.rise + Math.sin(angle) * r * EYE.tall);
  n.x *= side;
  return n;
}
/** How far out from the middle of the nearer eye a direction is: 1 at the rim. */
export function eyeShare(n: THREE.Vector3) {
  const across = (EYE.turn - Math.atan2(Math.abs(n.x), n.z)) / EYE.wide;
  const up = (Math.asin(n.y) - EYE.rise) / EYE.tall;
  return Math.hypot(across, up) / notched(Math.atan2(up, across));
}

/** Scape first, then the whip that bends from its tip. */
export const FEELER = [0.17, 0.095, 0.1, 0.1, 0.095, 0.085] as const;

/* ---------- legs ---------- */

export interface LegPlan {
  side: Side;
  /** 0 front, 1 middle, 2 hind. */
  pair: number;
  hip: THREE.Vector3;
  /** Way the first part points, away from the hip. */
  splay: THREE.Vector3;
  coxa: number;
  femur: number;
  tibia: number;
  /** The long first part of the foot, and the four short ones that lie flat on the wood. */
  heel: number;
  toes: number;
  /** Way the knee points. */
  bend: THREE.Vector3;
  /** Where the foot rests when she stands, and how it hangs in flight, both from the middle of the thorax. */
  stand: THREE.Vector3;
  hang: THREE.Vector3;
}
const PAIRS = [
  { hip: [0.085, -0.155, 0.2], splay: [0.55, -0.6, 0.5], coxa: 0.12, femur: 0.25, tibia: 0.23, heel: 0.11, toes: 0.13, bend: [0.75, 1, 0.45], stand: [0.4, 0, 0.6], hang: [0.13, -0.46, 0.34] },
  { hip: [0.11, -0.185, 0.02], splay: [0.8, -0.55, 0], coxa: 0.12, femur: 0.3, tibia: 0.29, heel: 0.13, toes: 0.15, bend: [0.6, 1, 0.1], stand: [0.66, 0, 0.06], hang: [0.24, -0.72, -0.06] },
  { hip: [0.1, -0.165, -0.15], splay: [0.75, -0.5, -0.45], coxa: 0.13, femur: 0.35, tibia: 0.41, heel: 0.19, toes: 0.18, bend: [0.55, 1, -0.35], stand: [0.64, 0, -0.62], hang: [0.2, -0.92, -0.62] },
] as const;
export const LEGS: readonly LegPlan[] = PAIRS.flatMap((plan, pair) =>
  SIDES.map((side) => {
    const mirrored = ([x, y, z]: readonly [number, number, number]) => V3(x * side, y, z);
    return { ...plan, side, pair, hip: mirrored(plan.hip), splay: mirrored(plan.splay).normalize(), bend: mirrored(plan.bend), stand: mirrored(plan.stand), hang: mirrored(plan.hang) };
  }),
);
