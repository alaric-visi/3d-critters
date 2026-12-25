/**
 * GAIT
 * Where each foot is, in the locust's own frame on the sand. Three feet always stand while the other three step; a
 * standing foot stays put on the sand, which slides back beneath the body.
 */
import type * as THREE from 'three';
import { kickSand, leavePrint } from '../ground';
import { legs, type Leg } from '../locust';
import { TAU, clamp, ease, lerp, smooth } from '../utils';
import { FLARE, motion, type Footing } from './motion';

const hindLegs = legs.filter(({ plan }) => plan.hind);
/** Share of each step a foot spends on the sand. */
const DUTY = 0.64;
/** Place in the stride, 0..1. */
export const gait = { stride: 0, stepping: 0 };
/** How far a foot may stand from its resting place before the locust shuffles to put it right. */
const ASTRAY = 0.16;
/** How far forward the hind feet come before a jump. */
const COCKED = 0.42;

const cocked = () => motion.mode === 'aim' || motion.mode === 'crouch';
const restingZ = (leg: Leg) => leg.home.z + (leg.plan.hind && cocked() ? COCKED : 0);
const settled = (leg: Leg) => !leg.swinging && Math.hypot(leg.toe.x - leg.home.x, leg.toe.z - restingZ(leg)) < ASTRAY;

/** Turns a point about the locust's middle. */
function turn(p: THREE.Vector3, angle: number) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  p.set(p.x * cos + p.z * sin, p.y, p.z * cos - p.x * sin);
}

/** Strides a second. Standing still, it steps on the spot only until every foot is where it should be. */
function strideRate() {
  const { speed, mode } = motion;
  if (mode === 'crouch') return 0;
  if (speed > 0.12) return (speed * DUTY) / clamp(0.34 + 0.2 * speed, 0.36, 0.62);
  return legs.every(settled) ? 0 : 1.7;
}

/** Carries the foot forward to where its next stand should begin. */
function swing(leg: Leg, progress: number, standTime: number) {
  if (!leg.swinging) {
    leg.swinging = true;
    leg.lift.copy(leg.toe);
  }
  const { speed, curve } = motion;
  leg.target.set(leg.home.x, 0, restingZ(leg));
  turn(leg.target, speed * curve * standTime * 0.5);
  leg.target.z += Math.min(0.32, speed * standTime * 0.5);
  leg.toe.lerpVectors(leg.lift, leg.target, smooth(progress));
  // Picked up quickly and set down gently.
  const height = (leg.plan.hind ? 0.17 : 0.14) * lerp(0.6, 1, Math.min(1, speed * 2));
  leg.toe.y = height * Math.sin(Math.PI * progress ** 0.75);
}

/** Puts a foot down where it is. */
function plant(leg: Leg) {
  leg.swinging = false;
  leg.toe.y = 0;
  leavePrint(leg.toe, leg.plan.hind ? 1.25 : 0.8);
}

function stand(leg: Leg, dt: number) {
  if (leg.swinging) {
    leg.toe.copy(leg.target);
    plant(leg);
  }
  slideBack(leg, dt);
}
function slideBack({ toe }: Leg, dt: number) {
  turn(toe, -motion.speed * motion.curve * dt);
  toe.z -= motion.speed * dt;
}

/** Seconds into the push at which the front and middle feet let go. */
const LET_GO = 0.07;
/** In the push the hind feet hold on to the last; in the air every leg folds, then reaches out to land. */
function leap(leg: Leg, dt: number) {
  const { mode, clock, climb, rise } = motion;
  const { hind } = leg.plan;
  const holding = mode === 'push' && (hind || clock < LET_GO);
  if (holding) return slideBack(leg, dt);
  const reaching = mode === 'fly' && climb < 0 && rise < FLARE * (hind ? 0.75 : 1);
  leg.airborne += ((reaching ? 0 : 1) - leg.airborne) * ease(reaching ? 9 : 13, dt);
  leg.swinging = false;
  if (reaching || leg.airborne > 0.9) {
    // Lands with the feet a little ahead, so the body can run on over them.
    leg.toe.copy(leg.home);
    leg.toe.z += 0.3;
  } else slideBack(leg, dt);
}

let wasMode = motion.mode;
/** Spreads the puffs of a landing round the compass. */
let puffAngle = 0;
function onChange() {
  const { mode } = motion;
  if (mode === wasMode) return;
  if (mode === 'fly') hindLegs.forEach(({ toe }) => kickSand(toe, Math.PI, 1));
  if (mode === 'land')
    legs.forEach((leg) => {
      leg.airborne = 0;
      plant(leg);
      kickSand(leg.toe, (puffAngle += 1.9) % TAU, 0.32);
    });
  wasMode = mode;
}

/** Moves every foot, and reports how they stand. */
export function stepFeet(dt: number): Footing {
  onChange();
  if (motion.mode === 'push' || motion.mode === 'fly') {
    legs.forEach((leg) => leap(leg, dt));
    gait.stepping *= 1 - ease(12, dt);
    return { settled: false, stretch: Math.min(...hindLegs.map(({ stretch }) => stretch)) };
  }
  // While the body is still running on after landing, all six feet hold.
  const rate = motion.mode === 'land' && motion.clock < 0.5 ? 0 : strideRate();
  gait.stride = (gait.stride + rate * dt) % 1;
  gait.stepping += (Math.min(1, rate) - gait.stepping) * ease(6, dt);
  const standTime = DUTY / Math.max(rate, 0.001);
  for (const leg of legs) {
    const phase = (gait.stride + leg.phase) % 1;
    if (phase >= DUTY && rate > 0) swing(leg, (phase - DUTY) / (1 - DUTY), standTime);
    else stand(leg, dt);
  }
  return { settled: legs.every(settled), stretch: 0 };
}
