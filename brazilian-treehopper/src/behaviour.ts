/** BEHAVIOUR: creep along the stem, pause, buzz the wings, probe the stem with the beak. */
import { orient } from './geometry';
import { SPAN, stem, stemY } from './stem';
import {
  BODY_Y,
  abdomenRings,
  antennae,
  body,
  cluster,
  globes,
  head,
  helmet,
  hub,
  legs,
  rostrum,
  spineArm,
  wings,
} from './treehopper';
import type { Leg } from './treehopper/legs';
import { TAU, UP, V3, clamp, ease, lerp, makeRng, reduceMotion, smooth } from './utils';

const { rnd, rr } = makeRng(1016759176);

/* ---------- what it is doing ---------- */

type Mode = 'walk' | 'pause' | 'buzz' | 'feed';
/** `upTo` is a cumulative chance; times are in seconds. */
const MODES: { mode: Mode; upTo: number; lasts: [number, number] }[] = [
  { mode: 'walk', upTo: 0.45, lasts: [3, 6] },
  { mode: 'pause', upTo: 0.65, lasts: [1.5, 3] },
  { mode: 'buzz', upTo: 0.85, lasts: [0.8, 1.8] },
  { mode: 'feed', upTo: 1, lasts: [3, 5] },
];

const state = {
  mode: 'walk' as Mode,
  timeLeft: 3,
  speed: 0,
  targetSpeed: 0.3,
  distance: 0,
  /** Position in the walking cycle, 0..1. */
  gait: 0,
  /** 0..1 blends into buzzing and feeding. */
  buzz: 0,
  feed: 0,
};

function chooseMode() {
  const roll = rnd();
  const next = MODES.find((m) => roll < m.upTo) ?? MODES[0];
  state.mode = next.mode;
  state.targetSpeed = next.mode === 'walk' ? rr(0.2, 0.42) : 0;
  state.timeLeft = rr(...next.lasts);
}

function advanceMode(dt: number) {
  state.timeLeft -= dt;
  if (state.timeLeft <= 0 && !reduceMotion) chooseMode();
  state.speed += (state.targetSpeed - state.speed) * ease(3, dt);
  state.buzz += (Number(state.mode === 'buzz') - state.buzz) * ease(9, dt);
  state.feed += (Number(state.mode === 'feed' && state.timeLeft > 0.6) - state.feed) * ease(2.5, dt);
  state.distance += state.speed * dt;
}

/* ---------- walking ---------- */

const STRIDE = 0.2;
/** Share of the cycle each foot spends on the ground. */
const GROUNDED = 0.62;
const STEP_HEIGHT = 0.09;

function stepFeet(dt: number) {
  const { speed } = state;
  let rate = (speed * GROUNDED) / STRIDE;
  // Finish any step in progress before standing still.
  if (speed < 0.03 && legs.some((leg) => leg.swinging)) rate = Math.max(rate, 1.4);
  state.gait = (state.gait + rate * dt) % 1;
  const reach = Math.min(0.16, (speed * GROUNDED) / Math.max(rate, 0.001) / 2);
  for (const leg of legs) {
    const cycle = (state.gait + leg.phase) % 1;
    if (cycle >= GROUNDED && rate > 0) swing(leg, (cycle - GROUNDED) / (1 - GROUNDED), reach);
    else stand(leg, speed * dt);
  }
}

function stand(leg: Leg, travel: number) {
  if (leg.swinging) {
    leg.swinging = false;
    leg.toe.copy(leg.target);
  }
  leg.toe.z -= travel;
  leg.toe.y = stemY(leg.toe.x);
}

function swing(leg: Leg, progress: number, reach: number) {
  if (!leg.swinging) {
    leg.swinging = true;
    leg.lift.copy(leg.toe);
  }
  leg.target.set(leg.home.x, stemY(leg.home.x), leg.home.z + reach);
  leg.toe.lerpVectors(leg.lift, leg.target, smooth(progress));
  leg.toe.y += Math.sin(Math.PI * progress) * STEP_HEIGHT;
}

const toe = V3();
const heading = V3();
const ankle = V3();
const reachDir = V3();
const kneeDir = V3();
const knee = V3();
const shinEnd = V3();
const footEnd = V3();
/** Clearance that keeps the foot on the curve of the stem rather than inside it. */
const ANKLE_CLEARANCE = 0.045;

/** Two-bone reach: places the knee so thigh and shin meet the ankle. */
function poseLeg({ plan, socket, knee: bend, toe: worldToe, femur, tibia, tarsus }: Leg) {
  const { thigh, shin, foot } = plan;
  heading.copy(worldToe).sub(ankle.copy(socket).applyMatrix4(body.matrixWorld)).setY(0).normalize();
  ankle.copy(worldToe).addScaledVector(heading, -foot * 0.85);
  ankle.y = Math.max(worldToe.y + foot * 0.5, stemY(ankle.x) + ANKLE_CLEARANCE);
  body.worldToLocal(ankle);
  body.worldToLocal(toe.copy(worldToe));

  reachDir.subVectors(ankle, socket);
  const span = clamp(reachDir.length(), Math.abs(thigh - shin) + 0.02, (thigh + shin) * 0.995);
  reachDir.normalize();
  kneeDir.copy(bend).addScaledVector(reachDir, -bend.dot(reachDir)).normalize();
  const angle = Math.acos(clamp((thigh * thigh + span * span - shin * shin) / (2 * thigh * span), -1, 1));
  knee
    .copy(socket)
    .addScaledVector(reachDir, thigh * Math.cos(angle))
    .addScaledVector(kneeDir, thigh * Math.sin(angle));
  shinEnd.copy(socket).addScaledVector(reachDir, span);
  orient(femur, socket, knee, kneeDir);
  orient(tibia, knee, shinEnd, kneeDir);
  orient(tarsus, shinEnd, footEnd.copy(toe).sub(ankle).add(shinEnd), UP);
}

/* ---------- body, helmet and head ---------- */

const previous = { y: BODY_Y, velocity: 0 };

/** Returns what the helmet reacts to. */
function moveBody(dt: number, t: number) {
  const { gait, buzz, feed, speed } = state;
  const walking = Math.min(1, speed * 3);
  const shake = buzz * Math.sin(t * TAU * 7) * 0.012;
  const y = BODY_Y + 0.012 * Math.cos(gait * TAU * 2) * walking + 0.05 * buzz + 0.01 * Math.sin(t * 1.1) - 0.05 * feed;
  body.position.set(shake, y, 0);
  body.rotation.z =
    0.02 * Math.sin(gait * TAU) * walking + 0.025 * Math.sin(t * 0.8) * (1 - walking) + buzz * 0.012 * Math.sin(t * TAU * 4.7);
  body.rotation.x = 0.015 * Math.sin(t * 0.6) + 0.08 * feed;
  const seconds = Math.max(dt, 1e-4);
  const velocity = (y - previous.y) / seconds;
  const lift = (velocity - previous.velocity) / seconds;
  previous.y = y;
  previous.velocity = velocity;
  abdomenRings.forEach((ring, i) => {
    ring.scale.y = 1 + 0.03 * Math.sin(t * 1.7 - i * 0.3) * (i / 6);
  });
  return { shake, lift, walking };
}

const STIFFNESS = 38;
const DAMPING = 3.2;
const pitch = { angle: 0, velocity: 0 };
const roll = { angle: 0, velocity: 0 };
function spring(s: typeof pitch, push: number, dt: number) {
  s.velocity += (-STIFFNESS * s.angle - DAMPING * s.velocity + push) * dt;
  s.angle += s.velocity * dt;
}

/** The helmet lags behind the body on a damped spring, with a slow sway of its own. */
function swayHelmet(dt: number, t: number, { shake, lift, walking }: ReturnType<typeof moveBody>) {
  const stepping = state.gait > 0 ? Math.sin(state.gait * TAU * 2) * 0.4 * walking : 0;
  spring(pitch, -clamp(lift, -40, 40) * 0.006 + stepping, dt);
  spring(roll, -body.rotation.z * 4 + shake * 30, dt);
  helmet.rotation.x = pitch.angle + 0.03 * Math.sin(t * 0.95);
  helmet.rotation.z = roll.angle + 0.03 * Math.sin(t * 1.15);
  hub.rotation.x = 0.04 * Math.sin(t * 0.95) + pitch.angle * 0.6;
  cluster.rotation.y = 0.06 * Math.sin(t * 1.05);
  cluster.rotation.x = 0.06 * Math.sin(t * 1.5) + pitch.angle * 0.8;
  spineArm.rotation.x = 0.04 * Math.sin(t * 0.85) - pitch.angle * 0.5;
  spineArm.rotation.z = 0.03 * Math.sin(t * 1.3) + roll.angle * 0.8;
  globes.forEach(({ group, base, phase, spin }) => {
    group.rotation.y += spin * dt;
    group.position.copy(base);
    group.position.y += 0.02 * Math.sin(t * 2.1 + phase) + pitch.angle * 0.05;
  });
}

function moveHead(t: number) {
  const { feed } = state;
  head.rotation.x = 0.35 + 0.02 * Math.sin(t * 1.3) + 0.12 * feed;
  head.rotation.y = 0.04 * Math.sin(t * 0.7);
  antennae.forEach(({ bristle, side }, i) => {
    bristle.rotation.y = side * 0.6 + 0.25 * Math.sin(t * 4 + i * 2);
    bristle.rotation.x = -0.2 + 0.15 * Math.cos(t * 3 + i);
  });
  rostrum.rotation.x = -0.7 * feed + 0.04 * Math.sin(t * 6) * feed;
}

/* ---------- wings ---------- */

const BEAT = TAU * 14;
const GHOST_ALPHA = 0.35;

/** Folded like a roof at rest; open and beating while it buzzes. */
function beatWings(t: number) {
  const open = smooth(state.buzz);
  const spread = open > 0.02;
  wings.forEach(({ side, lag, ghost, fore, hind }) => {
    const beat = t * BEAT - lag;
    fore.roll.rotation.z = side * (lerp(-0.62, -0.18, open) + 0.62 * open * Math.sin(beat) + (1 - open) * 0.02 * Math.sin(t * 1.6));
    fore.hinge.rotation.y = -side * 0.12 * open;
    hind.roll.rotation.z = side * (lerp(-0.7, -0.1, open) + 0.7 * open * Math.sin(beat - 0.5));
    hind.hinge.visible = spread;
    fore.hinge.visible = spread || !ghost;
    if (ghost) [fore, hind].forEach(({ material }) => (material.userData.uniforms.uAlpha.value = GHOST_ALPHA * open));
  });
}

export function update(dt: number, t: number) {
  advanceMode(dt);
  stepFeet(dt);
  stem.position.z = -(state.distance % SPAN);
  swayHelmet(dt, t, moveBody(dt, t));
  moveHead(t);
  beatWings(t);
  body.updateMatrixWorld(true);
  legs.forEach(poseLeg);
}
