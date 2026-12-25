/** The pincers: an upper arm, a forearm, and a swollen hand with one fixed and one moving finger. */
import * as THREE from 'three';
import { mixPaint } from '../finish';
import { Part, ball, capped, group, loft, sweep } from '../geometry';
import type { Hair } from '../hair';
import { mirrorLimb, type Limb } from '../skin';
import { SIDES, TAU, V3, bell, lerp, makeRng, mirrored, ramp } from '../utils';
import { addShaft, coat, keeled, type Keel } from './limbs';
import { PALP } from './plan';
import { COLOURS, body, skin } from './rig';

const { rnd, rr } = makeRng(7788);

function arm(length: number, thick: number, swell: number, count: number): Limb {
  const part = new Part({ rough: 0.29, coat: 0.85 });
  const beads = Math.round(length * 24);
  addShaft(part, { length, tall: thick * 0.9, wide: thick, swell, taper: -0.04, colour: COLOURS.palp, keels: [{ at: 0.72, height: 0.13, beads }, { at: 2.4, height: 0.11, beads }, { at: 1.57, height: 0.05, beads }], rings: 44, sides: 32 });
  part.add(ball(thick * 0.66, thick * 0.64, thick * 0.64, 14, 22), { ...COLOURS.membrane, open: 0.6 });
  return { shape: part.geometry(), hairs: coat({ length, tall: thick * 0.95, wide: thick * 1.05, count, reach: [0.03, 0.1] }) };
}

/** Everything about the hand is given for the right side, where +Z is the inner side and the fixed finger's. */
const FINGERS_AT = 0.45;
/** Hinge of the moving finger. */
const HINGE = V3(FINGERS_AT, 0, -0.082);
const fixedMiddle = (t: number) => 0.074 * ramp(0.3, 0.6, t) + 0.03 * bell(t - 0.7, 0.16) - 0.052 * ramp(0.74, 1, t);
const MOVING = new THREE.CatmullRomCurve3([V3(-0.03, 0, 0.005), V3(0.1, 0, -0.022), V3(0.24, 0, -0.024), V3(0.38, -0.004, 0.02), V3(0.49, -0.012, 0.088)]);
const TOOTH = { ...COLOURS.dark, rough: 0.25, coat: 1, relief: 0 };

function hand(): Limb {
  const part = new Part({ rough: 0.26, coat: 0.9 });
  const keels: Keel[] = [{ at: 0.35, height: 0.06, beads: 22 }, { at: 0.95, height: 0.07, beads: 22 }, { at: 1.6, height: 0.05 }, { at: 2.5, height: 0.06, beads: 22 }];
  const palm = (t: number) => Math.sin(Math.PI * Math.min(1, 0.13 + (0.72 * t) / 0.5)) ** 0.62;
  const finger = (t: number) => 0.058 * (1 - 0.8 * ramp(0.45, 1.05, t)) + 0.004;
  const share = (t: number) => ramp(0.57, 0.4, t);
  const slice = capped(() => 1, 0.05, 0.03);
  part.add(
    loft(
      (t) => ({
        x: PALP.hand * t - 0.02,
        y: 0.014 * ramp(0.4, 0.7, t) - 0.03 * ramp(0.75, 1, t),
        z: fixedMiddle(t),
        tall: lerp(finger(t), 0.13 * palm(t), share(t)) * slice(t),
        wide: lerp(finger(t) * 0.92, 0.168 * palm(t), share(t)) * slice(t),
      }),
      { rings: 72, sides: 38, section: (a, t) => 1 + (keeled(keels, a, t) - 1) * ramp(0.62, 0.5, t) },
    ),
    ({ x, y }) => {
      const t = x / PALP.hand;
      const tip = ramp(0.42, 0.56, t);
      const tone = mixPaint(COLOURS.hand, COLOURS.finger, tip);
      const joint = ramp(0.08, 0, t);
      return { ...tone, light: tone.light * (1 - 0.5 * joint), rough: lerp(0.26, 0.2, tip), relief: 1 - 0.75 * tip, open: (1 - 0.5 * joint) * (0.75 + 0.25 * ramp(-0.12, 0.03, y)) };
    },
  );
  part.add(ball(0.066, 0.062, 0.062, 14, 22), { ...COLOURS.membrane, open: 0.6 });
  // A row of small teeth down the inner edge, with a larger one every fourth.
  for (let k = 0; k < 17; k++) {
    const t = 0.52 + (0.43 * k) / 16;
    const size = (k % 4 === 1 ? 0.0125 : 0.0085) * (1 - 0.4 * (k / 16));
    part.add(ball(size, size, size * 1.3, 6, 8), TOOTH, V3(PALP.hand * t - 0.02, 0.014 * ramp(0.4, 0.7, t) - 0.03 * ramp(0.75, 1, t), fixedMiddle(t) - finger(t) * 0.92));
  }
  // Long, fine feelers that sense moving air, standing among shorter bristles.
  const feelers = Array.from({ length: 30 }, (): Hair => {
    const [a, t] = [rnd() * TAU, rr(0.08, 0.5)];
    const out = V3(0, Math.cos(a), Math.sin(a));
    return { root: V3(t * PALP.hand, 0.12 * palm(t) * Math.cos(a), 0.158 * palm(t) * Math.sin(a)), out, dir: out.clone().setX(0.12), length: rr(0.16, 0.27), radius: 0.0011, colour: COLOURS.hair };
  });
  return { shape: part.geometry(), hairs: [...feelers, ...coat({ length: 0.46, tall: 0.124, wide: 0.16, count: 190, reach: [0.03, 0.09] }), ...fingerFur(0.5, 0.95)] };
}
const fingerFur = (from: number, to: number) =>
  Array.from({ length: 50 }, (): Hair => {
    const [a, t] = [rnd() * TAU, rr(from, to)];
    const out = V3(0, Math.cos(a), Math.sin(a));
    return { root: V3(t * PALP.hand - 0.02, 0.035 * Math.cos(a), fixedMiddle(t) + 0.035 * Math.sin(a)), out, dir: out.clone().setX(0.7), length: rr(0.02, 0.06), radius: 0.0013, colour: COLOURS.hair };
  });

function movingFinger(): Limb {
  const part = new Part({ ...COLOURS.finger, rough: 0.2, coat: 1, relief: 0.25 });
  const width = (t: number) => 0.056 * (1 - 0.82 * t) + 0.004;
  part.add(sweep(MOVING, capped(width, 0.05, 0.02), { rings: 36, sides: 20 }));
  part.add(ball(0.062, 0.066, 0.058, 16, 22));
  for (let k = 0; k < 16; k++) {
    const t = 0.16 + (0.78 * k) / 15;
    const size = (k % 4 === 3 ? 0.0125 : 0.0085) * (1 - 0.4 * (k / 15));
    part.add(ball(size, size, size * 1.3, 6, 8), TOOTH, MOVING.getPointAt(t).add(V3(0, 0, width(t) * 0.97)));
  }
  const hairs = Array.from({ length: 60 }, (): Hair => {
    const t = rr(0.05, 0.85);
    const a = rr(0, TAU);
    const out = V3(0, Math.cos(a), Math.sin(a));
    return { root: MOVING.getPointAt(t).addScaledVector(out, width(t) * 0.9), out, dir: out.clone().setX(0.7), length: rr(0.02, 0.06), radius: 0.0013, colour: COLOURS.hair };
  });
  return { shape: part.geometry(), hairs };
}

const right = [arm(PALP.femur, 0.082, 0.16, 90), arm(PALP.patella, 0.094, 0.26, 120), hand(), movingFinger()];
const left = right.map((limb) => mirrorLimb(limb, 'z'));

/** Left then right. */
export const palps = SIDES.map((s) => {
  const [femur, patella, palm] = [group(body), group(body), group(body)];
  const finger = group(palm, V3(HINGE.x, HINGE.y, s * HINGE.z));
  [femur, patella, palm, finger].forEach((joint, i) => skin.attach((s > 0 ? right : left)[i], joint));
  return { s, shoulder: mirrored(s, PALP.shoulder), femur, patella, palm, finger };
});
export type Palp = (typeof palps)[number];
