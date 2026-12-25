/** POSE: turns motion and footing into the position of every joint. */
import { orient } from '../geometry';
import { BODY_Y, FOOT_SLOPE, HEAD_TILT, abdomen, antennae, body, fan, head, legs, locust, mandibles, palps, segments, wings, type Leg } from '../locust';
import { TAU, V3, bell, clamp, ease, lerp, makeRng, ramp } from '../utils';
import { gait } from './gait';
import { FLARE, motion } from './motion';

const { rr } = makeRng(8128);
const UP = V3(0, 1, 0);

/** A value that is pulled to its target, overshoots a little and settles. */
class Springy {
  value = 0;
  private rate = 0;
  constructor(
    private readonly stiffness: number,
    private readonly damping: number,
  ) {}
  towards(target: number, dt: number) {
    this.rate += (this.stiffness * (target - this.value) - this.damping * this.rate) * dt;
    return (this.value += this.rate * dt);
  }
}

/* ---------- body ---------- */

const pitch = new Springy(130, 19);
/** The tail trails behind changes of speed and height. */
const drag = new Springy(70, 7);

/** Nose-up tilt for what it is doing. */
function tiltWanted() {
  const { mode, climb, crouch } = motion;
  if (mode === 'push') return 0.52;
  if (mode === 'fly') return clamp(0.07 * climb, -0.12, 0.5) + 0.14;
  if (mode === 'land') return -0.1 * Math.exp(-4 * motion.clock);
  return 0.24 * crouch;
}

function moveBody(dt: number, t: number) {
  const { speed, curve, rise, crouch, peer } = motion;
  const { stepping } = gait;
  const step = gait.stride * TAU;
  const sway = Math.sin(t * 2.9);
  // Leans over whichever three feet are standing, and dips twice each stride.
  body.position.x = 0.028 * Math.sin(step + 0.6) * stepping + 0.15 * peer * sway;
  body.position.y = BODY_Y + rise - 0.21 * crouch + 0.016 * Math.cos(step * 2 + 0.5) * stepping + 0.022 * beat.push * beat.open + 0.004 * Math.sin(t * 70) * ramp(0.9, 1, crouch) * ramp(0.05, 0, rise);
  body.position.z = 0.012 * Math.sin(step * 2) * stepping - 0.07 * crouch * ramp(0.4, 0, rise);
  body.rotation.x = -pitch.towards(tiltWanted(), dt) + 0.012 * Math.sin(step * 2 + 1.1) * stepping;
  body.rotation.y = 0.035 * Math.sin(step + 0.2) * stepping + 0.035 * peer * Math.cos(t * 2.9);
  body.rotation.z = -0.03 * Math.sin(step + 0.6) * stepping - 0.05 * peer * sway + curve * speed * 0.05;
}

/* ---------- abdomen ---------- */

/** Pumps air, trails behind the body, and curls. The bones run backwards, so a positive turn raises the tail. */
function moveAbdomen(dt: number, t: number) {
  const effort = 1 + 0.8 * beat.open;
  const pump = Math.sin(t * 3.1 * effort);
  const lag = drag.towards(clamp(-0.035 * motion.climb - 0.02 * motion.speed * (motion.mode === 'push' ? 1 : 0), -0.3, 0.3), dt);
  const curl = -0.02 + 0.035 * beat.open - 0.07 * motion.crouch * (motion.mode === 'crouch' ? 1 : 0);
  abdomen.scale.set(1 + 0.008 * pump, 1 - 0.028 * pump, 1);
  segments.forEach((bone, i) => {
    const u = i / (segments.length - 1);
    bone.rotation.x = -(curl + lag * 0.35 + 0.006 * pump) * (0.3 + 0.9 * u);
    bone.rotation.y = 0.02 * Math.sin(gait.stride * TAU - 0.35 * i) * gait.stepping + 0.006 * Math.sin(t * 0.9 - 0.3 * i);
    // Slides in and out like a telescope.
    if (i > 0) bone.position.z = 0.175 * (1 + 0.035 * pump * u);
  });
}

/* ---------- wings ---------- */

/** `open` runs from folded to spread. `push` is the lift of the stroke, which the body answers. */
const beat = { open: 0, phase: 0, push: 0 };
const BEATS = 8.5;

function moveWings(dt: number, t: number) {
  const { mode, clock, climb, rise } = motion;
  const flying = mode === 'fly' && clock > 0.05;
  const flare = mode === 'fly' && climb < 0 ? ramp(FLARE * 1.3, FLARE * 0.4, rise) : 0;
  const held = flying || (mode === 'land' && clock < 0.16);
  const pace = held ? 6.5 : 2.6;
  beat.open = clamp(beat.open + (held ? pace : -pace) * dt, 0, 1);
  beat.phase += BEATS * TAU * dt * (1 - 0.35 * flare);
  const o = beat.open * beat.open * (3 - 2 * beat.open);
  const power = o * (1 - 0.7 * flare) * (mode === 'fly' ? 1 : 0.25);
  // Down fast, up slower.
  const angle = beat.phase + 0.35 * Math.sin(beat.phase);
  const stroke = Math.cos(angle);
  const speed = -Math.sin(angle);
  beat.push = speed * power * -1;
  // Lifted clear of the back before they swing out or in.
  const clear = 0.3 * bell(beat.open - 0.45, 0.28);
  const rest = lerp(0, 0.3 + 0.35 * flare, o) + clear;

  for (const { fore, hind } of wings) {
    fore.stroke.rotation.set(-0.12 * o, 0, rest + 0.62 * stroke * power);
    fore.sweep.rotation.set(0, -lerp(0, 1.42, o) - 0.1 * speed * power, (0.12 + 0.34 * speed) * power);
    const shape = fore.front.morphTargetInfluences!;
    shape[0] = ramp(0, 0.7, beat.open);
    shape[1] = -0.55 * speed * power;
    const lagged = angle - 0.75;
    hind.stroke.visible = beat.open > 0.02;
    hind.stroke.rotation.set(-0.06 * o, 0, rest * 0.85 + 0.5 * Math.cos(lagged) * power + 0.02 * Math.sin(t * 9) * o);
  }
  fan.uOpen.value = ramp(0.18, 1, beat.open);
  fan.uBend.value = -0.085 * Math.sin(angle - 1.1) * power;
}

/* ---------- head ---------- */

/** Where it is looking, and when it next looks elsewhere. */
const gaze = { yaw: 0, targetYaw: 0, pitch: 0, targetPitch: 0, next: 1 };

function moveHead(dt: number, t: number) {
  if (t > gaze.next) {
    const calm = grazing() ? 1 : 0.3;
    gaze.targetYaw = rr(-0.3, 0.3) * calm;
    gaze.targetPitch = rr(-0.06, 0.1) * calm;
    gaze.next = t + rr(0.7, 2.6);
  }
  gaze.yaw += (gaze.targetYaw - gaze.yaw) * ease(13, dt);
  gaze.pitch += (gaze.targetPitch - gaze.pitch) * ease(13, dt);
  // The head stays level while the body tips and sways beneath it.
  head.rotation.x = HEAD_TILT + gaze.pitch - clamp(0.7 * body.rotation.x, -0.32, 0.32);
  head.rotation.y = gaze.yaw - 0.8 * body.rotation.y;
  head.rotation.z = -0.8 * body.rotation.z;
}
const grazing = () => motion.mode === 'walk' || motion.mode === 'rest';

/** Each antenna points somewhere new now and then, sweeps slowly, and is blown back in flight. */
const wander = antennae.map(() => ({ yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0, next: 0 }));
function moveAntennae(dt: number, t: number) {
  const wind = beat.open;
  antennae.forEach(({ joints, rest, s }, side) => {
    const aim = wander[side];
    if (t > aim.next) {
      aim.targetYaw = rr(-0.3, 0.35) * s;
      aim.targetPitch = rr(-0.25, 0.4);
      aim.next = t + rr(0.4, 2);
    }
    const calm = 1 - 0.8 * wind;
    aim.yaw += (aim.targetYaw * calm - aim.yaw) * ease(5, dt);
    aim.pitch += (aim.targetPitch * calm - 0.2 * wind - aim.pitch) * ease(5, dt);
    joints[0].rotation.set(aim.pitch, aim.yaw, 0);
    for (let i = 2; i < joints.length; i++) {
      const u = i / joints.length;
      joints[i].rotation.x = rest[i].x * (1 - 1.7 * wind) + (Math.sin(t * 2.6 - i * 0.3 + s) * 0.012 + 0.01 * wind * Math.sin(t * 31 - i * 0.5)) * u;
      joints[i].rotation.y = rest[i].y + Math.sin(t * 1.9 - i * 0.28 + s * 1.7) * 0.014 * u;
    }
  });
}

function moveMouth(t: number) {
  const still = 1 - 0.85 * beat.open;
  // Chews in bouts.
  const chewing = grazing() ? ramp(0.1, 0.5, Math.sin(t * 0.55)) : 0;
  palps.forEach(({ joints, rest, pace, s }) =>
    joints.forEach((joint, k) => {
      joint.rotation.x = rest[k] + Math.sin(t * pace + s + k * 0.6) * (0.07 + 0.03 * k + 0.06 * chewing) * still;
    }),
  );
  mandibles.forEach(({ hinge, s }) => (hinge.rotation.z = s * 0.2 * chewing * Math.max(0, Math.sin(t * 7))));
}

/* ---------- legs ---------- */

const foot = V3();
const away = V3();
const ankle = V3();
const toAnkle = V3();
const bend = V3();
const knee = V3();
const tip = V3();
/** Straight out behind, where the hind feet are as they leave the sand. */
const TRAILING = V3(0.1, -0.8, -2.2);

/** Moves a planted foot's place towards where it is held in the air. */
function carry(leg: Leg) {
  if (leg.airborne <= 0) return;
  tip.copy(leg.tucked);
  if (leg.plan.hind) {
    const fold = ramp(0.1, 0.42, motion.clock);
    tip.lerp(knee.copy(TRAILING).setX(TRAILING.x * leg.s), motion.mode === 'fly' ? 1 - fold : 0);
  }
  tip.add(leg.hip);
  tip.y += 0.02 * beat.push;
  foot.lerp(tip, leg.airborne);
}

/** Two-bone inverse kinematics from the hip to the foot. */
function solveLeg(leg: Leg) {
  const { femur: a, tibia: b, tarsus, knee: points, hind } = leg.plan;
  body.worldToLocal(locust.localToWorld(foot.copy(leg.toe)));
  carry(leg);
  away.set(foot.x - leg.hip.x, 0, foot.z - leg.hip.z);
  // A folded foot has no direction of its own, so it follows the body.
  away.z += leg.airborne * (hind ? -0.9 : 0.4) * (leg.airborne > 0.5 ? 1 : 0.5);
  away.normalize();
  // The heel lifts first when stepping, and rolls right up when jumping.
  const spring = hind && motion.mode === 'push' ? 0.95 * ramp(0.35, 1, leg.stretch) : 0;
  const slope = lerp(FOOT_SLOPE + spring + 1.6 * leg.toe.y, hind ? 0.1 : 0.7, leg.airborne);
  ankle.copy(foot).addScaledVector(away, -tarsus * Math.cos(slope));
  ankle.y += tarsus * Math.sin(slope);

  toAnkle.subVectors(ankle, leg.hip);
  const distance = toAnkle.length();
  toAnkle.divideScalar(distance);
  leg.stretch = distance / (a + b);
  const reach = clamp(distance, Math.abs(a - b) + 0.03, (a + b) * 0.996);
  bend.set(leg.s * points.x, points.y, points.z);
  bend.addScaledVector(toAnkle, -bend.dot(toAnkle)).normalize();
  const angle = Math.acos(clamp((a * a + reach * reach - b * b) / (2 * a * reach), -1, 1));
  knee
    .copy(leg.hip)
    .addScaledVector(toAnkle, a * Math.cos(angle))
    .addScaledVector(bend, a * Math.sin(angle));
  tip.copy(foot).sub(ankle);
  ankle.copy(leg.hip).addScaledVector(toAnkle, reach);
  tip.add(ankle);
  orient(leg.femur, leg.hip, knee, bend);
  orient(leg.tibia, knee, ankle, bend);
  orient(leg.tarsus, ankle, tip, UP);
}

export function pose(dt: number, t: number) {
  moveWings(dt, t);
  moveBody(dt, t);
  moveAbdomen(dt, t);
  moveHead(dt, t);
  moveAntennae(dt, t);
  moveMouth(t);
  body.updateMatrixWorld(true);
  legs.forEach(solveLeg);
}
