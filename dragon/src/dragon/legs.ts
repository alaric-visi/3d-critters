/** Four legs: muscled, scaled, bending smoothly at the joints, with knuckled toes and hooked claws. */
import * as THREE from 'three';
import { bell, clamp, lerp, profile, TAU, UP, V3 } from '../utils';
import { poseLimb } from './limb';
import { CLAW, CREASE, PLATE, SCALE } from './paints';
import { type Leg, legs, root } from './pose';
import { addChain, setFrame } from './rig';
import { capped, rigidTube, type Sculpture, shade, tube } from './sculpt';
import { stationAt } from './spine';

const FRONT = { thigh: 0.85, shin: 0.8, foot: 0.38, girth: 1, hipT: 0.31 };
const HIND = { thigh: 1.0, shin: 0.95, foot: 0.5, girth: 1.2, hipT: 0.5 };
const buildOf = (leg: Leg) => (leg.front ? FRONT : HIND);

const KNOTS = [0, 0.45, 0.86, 1] as const;
/** Three toes forward and one behind. */
const TOES = [-0.45, 0, 0.45, Math.PI];
const DEW = 3;

const limbs = legs.map((leg) => ({
  leg,
  chain: addChain(28),
  foot: addChain(1),
  toes: TOES.map(() => addChain(1)),
  knee: V3(),
  ankle: V3(),
  footAt: V3(),
}));
type Limb = (typeof limbs)[number];

/* ---------- form ---------- */

const girth = profile([0, 0.27], [0.14, 0.28], [0.3, 0.2], [0.42, 0.14], [0.48, 0.138], [0.6, 0.128], [0.74, 0.088], [0.86, 0.082], [0.95, 0.1], [1, 0.1]);

function buildLeg(sculpture: Sculpture, { leg, chain, foot, toes }: Limb) {
  const { thigh, shin, girth: heft } = buildOf(leg);
  const length = thigh + shin + 0.2;
  const surface = tube(chain, length, (t, a) => {
    const front = Math.sin(a);
    const muscle = 0.2 * bell(t - 0.18, 0.12) * front ** 2 + 0.22 * bell(t - 0.58, 0.08) * Math.max(0, -front) + 0.16 * bell(t - 0.45, 0.035) * Math.max(0, front);
    return girth(t) * heft * (1 + muscle) * capped(t, 0.13);
  });
  const hue = SCALE.hue + (leg.front ? 0.04 : 0.09);
  sculpture.skin(surface, 40, 20, [length, 0.9], () => ({ ...CREASE, hue }), 0.008);
  sculpture.scales(surface, {
    around: 19,
    pitch: (t) => Math.max(0.014, (0.74 * TAU * girth(t) * heft) / 19 / length),
    from: 0.01,
    to: 0.99,
    long: 1.9,
    wide: 1.12,
    lift: (t) => 0.008 + 0.05 * girth(t),
    keel: 0.7,
    paint: (t, a) => ({ ...SCALE, hue: hue + 0.06 * t, light: SCALE.light * (1.02 - 0.3 * Math.max(0, Math.sin(a)) - 0.22 * t) }),
  });
  buildFoot(sculpture, foot.first, toes.map((toe) => toe.first), heft, hue + 0.07);
}

function buildFoot(sculpture: Sculpture, foot: number, toes: number[], heft: number, hue: number) {
  const skin = { ...CREASE, hue, light: 0.4, open: 0.85 };
  const pad = rigidTube(foot, [V3(0, 0.06, -0.12), V3(0, 0.015, 0), V3(0, -0.045, 0.16)], (t) => heft * 0.115 * Math.pow(Math.sin(Math.PI * clamp(0.08 + 0.86 * t, 0, 1)), 0.5));
  sculpture.skin(pad, 14, 16, [0.4, 0.6], () => skin);
  sculpture.scales(pad, { around: 13, pitch: () => 0.1, from: 0.08, to: 0.9, long: 1.8, wide: 1.1, lift: () => 0.012, keel: 0.5, facets: 2, paint: () => ({ ...SCALE, hue, light: 0.38 }) });

  toes.forEach((frame, k) => {
    const size = heft * (k === DEW ? 0.68 : 1);
    const path = [V3(0, 0, 0.02), V3(0, 0.035, 0.15), V3(0, -0.025, 0.26), V3(0, -0.105, 0.36), V3(0, -0.11, 0.42)].map((p) => p.multiplyScalar(size));
    // Two knuckles and a pad under each joint.
    const toe = rigidTube(frame, path, (t, a) => size * (0.066 - 0.018 * t + 0.014 * (bell(t - 0.36, 0.08) + bell(t - 0.7, 0.07)) - 0.03 * bell(t - 1, 0.06)) * (1 + 0.1 * Math.max(0, -Math.sin(a)) * Math.sin(t * 22)));
    sculpture.skin(toe, 26, 12, [0.45, 0.35], () => skin);
    // Broad plates across the top of the toe.
    for (let i = 0; i < 9; i++)
      sculpture.grid(3, 6, (u, v) => ({
        spot: toe(0.06 + i * 0.1 + u * 0.13, TAU / 4 + (v * 2 - 1) * 1.15, size * (0.003 + 0.013 * u - 0.012 * (v * 2 - 1) ** 4)),
        paint: shade({ ...PLATE, hue: hue + 0.03, light: 0.42 }, 0.35 + 0.65 * u, 0.85 + 0.2 * u),
      }));
    const claw = [V3(0, -0.085, 0.37), V3(0, -0.04, 0.47), V3(0, -0.09, 0.575), V3(0, -0.2, 0.6)].map((p) => p.multiplyScalar(size));
    sculpture.spike(frame, claw, (t) => size * 0.047 * Math.pow(1 - t, 0.8) + 0.002, (t) => shade(CLAW, 0.7 + 0.3 * t, 1.5 - 0.7 * t), { nt: 14, na: 10, flatten: 0.72 });
  });
}
export const buildLegs = (sculpture: Sculpture) => limbs.forEach((limb) => buildLeg(sculpture, limb));

/* ---------- movement ---------- */

/** Bends a two-bone limb to reach `end`, writing the joint and the end actually reached. Returns the way it bends. */
function reach(from: THREE.Vector3, end: THREE.Vector3, l1: number, l2: number, bend: THREE.Vector3, joint: THREE.Vector3, reached: THREE.Vector3) {
  const d = V3().subVectors(end, from);
  const c = clamp(d.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.995);
  d.normalize();
  const out = bend.addScaledVector(d, -bend.dot(d)).normalize();
  const angle = Math.acos(clamp((l1 * l1 + c * c - l2 * l2) / (2 * l1 * c), -1, 1));
  joint.copy(from).addScaledVector(d, l1 * Math.cos(angle)).addScaledVector(out, l1 * Math.sin(angle));
  reached.copy(from).addScaledVector(d, c);
  return out;
}

const matrix = new THREE.Matrix4();
const [turn, toeTurn] = [new THREE.Quaternion(), new THREE.Quaternion()];
const euler = new THREE.Euler();
const [x, y, z] = [V3(), V3(), V3()];
function setTurned(i: number, at: THREE.Vector3, q: THREE.Quaternion) {
  setFrame(i, at, x.set(1, 0, 0).applyQuaternion(q), y.set(0, 1, 0).applyQuaternion(q));
}

function poseLeg(limb: Limb) {
  const { leg, knee, ankle, footAt } = limb;
  const { front, side, standing } = leg;
  const { thigh, shin, foot: instep, hipT } = buildOf(leg);
  const { at, ahead, side: across, up, radius } = stationAt(hipT);
  const hip = at.addScaledVector(across, side * radius * 0.62).addScaledVector(up, -radius * 0.35);

  // Tucked against the belly in flight, on its plant when standing.
  const foot = hip
    .clone()
    .addScaledVector(ahead, front ? -0.75 : -1.25)
    .addScaledVector(up, front ? -0.25 : -0.15)
    .lerp(root.worldToLocal(leg.plant.clone()), standing);
  const heel = foot
    .clone()
    .addScaledVector(up, instep * lerp(0.35, 0.9, standing))
    .addScaledVector(ahead, lerp(-0.25, 0, standing) * (front ? 1 : -0.2));
  const bend = reach(hip, heel, thigh, shin, ahead.clone().multiplyScalar(front ? -1 : 1).addScaledVector(up, 0.2), knee, ankle);
  footAt.copy(ankle).lerp(foot, 0.5);
  poseLimb(limb.chain, { points: [hip, knee, ankle, footAt], knots: KNOTS, round: 0.09 }, bend);
  poseFoot(limb, ahead, up);
}

/** Flat on the rock when standing, trailing in flight. */
function poseFoot({ leg, foot, toes, footAt }: Limb, ahead: THREE.Vector3, up: THREE.Vector3) {
  const { standing, grip } = leg;
  const planted = standing > 0.5;
  z.copy(ahead);
  if (planted) z.setY(0).normalize();
  x.crossVectors(planted ? UP : up.clone().addScaledVector(ahead, 0.6).normalize(), z).normalize();
  y.crossVectors(z, x);
  turn.setFromRotationMatrix(matrix.makeBasis(x, y, z));
  if (!planted) turn.multiply(toeTurn.setFromEuler(euler.set(0.9 * (1 - standing), 0, 0)));
  setTurned(foot.first, footAt, turn);
  toes.forEach((toe, k) => {
    const curl = k === DEW ? -0.3 : lerp(0.5, -0.12 + grip * 0.18, standing);
    toeTurn.setFromEuler(euler.set(curl, TOES[k], 0)).premultiply(turn);
    setTurned(toe.first, footAt, toeTurn);
  });
}
export const poseLegs = () => limbs.forEach(poseLeg);
