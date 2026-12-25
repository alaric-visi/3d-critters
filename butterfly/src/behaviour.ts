/** BEHAVIOUR: wander around the flower, land, sip, bask, and take off again. */
import * as THREE from 'three';
import { POSE, abdJoints, antennae, body, flex, fly, head, legs, setProboscis, wingPivots } from './butterfly';
import { flower } from './flower';
import { TAU, V3, clamp, ease, lerp, makeRng, smooth } from './utils';

/** This seed decides how long each flight and each visit lasts. */
const { rr } = makeRng(228363641);

/* ---------- places ---------- */

flower.updateMatrixWorld();
const flowerTop = () => flower.localToWorld(V3(0, 0.05, 0));

/** Point between the flower and the butterfly, for the camera. */
export const focusPoint = () => flowerTop().add(V3(0, 0.7, 0)).lerp(fly.position, 0.5);

/** The wandering flight path at time `t`. */
function wander(t: number) {
  const a = t * 0.42;
  const reach = 3.1 + 0.8 * Math.sin(t * 0.33);
  return V3(
    Math.cos(a) * reach + 0.3 * Math.sin(t * 2.3),
    1.3 + 0.9 * Math.sin(t * 0.7) + 0.35 * Math.sin(t * 1.9),
    Math.sin(a) * reach + 0.3 * Math.cos(t * 1.7),
  ).add(flowerTop());
}

const facing = (pitch: number, yaw: number, roll = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));

/** Standing on the cone, set back so the head is over open florets. */
const perchPlace = () => flowerTop().add(V3(-0.28 * Math.sin(state.yaw), 0.37, -0.28 * Math.cos(state.yaw)));
const perchFacing = () => facing(-0.06, state.yaw);

/* ---------- state machine ---------- */

type Mode = 'fly' | 'approach' | 'perch' | 'takeoff';

const state = {
  mode: 'fly' as Mode,
  /** Seconds in this mode, and how long it lasts. */
  t: 0,
  duration: rr(7, 11),
  /** Heading while perched. */
  yaw: 0,
};
/** Distance flown along the wandering path, in seconds. */
let pathTime = 0;
/** The curve flown between the wandering path and the flower. */
const flight = { from: V3(), leave: V3(), arrive: V3(), to: V3() };

function enter(mode: Mode, duration: number) {
  state.mode = mode;
  state.t = 0;
  state.duration = duration;
}
function alongFlight(s: number) {
  const u = 1 - s;
  fly.position
    .set(0, 0, 0)
    .addScaledVector(flight.from, u * u * u)
    .addScaledVector(flight.leave, 3 * u * u * s)
    .addScaledVector(flight.arrive, 3 * u * s * s)
    .addScaledVector(flight.to, s * s * s);
}

/** A wing beat: how far it swings, about what angle, and how often a second. */
interface Stroke {
  swing: number;
  middle: number;
  rate: number;
}
const FLAP: Stroke = { swing: 1.05, middle: 0.35, rate: 3.6 };
const GLIDE: Stroke = { swing: 0.04, middle: 0.2, rate: 3.6 };
const BASK: Stroke = { swing: 0.18, middle: 0.25, rate: 0.55 };
const REST: Stroke = { swing: 0.03, middle: 1.42, rate: 0.8 };
const CLIMB: Stroke = { swing: 1.25, middle: 0.4, rate: 4.6 };

/** A pause that comes and goes at random: on while `left` is above zero, then off for a while. */
function makePause(on: [number, number], off: [number, number]) {
  let left = 0;
  return {
    reset: (to: number) => (left = to),
    active(dt: number) {
      left -= dt;
      if (left < -rr(...off)) left = rr(...on);
      return left > 0;
    },
  };
}
const gliding = makePause([0.4, 0.9], [1.5, 4]);
const basking = makePause([2.5, 4], [2.5, 5]);

const velocity = V3();

interface Phase {
  /** Places the butterfly, and moves on when its time is up. */
  move(dt: number, done: boolean): void;
  stroke(dt: number): Stroke;
}
const PHASES: Record<Mode, Phase> = {
  fly: {
    move(dt) {
      pathTime += dt;
      fly.position.copy(wander(pathTime));
      if (state.t <= state.duration) return;
      enter('approach', 2.8);
      flight.from.copy(fly.position);
      flight.leave.copy(fly.position).addScaledVector(velocity, 1.1);
      state.yaw = Math.atan2(velocity.x, velocity.z) + rr(-0.6, 0.6);
      flight.arrive.copy(perchPlace()).add(V3(0, 1.1, 0));
    },
    stroke: (dt) => (gliding.active(dt) ? GLIDE : FLAP),
  },
  approach: {
    move(_dt, done) {
      flight.to.copy(perchPlace());
      alongFlight(Math.min(1, state.t / state.duration));
      if (!done) return;
      enter('perch', rr(8, 12));
      basking.reset(-1);
    },
    stroke() {
      const s = state.t / state.duration;
      // Beats shorten on the way in, then the wings close as the feet touch down.
      const touchdown = Math.max(0, (s - 0.82) / 0.18);
      return {
        swing: touchdown ? lerp(0.5, 0, touchdown) : lerp(1, 0.5, s),
        middle: lerp(0.35, 1.45, touchdown),
        rate: lerp(3.6, 4.4, s),
      };
    },
  },
  perch: {
    move(dt, done) {
      fly.position.copy(perchPlace());
      fly.quaternion.slerp(perchFacing(), ease(3, dt));
      if (!done) return;
      enter('takeoff', 1.8);
      pathTime += 2.2;
      flight.from.copy(fly.position);
      flight.leave.copy(fly.position).add(V3(0, 1.3, 0));
      const join = wander(pathTime);
      flight.arrive.copy(join).sub(wander(pathTime + 0.15)).multiplyScalar(6).add(join);
    },
    stroke: (dt) => (basking.active(dt) ? BASK : REST),
  },
  takeoff: {
    move(_dt, done) {
      flight.to.copy(wander(pathTime));
      alongFlight(smooth(state.t / state.duration));
      if (done) enter('fly', rr(8, 13));
    },
    stroke: () => CLIMB,
  },
};

/* ---------- attitude ---------- */

let roll = 0;
const previous = wander(0);
fly.position.copy(previous);

/** Leans into turns and climbs while flying, and lines up with the perch on the way in. */
function steer(dt: number) {
  velocity.lerp(fly.position.clone().sub(previous).divideScalar(Math.max(dt, 1e-4)), ease(4, dt));
  previous.copy(fly.position);
  if (state.mode === 'perch') return;
  const speed = Math.hypot(velocity.x, velocity.z);
  const yaw = Math.atan2(velocity.x, velocity.z);
  const pitch = -0.38 - Math.atan2(velocity.y, speed + 0.2) * 0.45;
  const heading = new THREE.Euler().setFromQuaternion(fly.quaternion, 'YXZ').y;
  const turn = Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading));
  roll += (clamp(-turn * 1.4, -0.5, 0.5) - roll) * ease(3, dt);
  const aim = facing(pitch, yaw, roll);
  const arriving = state.mode === 'approach';
  if (arriving) aim.slerp(perchFacing(), smooth((state.t / state.duration - 0.55) / 0.45));
  if (arriving || speed > 0.05) fly.quaternion.slerp(aim, ease(arriving ? 4 : 3, dt));
}

/* ---------- body parts ---------- */

/** The stroke as it is now, easing towards what the mode asks for. */
const stroke: Stroke = { swing: 1, middle: 0.35, rate: 3.6 };
/** Radians of wing beat since the start. */
let beat = 0;
/** Eased switches between ways of holding the body, each 0..1. */
const posture = { stand: 0, sip: 0 };

interface Moment {
  /** Scene time in seconds. */
  t: number;
  airborne: boolean;
  /** Proboscis reaching into the flower. */
  sipping: boolean;
}

function takeStock(dt: number, t: number): Moment {
  const wanted = PHASES[state.mode].stroke(dt);
  const airborne = state.mode !== 'perch';
  stroke.swing += (wanted.swing - stroke.swing) * ease(4, dt);
  stroke.middle += (wanted.middle - stroke.middle) * ease(airborne ? 5 : 1.6, dt);
  stroke.rate += (wanted.rate - stroke.rate) * ease(4, dt);
  beat += stroke.rate * dt * TAU;

  // Feet reach for the flower before touching down.
  const landing = !airborne || (state.mode === 'approach' && state.t / state.duration > 0.6);
  const sipping = !airborne && state.t > 1 && state.t < state.duration - 1.2;
  posture.stand += ((landing ? 1 : 0) - posture.stand) * ease(4, dt);
  posture.sip += ((sipping ? 1 : 0) - posture.sip) * ease(1.6, dt);
  return { t, airborne, sipping };
}

/** Hindwings follow a little behind the forewings, and both bend against the air. */
function moveWings() {
  const { swing, middle } = stroke;
  wingPivots.fore.forEach((hinge) =>
    hinge.rotation.set(0.05 * swing * Math.sin(beat - 0.3), -0.18 + 0.1 * swing * Math.cos(beat), middle + swing * Math.sin(beat)),
  );
  wingPivots.hind.forEach((hinge) =>
    hinge.rotation.set(0.04 * swing * Math.sin(beat - 0.6), 0.22 + 0.06 * swing * Math.cos(beat), middle + 0.92 * swing * Math.sin(beat - 0.38)),
  );
  flex.fore.uBend.value = -0.22 * swing * Math.cos(beat);
  flex.fore.uTwist.value = 0.2 * swing * Math.cos(beat + 0.3);
  flex.hind.uBend.value = -0.26 * swing * Math.cos(beat - 0.38);
  flex.hind.uTwist.value = 0.16 * swing * Math.cos(beat - 0.1);
}

/** The body bobs against each stroke, and a wave runs down the abdomen. */
function moveTrunk({ t, airborne }: Moment) {
  const recoil = airborne ? stroke.swing : 0;
  body.position.y = 0.12 * recoil * Math.cos(beat);
  body.rotation.x = 0.06 * recoil * Math.sin(beat + 0.5);
  abdJoints.forEach((joint, i) => {
    const rest = i ? 0.01 : airborne ? 0.12 : -0.05;
    joint.rotation.x = rest + 0.05 * recoil * Math.sin(beat - 0.4 - i * 0.25) + 0.03 * Math.sin(t * 1.3 - i * 0.4);
  });
}

/** Tucked in flight, planted when perched. */
function moveLegs({ t }: Moment) {
  const stand = smooth(posture.stand);
  legs.forEach(({ joints, pair }) => {
    joints.forEach((joint, k) => (joint.rotation.z = lerp(POSE.tuck[pair][k], POSE.stand[pair][k], stand)));
    joints[2].rotation.z += 0.04 * Math.sin(t * 2 + pair);
    joints[0].rotation.y = lerp(POSE.yawTuck[pair], 0, stand);
  });
}

function moveHead({ t, airborne, sipping }: Moment) {
  setProboscis(posture.sip + (sipping ? 0.02 * Math.sin(t * 3) : 0));
  head.rotation.x = 0.22 * posture.sip + 0.03 * Math.sin(t * 1.3);
  head.rotation.y = 0.04 * Math.sin(t * 0.65);
  antennae.forEach(({ joints, rest, side }) =>
    joints.forEach((joint, i) => {
      const loose = i / joints.length;
      joint.rotation.x = rest[i].x + Math.sin(t * 2.2 - i * 0.35) * 0.012 * loose + (airborne ? 0.004 : 0);
      joint.rotation.y = rest[i].y + Math.sin(t * 1.7 - i * 0.3 + side * 1.3) * 0.016 * loose;
    }),
  );
}

export function update(dt: number, t: number) {
  flower.rotation.z = 0.025 * Math.sin(t * 0.6) + 0.012 * Math.sin(t * 1.7);
  flower.rotation.x = 0.02 * Math.sin(t * 0.45);
  state.t += dt;
  PHASES[state.mode].move(dt, state.t >= state.duration);
  steer(dt);
  const now = takeStock(dt, t);
  moveWings();
  moveTrunk(now);
  moveLegs(now);
  moveHead(now);
}
