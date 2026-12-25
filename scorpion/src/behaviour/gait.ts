/**
 * GAIT
 * Where each foot is in the world. Four feet hold while the other four step, front and third on one side with second and
 * hind on the other. A foot that is down stays exactly where it was put until its turn comes to lift.
 */
import type * as THREE from 'three';
import { heightAt, nudgeFlakes, puff } from '../ground';
import { legs, type Leg } from '../scorpion';
import { V3, clamp, ease, makeRng, smooth } from '../utils';
import { motion } from './motion';

const { rnd } = makeRng(8080);

/** Share of each stride a foot spends on the ground. */
const DUTY = 0.6;
const STRIDE = 0.4;
/** How far a foot may stand from its resting place before the scorpion shuffles to put it right. */
const ASTRAY = 0.13;
/** A foot this far from home is pulled off the ground whether or not it is its turn. */
const TOO_FAR = 0.42;

interface Foot {
  leg: Leg;
  /** In the world. */
  toe: THREE.Vector3;
  /** 0..1 while stepping, otherwise null. */
  step: number | null;
  phase: number;
  lift: THREE.Vector3;
  target: THREE.Vector3;
  /** Small shift that keeps the foot out of a crack. */
  dodge: { x: number; z: number };
  /** Has already stepped in this turn. */
  done: boolean;
}

/** A place given in the scorpion's frame, in the world, after it has moved on for `ahead` seconds. */
function predict(place: THREE.Vector3, ahead: number, out: THREE.Vector3) {
  const heading = motion.heading + motion.turn * ahead;
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const run = motion.speed * ahead;
  return out.set(motion.x + place.x * cos + place.z * sin + Math.sin(motion.heading) * run, 0, motion.z + place.z * cos - place.x * sin + Math.cos(motion.heading) * run);
}
const settle = (p: THREE.Vector3) => p.setY(heightAt(p.x, p.z));

export const feet: Foot[] = legs.map((leg) => {
  const toe = settle(predict(leg.rest, 0, V3()));
  // Those behind step a little later, so the stride ripples along each side.
  const phase = ((leg.pair % 2 === 0) === leg.s > 0 ? 0 : 0.5) + leg.pair * 0.045;
  return { leg, toe, step: null, phase, lift: toe.clone(), target: toe.clone(), dodge: { x: 0, z: 0 }, done: false };
});
/** Place in the stride, 0..1, and how much it is walking, 0..1. */
export const gait = { stride: 0, walking: 0 };

const DODGES = [0, 1, 2, 3, 4].map((k) => (k ? { x: 0.07 * Math.sin(k * 1.57), z: 0.07 * Math.cos(k * 1.57) } : { x: 0, z: 0 }));
/** Of a few places close by, the highest: the middle of a plate rather than a crack. */
const bestDodge = ({ x, z }: THREE.Vector3) => DODGES.reduce((a, b) => (heightAt(x + b.x, z + b.z) > heightAt(x + a.x, z + a.z) + 0.012 ? b : a));

const home = V3();
const astray = (foot: Foot) => {
  predict(foot.leg.rest, 0, home);
  return Math.hypot(foot.toe.x - home.x, foot.toe.z - home.z);
};

function swing(foot: Foot, dt: number, time: number, ahead: number) {
  const step = Math.min(1, (foot.step ?? 0) + dt / time);
  foot.step = step;
  // Lands ahead of its resting place, so that it passes it half way through its time on the ground.
  predict(foot.leg.rest, (1 - step) * time + ahead, foot.target);
  foot.target.x += foot.dodge.x;
  foot.target.z += foot.dodge.z;
  settle(foot.target);
  const { toe, lift, target } = foot;
  toe.lerpVectors(lift, target, smooth(step));
  // Picked up quickly and set down gently.
  toe.y += 0.15 * Math.sin(Math.PI * step ** 0.75);
  if (step < 1) return;
  toe.copy(target);
  foot.step = null;
  if (rnd() < 0.35 + motion.speed) puff(toe, 0.1);
  nudgeFlakes(toe.x, toe.z, 0.13, 0.35);
}

export function stepFeet(dt: number) {
  // The outer feet travel when it turns on the spot, too.
  const pace = Math.hypot(motion.speed, motion.turn * 1.15);
  const moving = pace > 0.06;
  const rate = moving ? clamp((pace * DUTY) / STRIDE, 0.85, 6) : 1.3;
  gait.stride = (gait.stride + rate * dt) % 1;
  gait.walking += ((moving ? 1 : 0) - gait.walking) * ease(6, dt);
  const time = clamp((1 - DUTY) / rate, 0.09, 0.3);
  const ahead = moving ? (0.5 * DUTY) / rate : 0;
  feet.forEach((foot) => {
    const turn = (gait.stride + foot.phase) % 1 >= DUTY;
    if (!turn) foot.done = false;
    if (foot.step === null) {
      const off = astray(foot);
      const due = turn && !foot.done && (moving || off > ASTRAY);
      if (!due && off < TOO_FAR) return;
      foot.done = true;
      foot.step = 0;
      foot.lift.copy(foot.toe);
      foot.dodge = bestDodge(predict(foot.leg.rest, time + ahead, home));
    }
    swing(foot, dt, time, ahead);
  });
}
