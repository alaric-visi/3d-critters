/** Six jointed legs, clothed in scales and bristles. */
import * as THREE from 'three';
import { Part, ball, capped, group, rodX } from '../geometry';
import { addHair, type Hair } from '../hair';
import { SIDES, TAU, V3, makeRng } from '../utils';
import { PILE, scaly, sides } from './rig';

const { rnd, rr } = makeRng(7531);

const COXA = 0.09;
const PLANS = [
  { at: V3(0.1, -0.05, 0.6), yaw: -0.75, femur: 0.3, tibia: 0.28, tarsus: 0.24 },
  { at: V3(0.13, -0.08, 0.43), yaw: 0.05, femur: 0.34, tibia: 0.32, tarsus: 0.26 },
  { at: V3(0.13, -0.08, 0.25), yaw: 0.55, femur: 0.36, tibia: 0.36, tarsus: 0.28 },
];
const PALE = { hue: 0.85, sat: 0.85, light: 0.42, glow: 0.7, rough: 0.4, coat: 0.4 };
const DARK = { hue: 0.8, sat: 0.85, light: 0.2, glow: 0.5, rough: 0.5, coat: 0.4 };
const CLAW = { hue: 0.8, sat: 0.4, light: 0.1, glow: 0.2, rough: 0.25, coat: 1, relief: 0.3 };

const knee = (r: number) => ball(r, r, r, 10, 12);
const thorn = (length: number, thick: number) => rodX(length, capped((t) => thick * (1 - t) + 0.0008, 0.1, 0.02), { rings: 7, sides: 8 });
/** Places something that lies along +X, turned sideways and then dipped. */
const bent = (at: THREE.Vector3, yaw: number, dip: number) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, yaw, dip)).setPosition(at);

/** Bristles around a limb lying along +X. */
const bristles = (length: number, radius: number, count: number, reach: [number, number], light: number) =>
  Array.from({ length: count }, (): Hair => {
    const a = rnd() * TAU;
    const out = V3(0, Math.cos(a), Math.sin(a));
    return {
      root: out.clone().multiplyScalar(radius * 0.92).setX(rnd() * length),
      out,
      dir: out.clone().multiplyScalar(0.7).add(V3(rr(0.6, 1.1), rr(-0.15, 0.15), rr(-0.15, 0.15))),
      length: rr(...reach),
      radius: 0.0014,
      colour: { hue: 0.86 + rr(-0.04, 0.04), sat: 0.6, light: rnd() < 0.25 ? light + 0.2 : light },
    };
  });
const LIMB_HAIR = { ...PILE, coat: 0.45, rootShade: 0.5, segments: 3, thinFrom: 1.3 };

/** Limbs darken towards the far end. */
const shaded = (t: number, by: number) => ({ light: PALE.light - by * Math.max(0, t) ** 3 });

type Plan = (typeof PLANS)[number];
/** Grown once per pair of legs and shared by both sides. */
const limbHair = PLANS.map(({ femur, tibia }) => ({
  // Long soft fringe under the thigh, short bristles on the shin.
  femur: [...bristles(femur, 0.021, 300, [0.01, 0.022], 0.42), ...bristles(femur, 0.021, 90, [0.035, 0.06], 0.5).filter(({ out }) => out.y < 0)],
  tibia: bristles(tibia, 0.016, 200, [0.01, 0.024], 0.36),
}));

function buildFoot(joint: THREE.Group, length: number) {
  const foot = new Part(DARK);
  /** Share of the foot taken by each of its five links. */
  [0.34, 0.18, 0.16, 0.14, 0.18].reduce((x, share, k) => {
    const wide = 0.0125 * (1 - k * 0.08);
    // Each link flares at its end and cups the next.
    foot.add(rodX(length * share * 1.06, capped((t) => wide * (0.7 + 0.4 * t), 0.12), { rings: 9, sides: 10 }), {}, V3(x, 0, 0));
    SIDES.forEach((s) => foot.add(thorn(0.02, 0.0028), CLAW, bent(V3(x + length * share * 0.92, -0.007, s * 0.006), -s * 0.5, -0.5)));
    return x + length * share;
  }, 0);
  // Hooked claws either side of a soft pad.
  SIDES.forEach((s) => {
    foot.add(thorn(0.026, 0.0052), CLAW, bent(V3(length, 0, s * 0.006), -s * 0.45, -0.4));
    foot.add(thorn(0.022, 0.0036), CLAW, bent(V3(length + 0.02, -0.008, s * 0.015), -s * 0.2, -1.35));
  });
  foot.add(ball(0.01, 0.006, 0.009, 8, 10), { ...PALE, relief: 0 }, V3(length + 0.005, -0.006, 0));
  foot.build(joint, scaly);
}

function buildLeg(side: THREE.Object3D, plan: Plan) {
  const root = group(side, plan.at);
  root.rotation.y = plan.yaw;
  const coxa = group(root);
  const femur = group(coxa, V3(COXA, 0, 0));
  const tibia = group(femur, V3(plan.femur, 0, 0));
  const foot = group(tibia, V3(plan.tibia, 0, 0));
  new Part(DARK)
    .add(rodX(COXA * 1.1, capped((t) => 0.032 * (0.9 + 0.2 * Math.sin(Math.PI * t)), 0.15), { rings: 10, sides: 12 }))
    .add(knee(0.026), {}, V3(COXA, 0, 0))
    .build(coxa, scaly);
  new Part(PALE)
    .add(rodX(plan.femur, capped((t) => 0.0235 * (0.78 + 0.36 * Math.sin(Math.PI * t ** 0.75)) * (1 - 0.22 * t), 0.04), { rings: 18, sides: 12 }), ({ x }) => shaded(x / plan.femur, 0.24))
    .add(knee(0.0185), DARK, V3(plan.femur, 0, 0))
    .build(femur, scaly);
  const shin = new Part(PALE)
    .add(rodX(plan.tibia, capped((t) => 0.0145 * (0.95 + 0.25 * t), 0.05), { rings: 16, sides: 12 }), ({ x }) => shaded(x / plan.tibia, 0.2))
    .add(knee(0.0145), DARK, V3(plan.tibia, 0, 0));
  // Two rows of spines down the shin and a pair of long spurs at the end.
  for (let k = 0; k < 7; k++) SIDES.forEach((s) => shin.add(thorn(0.024, 0.003), CLAW, bent(V3(plan.tibia * (0.25 + 0.1 * k), -0.01, s * 0.009), -s * 0.7, -0.55)));
  SIDES.forEach((s) => shin.add(thorn(0.055, 0.0055), DARK, bent(V3(plan.tibia * 0.97, -0.01, s * 0.012), s * 0.4, -0.5)));
  shin.build(tibia, scaly);
  buildFoot(foot, plan.tarsus);
  return { coxa, femur, tibia, foot };
}
interface Leg {
  /** Coxa, femur, tibia, foot. */
  joints: THREE.Group[];
  /** 0 front, 1 middle, 2 hind. */
  pair: number;
}
const built = sides.map((side) => PLANS.map((plan) => buildLeg(side, plan)));
PLANS.forEach((_, pair) => {
  addHair(built.map((legs) => legs[pair].femur), limbHair[pair].femur, LIMB_HAIR);
  addHair(built.map((legs) => legs[pair].tibia), limbHair[pair].tibia, LIMB_HAIR);
});
/** Right side then left, front to back. */
export const legs: Leg[] = built.flatMap((side) => side.map(({ coxa, femur, tibia, foot }, pair) => ({ joints: [coxa, femur, tibia, foot], pair })));

/** Bend of each joint: one row per pair of legs. */
export const POSE = {
  tuck: [
    [-1.3, -0.2, -1.9, 0.3],
    [-1.35, -0.15, -2.0, 0.3],
    [-1.4, -0.1, -2.1, 0.3],
  ],
  stand: [
    [-1.0, 0.75, -1.45, 0.75],
    [-1.1, 0.8, -1.4, 0.7],
    [-1.1, 0.75, -1.35, 0.65],
  ],
  yawTuck: [0.55, 0.45, 0.35],
};
