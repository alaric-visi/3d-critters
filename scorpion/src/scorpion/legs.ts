/** Eight walking legs, each in four moving parts: thigh, knee, shin, and a foot with spurs and a pair of claws. */
import * as THREE from 'three';
import { dim } from '../finish';
import { Part, ball, capped, group, sweep } from '../geometry';
import { mirrorLimb, type Limb } from '../skin';
import { SIDES, V3, lerp, mirrored } from '../utils';
import { addShaft, addSpine, coat } from './limbs';
import { LEG_PLANS } from './plan';
import { COLOURS, body, skin } from './rig';

type Plan = (typeof LEG_PLANS)[number];

/** Flattened from side to side, and deepest near the body. */
function thigh({ femur: length, thick }: Plan): Limb {
  const part = new Part({ rough: 0.3, coat: 0.8, relief: 0.8 });
  addShaft(part, { length, tall: thick * 1.12, wide: thick * 0.74, taper: 0.16, swell: 0.18, colour: COLOURS.leg, keels: [{ at: 0.35, height: 0.07, beads: 14 }, { at: 2.7, height: 0.1, beads: 18 }] });
  part.add(ball(thick * 0.62, thick * 0.7, thick * 0.56, 12, 18), { ...COLOURS.membrane, open: 0.55 });
  return { shape: part.geometry(), hairs: coat({ length, tall: thick * 1.15, wide: thick * 0.8, count: 44, reach: [0.025, 0.06] }) };
}
function knee({ patella: length, thick }: Plan): Limb {
  const part = new Part({ rough: 0.3, coat: 0.8, relief: 0.8 });
  addShaft(part, { length, tall: thick * 0.98, wide: thick * 0.7, taper: 0.2, swell: 0.26, colour: dim(COLOURS.leg, 1.05), keels: [{ at: 1.2, height: 0.06 }, { at: 2.6, height: 0.09, beads: 16 }] });
  part.add(ball(thick * 0.6, thick * 0.66, thick * 0.52, 12, 18), { ...COLOURS.membrane, open: 0.55 });
  return { shape: part.geometry(), hairs: coat({ length, tall: thick * 1.05, wide: thick * 0.78, count: 50, reach: [0.025, 0.065] }) };
}
function shin({ tibia: length, thick }: Plan): Limb {
  const part = new Part({ rough: 0.3, coat: 0.8, relief: 0.7 });
  const [tall, wide] = [thick * 0.68, thick * 0.54];
  addShaft(part, { length, tall, wide, taper: 0.22, swell: 0.1, colour: COLOURS.leg, rings: 20, sides: 16 });
  part.add(ball(thick * 0.5, thick * 0.52, thick * 0.44, 10, 16), { ...COLOURS.membrane, open: 0.55 });
  SIDES.forEach((s) => addSpine(part, V3(length * 0.94, -tall * 0.62, s * wide * 0.4), V3(0.9, -0.75, s * 0.4), 0.075, 0.01, COLOURS.leg));
  return { shape: part.geometry(), hairs: coat({ length, tall, wide, count: 80, reach: [0.03, 0.075], stand: 0.7 }) };
}
/** Two links, the second finer, then the claws. The sole is on the -Y side. */
function foot({ tarsus, thick }: Plan): Limb {
  const part = new Part({ rough: 0.3, coat: 0.8, relief: 0.5 });
  const length = tarsus - 0.035;
  const split = length * 0.56;
  const [tall, wide] = [thick * 0.5, thick * 0.42];
  addShaft(part, { length: split, tall, wide, taper: 0.2, swell: 0.06, colour: dim(COLOURS.leg, 0.95), rings: 18, sides: 14 });
  const second = new Part({ rough: 0.3, coat: 0.8, relief: 0.4 });
  addShaft(second, { length: length - split + 0.012, tall: tall * 0.72, wide: wide * 0.76, taper: 0.3, swell: 0.14, colour: dim(COLOURS.leg, 0.72), rings: 16, sides: 12 });
  SIDES.forEach((s) => {
    addSpine(part, V3(split * 0.95, -tall * 0.6, s * wide * 0.4), V3(0.9, -0.7, s * 0.5), 0.058, 0.0085, COLOURS.leg);
    // Rows of short spines grip the ground.
    for (let k = 0; k < 6; k++) addSpine(second, V3(0.03 + ((length - split - 0.05) * k) / 5, -tall * 0.5, s * wide * 0.32), V3(0.5, -1, s * 0.35), 0.026, 0.0045);
    const claw = new THREE.CatmullRomCurve3([V3(-0.012, 0, s * 0.004), V3(0.022, 0.012, s * 0.02), V3(0.046, -0.004, s * 0.032), V3(0.054, -0.028, s * 0.034)].map((p) => p.setX(p.x + length - split)));
    second.add(sweep(claw, capped((t) => 0.0098 * (1 - 0.85 * t), 0.05, 0.05), { rings: 9, sides: 7 }), { ...COLOURS.dark, rough: 0.2, coat: 1, relief: 0 });
  });
  part.join(second, V3(split - 0.006, 0, 0));
  return { shape: part.geometry(), hairs: coat({ length, tall: lerp(tall, tall * 0.7, 0.4), wide: wide * 0.85, count: 105, reach: [0.018, 0.05], stand: 0.75, thick: 0.0013 }) };
}

/** Left then right, front to back. */
export const legs = LEG_PLANS.flatMap((plan, pair) => {
  const right = [thigh(plan), knee(plan), shin(plan), foot(plan)];
  return SIDES.map((s) => {
    const joints = right.map(() => group(body));
    joints.forEach((joint, i) => skin.attach(s > 0 ? right[i] : mirrorLimb(right[i], 'z'), joint));
    const [femur, patella, tibia, tarsus] = joints;
    return { plan, pair, s, hip: mirrored(s, plan.hip), rest: mirrored(s, plan.foot), femur, patella, tibia, tarsus };
  });
});
export type Leg = (typeof legs)[number];
