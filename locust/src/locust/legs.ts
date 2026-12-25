/** Six legs. The front two pairs are built here; the great jumping thighs and shins come from `hindLegs.ts`. */
import * as THREE from 'three';
import { dim } from '../finish';
import { Part, ball, capped, group, mesh, rodX } from '../geometry';
import { addHair } from '../hair';
import { SIDES, V3, bell, makeRng, mirrored, mixTint, ramp } from '../utils';
import { hindFemur, hindTibia } from './hindLegs';
import { addSpine, bristles, tarsus, type Limb } from './limbs';
import { BRISTLE, COLOURS, body, chitin } from './rig';

const rng = makeRng(5566);

interface LegPlan {
  /** Where the hip meets the body, where the thigh hinges on it, and where the foot rests, all on the right side. */
  root: THREE.Vector3;
  hip: THREE.Vector3;
  foot: THREE.Vector3;
  /** Thickness of the hip joint. */
  coxa: number;
  femur: number;
  tibia: number;
  tarsus: number;
  /** Which way the knee points: across, up and forwards. */
  knee: THREE.Vector3;
  /** Where the foot is held in flight, from the hip. */
  tucked: THREE.Vector3;
  hind: boolean;
}
/** Front, middle, hind. */
export const LEG_PLANS: readonly LegPlan[] = [
  { root: V3(0.14, -0.2, 0.95), hip: V3(0.26, -0.29, 1.02), foot: V3(0.72, 0, 1.62), coxa: 0.085, femur: 0.52, tibia: 0.53, tarsus: 0.27, knee: V3(0.45, 1, 0.1), tucked: V3(0.18, -0.22, 0.42), hind: false },
  { root: V3(0.18, -0.22, 0.56), hip: V3(0.32, -0.3, 0.52), foot: V3(1.08, 0, 0.42), coxa: 0.095, femur: 0.56, tibia: 0.6, tarsus: 0.3, knee: V3(0.45, 1, 0), tucked: V3(0.32, -0.3, -0.22), hind: false },
  { root: V3(0.17, -0.12, 0.17), hip: V3(0.4, -0.13, 0.06), foot: V3(0.76, 0, -1.02), coxa: 0.13, femur: 1.32, tibia: 1.3, tarsus: 0.4, knee: V3(0.32, 0.6, -1), tucked: V3(0.16, -0.62, -0.12), hind: true },
];

function femur({ femur: length }: LegPlan): Limb {
  const radius = (t: number) => 0.062 * Math.sin(Math.PI * (0.1 + 0.82 * t)) ** 0.5 * (1 - 0.28 * t) + 0.008;
  const part = new Part({ rough: 0.3, coat: 0.85, relief: 0.85 });
  part.add(
    // Flattened and keeled, with a groove beneath for the shin to fold into.
    rodX(length, capped(radius, 0.05, 0.04), {
      rings: 40,
      sides: 28,
      section: (a) => (1 - 0.2 * Math.abs(Math.sin(a))) * (1 + 0.05 * bell(Math.abs(Math.sin(a)) - 0.75, 0.12)) * (1 - 0.14 * bell(Math.cos(a) + 1, 0.12)),
    }),
    ({ x, y }) => {
      const t = x / length;
      const band = Math.max(bell(t - 0.42, 0.05), bell(t - 0.7, 0.045)) * ramp(-0.03, 0.02, y);
      const tone = mixTint(COLOURS.limb, COLOURS.stripe, 0.75 * band);
      return { ...tone, light: tone.light * (1 - 0.45 * ramp(0.87, 1, t)) * (1 - 0.35 * ramp(0.12, 0, t)), open: 0.75 + 0.25 * ramp(-0.05, 0.02, y) };
    },
  );
  part.add(ball(0.037, 0.039, 0.033, 14, 18), dim(COLOURS.limb, 0.55), V3(length, 0, 0));
  return { shape: part.geometry(), hairs: bristles(rng, length, (t) => radius(t) * 0.86, 320, [0.014, 0.03], dim(COLOURS.limb, 0.9)) };
}

function tibia({ tibia: length }: LegPlan): Limb {
  const radius = (t: number) => 0.034 * (1 - 0.26 * t) + 0.003 + 0.01 * bell(t - 0.98, 0.05);
  const part = new Part({ rough: 0.3, coat: 0.85, relief: 0.8 });
  part.add(
    rodX(length, capped(radius, 0.03, 0.02), { rings: 40, sides: 20, section: (a) => 1 + 0.05 * Math.cos(4 * a) }),
    ({ x }) => dim(COLOURS.limb, (1.08 - 0.45 * ramp(0.9, 1, x / length)) * (1 - 0.45 * ramp(0.09, 0, x / length))),
  );
  part.add(ball(0.026, 0.027, 0.025, 12, 16), dim(COLOURS.limb, 0.55), V3(length, 0, 0));
  // Two rows along the inner side, to grip stems.
  SIDES.forEach((s) => {
    for (let k = 0; k < 7; k++) {
      const t = 0.3 + 0.095 * k;
      addSpine(part, V3(t * length, -radius(t) * 0.8, s * 0.017), V3(0.75, -0.7, s * 0.45), 0.062, 0.0072);
    }
    [-0.6, 0.5].forEach((up) => addSpine(part, V3(length * 0.975, up * 0.03, s * 0.026), V3(1, up * 0.6, s * 0.5), 0.07, 0.0078));
  });
  return { shape: part.geometry(), hairs: bristles(rng, length, radius, 420, [0.016, 0.036], dim(COLOURS.limb, 0.95)) };
}

/** Pieces are grown once per pair of legs, then mirrored for the left side. */
function addPair({ shape, hairs }: Limb) {
  const joints = SIDES.map(() => group(body));
  const mounts = joints.map((joint, side) => {
    const mount = group(joint);
    mount.scale.z = SIDES[side];
    mesh(shape, chitin, mount);
    return mount;
  });
  addHair(mounts, hairs, BRISTLE);
  return joints;
}

/** Left then right, front to back. */
export const legs = LEG_PLANS.flatMap((plan, pair) => {
  const parts = plan.hind ? [hindFemur(plan.femur), hindTibia(plan.tibia), tarsus(plan.tarsus, 1.3, COLOURS.shin)] : [femur(plan), tibia(plan), tarsus(plan.tarsus, 1, COLOURS.limb)];
  const [femurs, tibias, tarsi] = parts.map(addPair);
  return SIDES.map((s, side) => {
    const home = mirrored(s, plan.foot);
    return {
      plan,
      s,
      femur: femurs[side],
      tibia: tibias[side],
      tarsus: tarsi[side],
      hip: mirrored(s, plan.hip),
      tucked: mirrored(s, plan.tucked),
      /** Where the foot rests, where it is, where its step began and where it will end. */
      home,
      toe: home.clone(),
      lift: home.clone(),
      target: home.clone(),
      /** Front and hind on one side step with the middle leg on the other. */
      phase: (pair === 1) === (s < 0) ? 0.5 : 0,
      swinging: false,
      /** 0 with the foot on the sand, 1 held up in flight. */
      airborne: 0,
      /** Hip to ankle as a fraction of the leg's full length. */
      stretch: 0,
    };
  });
});
export type Leg = (typeof legs)[number];
