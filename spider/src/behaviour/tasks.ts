/** What legs do when they are not walking: feeling and holding prey, handling silk, and grooming. */
import * as THREE from 'three';
import { SPIGOT, abdomen, body, type Leg } from '../spider';
import { TAU, V3, bell, lerp, ramp } from '../utils';
import { ripple } from '../web';
import { motion, pastime, type Mode } from './motion';
import { prey } from './prey';

const [target, spigot, side] = [V3(), V3(), V3()];
type Task = (leg: Leg, t: number) => THREE.Vector3 | null;
/** Jobs done close to the body, with the leg looped out to the side. */
export const looped = ({ pair }: Leg) => (motion.mode === 'wrap' && pair === 3) || (motion.mode === 'wait' && pair === 0);

export const spigotAt = (out: THREE.Vector3) => abdomen.localToWorld(out.copy(SPIGOT));
/** Across the line from the spider to its prey, to the side the leg is on. */
const beside = (s: number) => side.set(-Math.sin(motion.heading) * s, Math.cos(motion.heading) * s, 0);

/** 0 when a hind leg takes silk at the spinnerets, 1 when it lays it on the prey. The legs take turns. */
export const drawn = (s: number, t: number) => 0.5 - 0.5 * Math.cos(t * WINDING + (s > 0 ? 0 : Math.PI));
const WINDING = 9;

const wind: Task = ({ pair, s }, t) => {
  if (pair !== 3) return null;
  const reach = drawn(s, t);
  spigotAt(spigot).addScaledVector(beside(s), 0.07);
  target.copy(prey.at).addScaledVector(beside(s), 0.14 + 0.16 * Math.sin(t * 2.3));
  target.z += 0.2;
  target.lerpVectors(spigot, target, reach);
  // Swings out wide on the way back for more.
  const away = Math.max(0, -Math.sin(t * WINDING + (s > 0 ? 0 : Math.PI)));
  target.addScaledVector(beside(s), 0.14 * away);
  target.z += 0.12 * away + 0.08 * bell(reach - 0.5, 0.3);
  return target;
};
/** Pats it quickly with the front feet to learn what it has caught. */
const pat: Task = ({ pair, s }, t) => {
  if (pair !== 0) return null;
  target.copy(prey.at).addScaledVector(beside(s), 0.2 + 0.06 * Math.sin(t * 7 + s));
  target.z += 0.12 + 0.14 * Math.abs(Math.sin(t * 13 + s));
  return target;
};
/** The front four hold the parcel against the jaws. */
const hold: Task = ({ pair, s }, t) => {
  if (pair > 1) return null;
  target.copy(prey.at).addScaledVector(beside(s), pair ? 0.36 : 0.2);
  target.x += Math.cos(motion.heading) * (pair ? -0.02 : 0.16);
  target.y += Math.sin(motion.heading) * (pair ? -0.02 : 0.16);
  target.z += 0.06 + 0.02 * Math.sin(t * 3 + pair + s);
  return target;
};
/** Draws a front foot through the jaws, over and over. */
const groom: Task = ({ pair, s }, t) => {
  if (pastime.act !== 'groom' || pair !== 0 || s !== pastime.side || pastime.clock > 3) return null;
  return body.localToWorld(target.set(s * 0.05, -0.17 + 0.02 * Math.sin(t * 9), 0.78 + 0.16 * Math.sin(t * 3.6)));
};

const TASKS: Partial<Record<Mode, Task>> = { wait: groom, feel: pat, wrap: wind, bite: hold };
/** Where this leg's foot should be instead of standing, or null. */
export const taskOf: Task = (leg, t) => TASKS[motion.mode]?.(leg, t) ?? null;

/* ---------- pulling threads ---------- */

const PLUCK = { drawn: 0.42, loose: 0.48 };
let sounded = true;
/** How far a standing foot pulls its thread out from the web, beyond just holding on. */
export function tugOf({ pair, s }: Leg) {
  if (motion.mode === 'alert') return pair === 0 ? 0.05 * ramp(0, 0.2, motion.clock) : 0;
  if (motion.mode !== 'wait' || pastime.act !== 'pluck' || pair !== 0 || s !== pastime.side) return 0;
  return 0.17 * ramp(0, PLUCK.drawn, pastime.clock) * ramp(PLUCK.loose, PLUCK.drawn, pastime.clock);
}
/** The thread sings when it is let go, and the whole web shakes when the spider bounces on it. */
export function shakeWeb(footAt: (pair: number, s: number) => THREE.Vector3) {
  const loose = motion.mode === 'wait' && pastime.act === 'pluck' && pastime.clock > PLUCK.loose;
  if (loose && !sounded) {
    const { x, y } = footAt(0, pastime.side);
    ripple(x, y, 0.07);
  }
  sounded = loose;
}
/** Rocks the body in and out, 0 when still. */
export const bounce = () => (motion.mode === 'wait' && pastime.act === 'bounce' ? Math.sin(pastime.clock * TAU * 2.5) * lerp(1, 0, ramp(0.9, 1.6, pastime.clock)) * ramp(0, 0.2, pastime.clock) : 0);
