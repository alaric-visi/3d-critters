/**
 * GAIT
 * Where each foot is in the world. Four feet hold while the other four step, first and third on one side with second and
 * fourth on the other. A foot holds one point of one thread, and pulls it, until its turn comes to let go.
 */
import * as THREE from 'three';
import { legs, type Leg } from '../spider';
import { PointFollower, V3, clamp, ease, smooth } from '../utils';
import { onSpoke, onWeb, pullFoot } from '../web';
import { motion } from './motion';
import { looped, taskOf, tugOf } from './tasks';

/** Share of each stride a foot spends on the web. */
const DUTY = 0.6;
const STRIDE = 0.62;
/** Units a second; a foot with far to go takes longer over it. */
const FASTEST = 11;
/** How far a foot may stand from its resting place before the spider shuffles to put it right. */
const ASTRAY = 0.3;
/** A foot this far from home lets go whether or not it is its turn. */
const TOO_FAR = 0.85;
/** No more feet than this take their turn at once. */
const MOST_UP = 5;
/** How far a foot holds its thread out from the web. */
const HOLD = 0.04;

interface Foot {
  leg: Leg;
  /** In the world. */
  toe: THREE.Vector3;
  /** 0..1 while stepping, otherwise null, and the seconds the step takes. */
  step: number | null;
  time: number;
  phase: number;
  lift: THREE.Vector3;
  target: THREE.Vector3;
  /** Moves it when it is doing something other than standing. */
  busy: PointFollower | null;
  /** How far the leg is looped out to the side, 0..1. */
  loop: number;
  /** How firmly it holds its thread, 0..1. */
  grip: number;
  /** Has already stepped in this turn. */
  done: boolean;
}

/** Where a foot's resting place will be `ahead` seconds from now, moved to the nearest spoke. */
function predict({ x, z }: THREE.Vector3, ahead: number, out: THREE.Vector3) {
  const heading = motion.heading + motion.turn * ahead;
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  return onSpoke(motion.x + motion.vx * ahead - x * sin + z * cos, motion.y + motion.vy * ahead + x * cos + z * sin, out);
}

export const feet: Foot[] = legs.map((leg) => {
  const toe = predict(leg.rest, 0, V3());
  // Those behind step a little later, so the stride ripples along each side.
  const phase = ((leg.pair % 2 === 0) === leg.s > 0 ? 0 : 0.5) + leg.pair * 0.045;
  return { leg, toe, step: null, time: 0.2, phase, lift: toe.clone(), target: toe.clone(), busy: null, loop: 0, grip: 1, done: false };
});
/** Place in the stride, 0..1, and how much it is walking, 0..1. */
export const gait = { stride: 0, walking: 0 };

const home = V3();
const astray = ({ leg, toe }: Foot) => {
  predict(leg.rest, 0, home);
  return Math.hypot(toe.x - home.x, toe.y - home.y);
};
function letGo(foot: Foot, ahead: number, time: number) {
  foot.step = 0;
  foot.lift.copy(foot.toe);
  predict(foot.leg.rest, ahead, foot.target);
  foot.time = Math.max(time, foot.lift.distanceTo(foot.target) / FASTEST);
}

function swing(foot: Foot, dt: number) {
  const { toe, lift, target } = foot;
  const step = Math.min(1, (foot.step ?? 0) + dt / foot.time);
  onWeb(target);
  toe.lerpVectors(lift, target, smooth(step));
  // Picked up quickly and set down gently.
  toe.z += (0.16 + 0.1 * lift.distanceTo(target)) * Math.sin(Math.PI * step ** 0.8);
  foot.step = step < 1 ? step : null;
}

/** Hands the foot over to a job other than standing. */
function work(foot: Foot, task: THREE.Vector3, dt: number) {
  foot.busy ??= new PointFollower(foot.toe);
  foot.busy.follow(task, 2.6, dt);
  foot.step = null;
}

interface Pace {
  moving: boolean;
  /** Seconds a step takes, and how far ahead it should aim. */
  time: number;
  ahead: number;
}
function findPace(dt: number): Pace {
  // The outer feet travel when it turns on the spot, too.
  const speed = Math.hypot(motion.vx, motion.vy, motion.turn * 1.1);
  const moving = speed > 0.12;
  const rate = moving ? clamp((speed * DUTY) / STRIDE, 1.1, 3.6) : 1.2;
  gait.stride = (gait.stride + rate * dt) % 1;
  gait.walking += ((moving ? 1 : 0) - gait.walking) * ease(7, dt);
  const time = clamp((1 - DUTY) / rate, 0.12, 0.3);
  // Lands ahead of its resting place, so that it passes it half way through its time on the web.
  return { moving, time, ahead: time + (moving ? (0.5 * DUTY) / rate : 0) };
}

/** Whether it is this foot's turn to step, and it has not yet done so. */
function isDue(foot: Foot) {
  const due = (gait.stride + foot.phase) % 1 >= DUTY;
  if (!due) foot.done = false;
  return due && !foot.done;
}

export function stepFeet(dt: number, t: number) {
  const { moving, time, ahead } = findPace(dt);
  let up = feet.filter(({ step }) => step !== null).length;
  feet.forEach((foot, i) => {
    const { leg, toe } = foot;
    const task = taskOf(leg, t);
    if (task) work(foot, task, dt);
    else {
      const due = isDue(foot);
      if (foot.busy) letGo(foot, ahead, time);
      else if (foot.step === null) {
        const off = astray(foot);
        if ((due && up < MOST_UP && (moving || off > ASTRAY)) || off > TOO_FAR) {
          foot.done = true;
          up++;
          letGo(foot, ahead, time);
        }
      }
      foot.busy = null;
      if (foot.step !== null) swing(foot, dt);
    }
    const holding = !task && foot.step === null;
    foot.loop += ((task && looped(leg) ? 1 : 0) - foot.loop) * ease(7, dt);
    foot.grip += ((holding ? 1 : 0) - foot.grip) * ease(holding ? 18 : 30, dt);
    pullFoot(i, toe.x, toe.y, foot.grip * HOLD + (holding ? tugOf(leg) : 0));
  });
  // Only once every pull is known.
  feet.forEach(({ toe, step, busy }) => !busy && step === null && onWeb(toe));
}
