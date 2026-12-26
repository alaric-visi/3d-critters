/**
 * ANATOMY
 * The measurements everything else is built from. The beetle is a grown female that never leaves her larval form: a
 * hooded shield over the head, two broad thorax plates that carry the legs, and a tail of nine narrower segments.
 * At rest she lies along z, nose towards +z, with the bottom rim of her armour at height 0.
 */
import * as THREE from 'three';
import { V3, lerp } from '../utils';

export type Side = 1 | -1;
export const SIDES: readonly Side[] = [1, -1];

export interface Segment {
  kind: 'hood' | 'thorax' | 'tail' | 'tip';
  /** Where its hinge is. */
  z: number;
  /** Half its width, spines included. */
  half: number;
  /** Front to back, along the middle. */
  length: number;
  /** Height of the middle above the rim. */
  arch: number;
}

const TAIL = 8;
const FIRST_TAIL = 0.03;
const TAIL_STEP = 0.158;
/** From the nose back. Each one's back edge lies over the front of the next. */
export const SEGMENTS: readonly Segment[] = [
  { kind: 'hood', z: 0.98, half: 0.64, length: 0.74, arch: 0.185 },
  { kind: 'thorax', z: 0.56, half: 0.76, length: 0.48, arch: 0.205 },
  { kind: 'thorax', z: 0.22, half: 0.75, length: 0.44, arch: 0.2 },
  ...Array.from({ length: TAIL }, (_, i): Segment => {
    const t = i / (TAIL - 1);
    return { kind: 'tail', z: FIRST_TAIL - i * TAIL_STEP, half: lerp(0.66, 0.4, t ** 1.2), length: 0.245, arch: lerp(0.185, 0.11, t) };
  }),
  { kind: 'tip', z: FIRST_TAIL - TAIL * TAIL_STEP, half: 0.21, length: 0.27, arch: 0.09 },
];
export const TIP = SEGMENTS.length - 1;

export const HEAD_Z = 1.2;
/** How far the head can come out from under the hood. */
export const NECK_REACH = 0.4;

export interface LegPlan {
  side: Side;
  /** 0 front, 1 middle, 2 hind. Also the segment that carries it. */
  pair: number;
  /** Relative to the segment's hinge. */
  hip: THREE.Vector3;
  /** Where the foot rests: to the side of the path, and ahead of the hinge. */
  stand: { aside: number; ahead: number };
}
const PAIRS = [
  { hip: [0.17, -0.02, 0.02], stand: { aside: 0.66, ahead: 0.34 } },
  { hip: [0.2, -0.02, -0.02], stand: { aside: 0.78, ahead: 0.02 } },
  { hip: [0.2, -0.02, -0.04], stand: { aside: 0.74, ahead: -0.2 } },
] as const;
export const LEGS: readonly LegPlan[] = PAIRS.flatMap(({ hip: [x, y, z], stand }, pair) =>
  SIDES.map((side) => ({ side, pair, hip: V3(x * side, y, z), stand: { aside: stand.aside * side, ahead: stand.ahead } })),
);
/** Lengths of the parts of a leg. */
export const COXA = 0.12;
export const FEMUR = 0.31;
export const TIBIA = 0.31;
export const TARSUS = 0.12;

export const FEELER = [0.075, 0.1, 0.13] as const;
