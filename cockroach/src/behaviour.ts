/** BEHAVIOUR: walk, run and pause at random, solve the legs, and flash the wings now and then. */
import { BODY_Y, abdomen, antennae, body, cerci, legs, mandibles, palps, roach, tergites, wings } from './cockroach';
import { moveFloor } from './floor';
import { orient } from './geometry';
import { TAU, V3, clamp, ease, lerp, makeRng, smooth } from './utils';

/** This seed decides how long each walk, run and pause lasts. */
const { rnd, rr } = makeRng(746748611);
const UP = V3(0, 1, 0);

/* ---------- choosing what to do ---------- */

/** Speed is in body units a second, `curve` in radians turned per unit walked. Both ease towards their targets. */
export let speed = 0;
let targetSpeed = 0.8;
let curve = 0;
let targetCurve = 0;
/** Seconds until the next change of mind. */
let patience = 2.5;
/** Seconds left of showing the wings. */
let display = 0;
const DISPLAY_TIME = 3.4;

function changeMind() {
  const r = rnd();
  if (r < 0.38) {
    targetSpeed = rr(0.6, 1.1);
    patience = rr(2.5, 5);
  } else if (r < 0.62) {
    targetSpeed = rr(2.2, 3.1);
    patience = rr(1.2, 2.4);
  } else {
    const showOff = r >= 0.88;
    targetSpeed = 0;
    patience = showOff ? 4 : rr(1.5, 3.5);
    if (showOff) display = DISPLAY_TIME;
  }
  targetCurve = rr(-0.35, 0.35);
}

function steer(dt: number) {
  patience -= dt;
  if (patience <= 0) changeMind();
  speed += (targetSpeed - speed) * ease(targetSpeed > speed ? 5 : 3, dt);
  curve += (targetCurve - curve) * ease(1.2, dt);
}

/* ---------- walking ---------- */

/** Share of each step a foot spends on the ground. */
const DUTY = 0.62;
/** Place in the stride, 0..1. Alternate tripods run half a stride apart. */
let stride = 0;
let heading = 0;
const place = { x: 0, z: 0 };

function walk(dt: number) {
  const turnRate = speed * curve;
  let rate = (speed * DUTY) / clamp(0.45 + 0.12 * speed, 0.45, 0.85);
  // Finish any step in progress before standing still.
  if (speed < 0.08 && legs.some((leg) => leg.swinging)) rate = Math.max(rate, 1.8);
  stride = (stride + rate * dt) % 1;
  const stanceTime = DUTY / Math.max(rate, 0.001);

  for (const leg of legs) {
    const phase = (stride + leg.phase) % 1;
    if (phase >= DUTY && rate > 0) swing(leg, (phase - DUTY) / (1 - DUTY), stanceTime, turnRate);
    else stand(leg, dt, turnRate);
  }

  heading += turnRate * dt;
  place.x += Math.sin(heading) * speed * dt;
  place.z += Math.cos(heading) * speed * dt;
}

type Leg = (typeof legs)[number];

/** Carries the foot forward to where the next stance should begin. */
function swing(leg: Leg, progress: number, stanceTime: number, turnRate: number) {
  if (!leg.swinging) {
    leg.swinging = true;
    leg.lift.copy(leg.toe);
  }
  const reach = Math.min(0.6, speed * stanceTime * 0.5);
  const angle = turnRate * stanceTime * 0.5;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const { home } = leg;
  leg.target.set(home.x * cos + home.z * sin, 0, -home.x * sin + home.z * cos + reach);
  leg.toe.lerpVectors(leg.lift, leg.target, smooth(progress));
  leg.toe.y = Math.sin(Math.PI * progress) * (0.13 + 0.04 * Math.min(speed, 2));
}

/** A planted foot stays put on the floor, which slides back beneath the body. */
function stand(leg: Leg, dt: number, turnRate: number) {
  if (leg.swinging) {
    leg.swinging = false;
    leg.toe.copy(leg.target).setY(0);
  }
  const { x, z } = leg.toe;
  const [cos, sin] = [Math.cos(-turnRate * dt), Math.sin(-turnRate * dt)];
  leg.toe.x = x * cos + z * sin;
  leg.toe.z = -x * sin + z * cos - speed * dt;
}

/* ---------- legs ---------- */

const toe = V3();
const outward = V3();
const ankle = V3();
const toAnkle = V3();
const bend = V3();
const knee = V3();
const tip = V3();

/** Two-bone inverse kinematics from each hip to its foot. */
function solveLegs() {
  body.updateMatrixWorld(true);
  for (const leg of legs) {
    const { femur: a, tibia: b, tarsus } = leg.plan;
    body.worldToLocal(roach.localToWorld(toe.copy(leg.toe)));
    outward.set(toe.x - leg.hip.x, 0, toe.z - leg.hip.z).normalize();
    // The foot tips down as it lifts.
    const slope = 0.45 + (leg.swinging ? 0.25 * Math.sin(Math.PI * clamp(leg.toe.y / 0.17, 0, 1)) : 0);
    ankle.copy(toe).addScaledVector(outward, -tarsus * Math.cos(slope));
    ankle.y += tarsus * Math.sin(slope);

    toAnkle.subVectors(ankle, leg.hip);
    const distance = toAnkle.length();
    toAnkle.divideScalar(distance);
    const reach = clamp(distance, Math.abs(a - b) + 0.03, (a + b) * 0.995);
    // Knees point up and a little outwards.
    bend.set(outward.x * 0.4, 1, outward.z * 0.4 + 0.15);
    bend.addScaledVector(toAnkle, -bend.dot(toAnkle)).normalize();
    const angle = Math.acos(clamp((a * a + reach * reach - b * b) / (2 * a * reach), -1, 1));
    knee
      .copy(leg.hip)
      .addScaledVector(toAnkle, a * Math.cos(angle))
      .addScaledVector(bend, a * Math.sin(angle));
    tip.copy(toe).sub(ankle);
    ankle.copy(leg.hip).addScaledVector(toAnkle, reach);
    tip.add(ankle);
    orient(leg.fem, leg.hip, knee, bend);
    orient(leg.tib, knee, ankle, bend);
    orient(leg.tar, ankle, tip, UP);
  }
}

/* ---------- body ---------- */

/** How far the wings are raised, 0..1. */
let raised = 0;

function moveWings(dt: number, t: number) {
  display = Math.max(0, display - dt);
  const open = display > 0.6;
  const flutter = display > 0.9 && display < 2.4 ? 0.12 : 0;
  raised += ((open ? 1 : 0) - raised) * ease(open ? 4 : 3, dt);
  const spread = lerp(0.12, 1, smooth(raised * 1.3 - 0.2));
  for (const { tp, hp, s } of wings) {
    const beat = flutter * Math.sin(t * 70 + s) * raised;
    tp.rotation.set(raised * 0.32 + beat * 0.2, -s * raised * 0.55, s * (raised * 0.55 + beat * 0.3));
    hp.visible = raised > 0.03;
    hp.rotation.set(raised * 0.22, -s * raised * 1.05, s * (raised * 0.25 + beat));
    hp.scale.x = spread;
  }
}

function moveBody(t: number, busy: number) {
  const step = stride * TAU;
  body.position.y = BODY_Y - 0.02 * clamp(speed - 1, 0, 1) + 0.012 * Math.cos(step * 2) * busy;
  body.rotation.x = -0.01 * Math.sin(step * 2) * busy + 0.015 * Math.sin(t * 0.8) * (1 - busy);
  body.rotation.y = 0.03 * Math.sin(step) * busy;
  body.rotation.z = 0.025 * Math.sin(step) * busy + curve * speed * 0.02;
}

function breathe(t: number, busy: number) {
  const breath = Math.sin(t * 2.1);
  tergites.forEach(({ scale }, i) => {
    scale.y = 1 + 0.035 * breath * (i / 8);
    scale.x = 1 + 0.012 * breath;
  });
  abdomen.rotation.x = -0.03 * breath * (1 - busy) - 0.04 * raised;
  cerci.forEach(({ g, s }) => {
    g.rotation.y = s * 0.06 * Math.sin(t * 1.7 + s);
    g.rotation.x = 0.05 * Math.sin(t * 2.3 + s * 2);
  });
}

/** Where each antenna is pointing, and when it next picks somewhere new. */
const wander = antennae.map(() => ({ yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0, next: 0 }));

/** Wandering, plus a wave travelling to the tip, swept back when running and turning. */
function moveAntennae(dt: number, t: number) {
  const run = clamp(speed / 3, 0, 1);
  antennae.forEach(({ joints, rest, s }, side) => {
    const aim = wander[side];
    if (t > aim.next) {
      aim.targetYaw = rr(-0.35, 0.45) * s;
      aim.targetPitch = rr(-0.25, 0.3);
      aim.next = t + rr(0.6, 2.4);
    }
    aim.yaw += (aim.targetYaw * (1 - run * 0.7) - aim.yaw) * ease(2.5, dt);
    aim.pitch += (aim.targetPitch * (1 - run) - run * 0.15 - aim.pitch) * ease(2.5, dt);
    joints[0].rotation.x = aim.pitch;
    joints[0].rotation.y = aim.yaw;
    for (let i = 2; i < joints.length; i++) {
      const u = i / joints.length;
      const { rotation } = joints[i];
      rotation.x = rest[i].x + Math.sin(t * 2.6 - i * 0.32 + s) * 0.018 * u + run * 0.006;
      rotation.y = rest[i].y + Math.sin(t * 1.9 - i * 0.28 + s * 1.7) * 0.022 * u - curve * speed * 0.004 * u - s * run * 0.004;
    }
  });
}

function moveMouth(t: number, busy: number) {
  palps.forEach(({ joints, rest, pace, s }) =>
    joints.forEach((joint, k) => {
      joint.rotation.x = rest[k] + Math.sin(t * pace + s + k * 0.6) * (0.12 + 0.04 * k) * (1 - busy * 0.6);
    }),
  );
  mandibles.forEach(({ mg, s }) => {
    mg.rotation.y = s * (0.15 + 0.15 * Math.max(0, Math.sin(t * 6))) * (1 - busy);
  });
}

/** One step of the simulation. */
export function update(dt: number, t: number) {
  steer(dt);
  walk(dt);
  moveWings(dt, t);
  moveFloor(place.x, place.z, heading);
  const busy = Math.min(1, speed);
  moveBody(t, busy);
  breathe(t, busy);
  moveAntennae(dt, t);
  moveMouth(t, busy);
  solveLegs();
}
