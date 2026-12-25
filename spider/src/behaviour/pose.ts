/** Moves every joint of the spider to suit what it is doing. Everything follows its target with some weight. */
import * as THREE from 'three';
import { orient } from '../geometry';
import { BODY_Y, FEELER, abdomen, body, feelers, jaws, spider, type Feeler, type Leg } from '../spider';
import { Follower, V3, clamp, lerp, ramp } from '../utils';
import { feet, gait } from './gait';
import { motion, type Mode } from './motion';
import { bendKnee } from './reach';
import { bounce } from './tasks';

const UP = V3(0, 1, 0);

/* ---------- body ---------- */

interface Stance {
  /** How far the body moves towards the web, and how far its front dips. */
  low: number;
  dip: number;
  /** How far the abdomen is raised from its resting angle. */
  tail: number;
}
const STANDING: Stance = { low: 0, dip: 0, tail: 0.04 };
const STANCES: Partial<Record<Mode, Stance>> = {
  alert: { low: 0.08, dip: 0.05, tail: 0.02 },
  run: { low: -0.03, dip: 0, tail: 0.12 },
  feel: { low: 0.02, dip: 0.06, tail: 0.1 },
  turn: { low: -0.05, dip: 0, tail: 0.16 },
  wrap: { low: -0.02, dip: 0.03, tail: 0.18 },
  bite: { low: 0.0, dip: 0.13, tail: 0.1 },
};
const ride = { z: new Follower(BODY_Y), pitch: new Follower(), roll: new Follower(), low: new Follower(), dip: new Follower(), sway: new Follower(), hangX: new Follower(), hangZ: new Follower(), tail: new Follower(0.04), drag: new Follower() };

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const [ahead, right, out] = [V3(), V3(), V3(0, 0, 1)];
const [basis, lean] = [new THREE.Matrix4(), new THREE.Quaternion()];
/** Lifts and tilts the whole spider to the height of its feet. */
function rideOnFeet(dt: number) {
  // A foot in the air counts for the thread it left, not its own height.
  const height = (keep: (leg: Leg) => boolean) => mean(feet.filter(({ leg, busy }) => keep(leg) && !busy).map(({ toe, lift, step }) => (step === null ? toe.z : lift.z)).concat(ride.z.value - BODY_Y));
  const [front, rear] = [height((leg) => leg.pair < 2), height((leg) => leg.pair >= 2)];
  const [near, far] = [height((leg) => leg.s > 0), height((leg) => leg.s < 0)];
  const [sin, cos] = [Math.sin(motion.heading), Math.cos(motion.heading)];
  spider.position.set(motion.x, motion.y, ride.z.follow((front + rear) / 2 + BODY_Y, 2.2, dt));
  basis.makeBasis(right.set(-sin, cos, 0), out, ahead.set(cos, sin, 0));
  lean.setFromEuler(new THREE.Euler(ride.pitch.follow(Math.atan2(rear - front, 2.4), 1.8, dt), 0, ride.roll.follow(Math.atan2(near - far, 2.6), 1.8, dt)));
  spider.quaternion.setFromRotationMatrix(basis).multiply(lean);
}
/** It leans over the feet that carry it, and hangs a little from them all. */
function swayBody(dt: number, { low, dip }: Stance, beat: number, breath: number) {
  const [sin, cos] = [Math.sin(motion.heading), Math.cos(motion.heading)];
  const carrying = feet.reduce((sum, { leg, step }) => sum + (step === null ? leg.s : 0), 0) / 4;
  const sway = ride.sway.follow(carrying, 3.5, dt);
  // Its weight pulls it down the web, whichever way it faces.
  body.position.set(
    0.02 * sway + ride.hangX.follow(-0.035 * cos, 2, dt),
    -ride.low.follow(low, 3, dt) + 0.014 * gait.walking * Math.sin(beat) + 0.004 * breath + 0.07 * bounce(),
    ride.hangZ.follow(-0.035 * sin, 2, dt),
  );
  body.rotation.set(ride.dip.follow(dip, 2.6, dt), 0.03 * gait.walking * Math.sin(beat / 2), -0.025 * sway);
}
/** The abdomen is heavy: it lags behind turns, sags down the web and bobs with each step. */
function swingAbdomen(dt: number, t: number, { tail }: Stance, beat: number, breath: number) {
  const spinning = motion.mode === 'wrap' ? 1 : 0;
  const drag = ride.drag.follow(clamp(-0.07 * motion.turn, -0.17, 0.17) + 0.05 * Math.cos(motion.heading), 1.4, dt);
  abdomen.rotation.set(
    ride.tail.follow(tail, 1.8, dt) + 0.012 * breath + 0.03 * gait.walking * Math.sin(beat - 0.9) - 0.05 * bounce() + 0.03 * spinning * Math.sin(t * 9),
    drag + 0.025 * gait.walking * Math.sin(beat / 2 - 0.7) + 0.07 * spinning * Math.sin(t * 4.5),
    0,
  );
  abdomen.scale.set(1 + 0.008 * breath, 1 + 0.012 * breath, 1);
}
export function carryBody(dt: number, t: number) {
  const stance = STANCES[motion.mode] ?? STANDING;
  const beat = gait.stride * Math.PI * 4;
  const breath = Math.sin(t * 1.7);
  rideOnFeet(dt);
  swayBody(dt, stance, beat, breath);
  swingAbdomen(dt, t, stance, beat, breath);
}

/* ---------- legs ---------- */

const [toe, wrist, ankle, kneeA, kneeB, away, bendUp, line, lifted, aside] = Array.from({ length: 10 }, () => V3());
/** Bend between knee and shin: more when the foot is close, nearly straight when it is far. */
const FOLD = { far: 0.3, near: 1.2 };
function poseLeg({ s, pair, hip, plan, joints }: Leg, at: THREE.Vector3, step: number | null, loop: number) {
  const { femur, patella, tibia, metatarsus, tarsus } = plan;
  body.worldToLocal(toe.copy(at));
  away.set(toe.x - hip.x, 0, toe.z - hip.z);
  const stretch = away.length() / (femur + patella + tibia + metatarsus + tarsus);
  away.normalize();
  // The foot comes down on its thread at a slant, flatter the further it reaches, and trails as it is lifted.
  const slant = lerp(0.35, 1.25, ramp(0.35, 0.9, stretch)) - (step === null ? 0 : 0.35 * Math.sin(Math.PI * step));
  aside.set(s * 1.8, 0, pair ? 0.2 : 0.7).multiplyScalar(loop);
  line.copy(away).multiplyScalar(-slant * 0.8 * (1 - loop)).add(UP).add(aside).normalize();
  wrist.copy(toe).addScaledVector(line, tarsus);
  line.copy(away).multiplyScalar(-slant * 1.25 * (1 - loop)).add(UP).add(aside).normalize();
  ankle.copy(wrist).addScaledVector(line, metatarsus);
  bendUp.copy(UP).addScaledVector(away, 0.2 * (1 - loop)).add(aside);
  bendUp.x += s * plan.splay;
  // The hind legs reach under the abdomen for silk.
  if (pair === 3) bendUp.y -= 0.9 * loop;
  // Knee and shin act as one bent link, so the leg reduces to a single knee.
  const fold = lerp(FOLD.near, FOLD.far, ramp(0.4, 0.95, ankle.distanceTo(hip) / (femur + patella + tibia)));
  const link = Math.sqrt(patella ** 2 + tibia ** 2 + 2 * patella * tibia * Math.cos(fold));
  bendKnee(hip, ankle, femur, link, bendUp, kneeA);
  const tilt = Math.asin(clamp((tibia * Math.sin(fold)) / link, -1, 1));
  line.subVectors(ankle, kneeA).normalize();
  lifted.copy(bendUp).addScaledVector(line, -bendUp.dot(line)).normalize();
  kneeB.copy(kneeA).addScaledVector(line, patella * Math.cos(tilt)).addScaledVector(lifted, patella * Math.sin(tilt));
  const chain = [hip, kneeA, kneeB, ankle, wrist, toe];
  joints.forEach((joint, i) => orient(joint, chain[i], chain[i + 1], bendUp));
}
export const poseLegs = () => feet.forEach(({ leg, toe: at, step, loop }) => poseLeg(leg, at, step, loop));

/* ---------- feelers and jaws ---------- */

const [tip, elbow, hand, outwards] = [V3(), V3(), V3(), V3()];
function poseFeeler({ s, hip, joints }: Feeler, t: number) {
  const eager = motion.mode === 'feel' || motion.mode === 'bite' ? 1 : 0;
  const tap = Math.max(0, Math.sin(t * (eager ? 11 : 3.1) + s * 1.3));
  tip.set(s * (0.2 - 0.05 * eager + 0.02 * Math.sin(t * 1.3 + s)), -0.27 + (0.05 + 0.03 * eager) * tap, 0.74 + 0.05 * Math.sin(t * 1.9 + s * 2));
  hand.copy(tip).add(line.set(0, 0.8, -0.35).normalize().multiplyScalar(FEELER.foot));
  bendKnee(hip, hand, FEELER.upper, FEELER.lower, outwards.set(s * 0.5, 1, 0.1), elbow);
  const chain = [hip, elbow, hand, tip];
  joints.forEach((joint, i) => orient(joint, chain[i], chain[i + 1], outwards));
}

const gape = new Follower();
export function poseMouth(dt: number, t: number) {
  feelers.forEach((feeler) => poseFeeler(feeler, t));
  const biting = motion.mode === 'bite';
  const open = gape.follow(biting ? 1 : 0, 3, dt);
  jaws.forEach(({ s, base, tip: fang }) => {
    // They spread, then work one after the other.
    const chew = biting ? Math.sin(t * 6 + (s > 0 ? 0 : 1.6)) : 0;
    base.rotation.set(0.02 * Math.sin(t * 2.3 + s) - 0.12 * open + 0.09 * chew, 0, s * (0.03 + 0.13 * open));
    fang.rotation.z = s * (0.05 + 0.75 * open + 0.4 * open * chew);
  });
}
