/** Eight walking legs, each in five moving parts, and a pair of feelers made the same way. */
import * as THREE from 'three';
import { Part, ball, capped, group, sweep } from '../geometry';
import { mirrorLimb, type Limb } from '../skin';
import { SIDES, V3, mirrored } from '../utils';
import { addShaft, addSpines, coat } from './limbs';
import { COLOURS, LEG_PLANS, body, skin } from './rig';

type Plan = (typeof LEG_PLANS)[number];

interface Segment {
  length: number;
  tall: number;
  wide: number;
  bands: readonly (readonly [number, number])[];
  taper: number;
  swell: number;
  hairs: number;
  spines?: number;
  /** Length of the claws at its end, if it has them. */
  claws?: number;
}
/** One segment with a soft joint at its root. */
function segment({ hairs, spines = 0, claws = 0, ...shaft }: Segment): Limb {
  const part = new Part({ rough: 0.36, coat: 0.6, relief: 0.35 });
  addShaft(part, { ...shaft, rings: Math.round(14 + shaft.length * 34) });
  part.add(ball(shaft.tall * 0.8, shaft.tall * 0.72, shaft.wide * 0.72, 10, 14), { ...COLOURS.membrane, open: 0.55 });
  addSpines(part, shaft, spines, 0.13);
  if (claws) addClaws(part, shaft.length, claws);
  return { shape: part.geometry(), hairs: coat({ ...shaft, count: hairs, reach: [0.035, 0.085] }) };
}

/** Three claws at the end of the foot: a pair of combs and a hook that grips the thread. The sole is on the -Y side. */
function addClaws(part: Part, at: number, size: number) {
  const claw = (side: number, drop: number) =>
    part.add(
      sweep(new THREE.CatmullRomCurve3([V3(at - 0.012, 0, side * 0.004), V3(at + 0.4 * size, 0.1 * size, side * 0.3 * size), V3(at + 0.85 * size, -0.25 * size, side * 0.45 * size), V3(at + 0.8 * size, -drop * size, side * 0.45 * size)]), capped((t) => 0.15 * size * (1 - 0.85 * t), 0.05, 0.05), { rings: 9, sides: 7 }),
      { ...COLOURS.dark, rough: 0.2, coat: 1, relief: 0 },
    );
  SIDES.forEach((s) => claw(s, 0.75));
  claw(0, 0.95);
}

/** From the body outwards. */
function makeLeg({ femur, patella, tibia, metatarsus, tarsus, thick }: Plan): Limb[] {
  return [
    segment({ length: femur, tall: thick * 1.04, wide: thick * 0.92, bands: [[0.4, 0.58], [0.84, 1.1]], taper: 0.22, swell: 0.2, hairs: 240, spines: 6 }),
    segment({ length: patella, tall: thick * 0.86, wide: thick * 0.78, bands: [[0.62, 1.1]], taper: 0.08, swell: 0.16, hairs: 85, spines: 2 }),
    segment({ length: tibia, tall: thick * 0.76, wide: thick * 0.7, bands: [[0.32, 0.5], [0.8, 1.1]], taper: 0.22, swell: 0.1, hairs: 200, spines: 9 }),
    segment({ length: metatarsus, tall: thick * 0.53, wide: thick * 0.5, bands: [[-0.1, 0.08], [0.4, 0.56], [0.86, 1.1]], taper: 0.24, swell: 0.02, hairs: 170, spines: 6 }),
    segment({ length: tarsus - 0.02, tall: thick * 0.4, wide: thick * 0.38, bands: [[0.55, 1.1]], taper: 0.3, swell: 0.06, hairs: 95, claws: 0.05 }),
  ];
}
/** Left then right, front to back. */
export const legs = LEG_PLANS.flatMap((plan, pair) => {
  const right = makeLeg(plan);
  return SIDES.map((s) => {
    const joints = right.map(() => group(body));
    joints.forEach((joint, i) => skin.attach(s > 0 ? right[i] : mirrorLimb(right[i], 'z'), joint));
    return { plan, pair, s, hip: mirrored(s, plan.hip), rest: mirrored(s, plan.foot), joints };
  });
});
export type Leg = (typeof legs)[number];

/* ---------- feelers ---------- */

export const FEELER = { hip: V3(0.13, -0.09, 0.4), upper: 0.27, lower: 0.25, foot: 0.17 };
const right = [
  segment({ length: FEELER.upper, tall: 0.036, wide: 0.033, bands: [[0.7, 1.1]], taper: 0.1, swell: 0.12, hairs: 60 }),
  segment({ length: FEELER.lower, tall: 0.034, wide: 0.031, bands: [[0.3, 0.45], [0.85, 1.1]], taper: 0.1, swell: 0.14, hairs: 80, spines: 4 }),
  segment({ length: FEELER.foot, tall: 0.031, wide: 0.029, bands: [[0.6, 1.1]], taper: 0.45, swell: 0.12, hairs: 90 }),
];
/** Left then right. */
export const feelers = SIDES.map((s) => {
  const joints = right.map(() => group(body));
  joints.forEach((joint, i) => skin.attach(s > 0 ? right[i] : mirrorLimb(right[i], 'z'), joint));
  return { s, hip: mirrored(s, FEELER.hip), joints };
});
export type Feeler = (typeof feelers)[number];
