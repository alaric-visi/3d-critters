/**
 * BEHAVIOUR: forage away, return laden, unload pollen on the brood, hop to a honey pot and drink,
 * fan the nest, then leave again.
 */
import * as THREE from 'three';
import { POSE, abdomen, antennae, bee, blurAlpha, body, head, legs, mandibles, pollenLoads, tergites, tongueSegs, wingSets } from './bee';
import { NEST_SCALE, emitPollen, glow, movePollen, nest, pots } from './nest';
import { TAU, V3, clamp, ease, lerp, makeRng, reduceMotion, smooth } from './utils';

/** This seed decides how long each flight lasts and which pot is visited. */
const rng = makeRng(1328089080);
const { rnd, rr } = rng;

/* ---------- places ---------- */

const NEST_CENTRE = nest.localToWorld(V3(0, 1.2, 0));
const BROOD_PERCH = nest.localToWorld(V3(0, 2.25, 0));
const NEST_FLOOR = nest.localToWorld(V3());

/** Point between the nest and the bee, for the camera. */
export const focusPoint = () => NEST_CENTRE.clone().lerp(bee.position, 0.5);

/** The wandering flight path at time `t`. */
function wander(t: number) {
  const a = t * 0.5 + 0.5 * Math.sin(t * 0.31);
  const reach = 6 + 2 * Math.sin(t * 0.27);
  return V3(
    Math.cos(a) * reach + 0.3 * Math.sin(t * 3.1),
    3.2 + 0.9 * Math.sin(t * 0.7) + 0.2 * Math.sin(t * 2.6),
    Math.sin(a) * reach + 0.3 * Math.cos(t * 2.3),
  ).add(NEST_FLOOR);
}

/** On the inner rim of each pot, facing out over the honey. */
const potPerches = pots.map(({ at, radius, height }) => {
  const centre = nest.localToWorld(at.clone());
  const inward = BROOD_PERCH.clone().sub(centre).setY(0).normalize();
  const place = centre.addScaledVector(inward, radius * 0.9 * NEST_SCALE + 0.2);
  place.y += height * NEST_SCALE + 0.34;
  return { place, yaw: Math.atan2(-inward.x, -inward.z) };
});

/* ---------- state machine ---------- */

type Mode = 'forage' | 'approach' | 'unload' | 'hop' | 'drink' | 'fan' | 'takeoff';
const PERCHED: ReadonlySet<Mode> = new Set(['unload', 'drink', 'fan']);
const ARRIVING: ReadonlySet<Mode> = new Set(['approach', 'hop']);

const state = {
  mode: 'forage' as Mode,
  /** Seconds in this mode, and how long it lasts. */
  t: 0,
  duration: rr(5, 7),
  yaw: 0,
  pitch: 0.1,
  pot: 0,
};
/** Distance flown along the wandering path, in seconds. */
let pathTime = 0;
/** The curve flown between places. */
const flight = { from: V3(), leave: V3(), arrive: V3(), to: V3() };

function enter(mode: Mode, duration: number) {
  state.mode = mode;
  state.t = 0;
  state.duration = duration;
}
const departFrom = (at: THREE.Vector3, heading: THREE.Vector3) => {
  flight.from.copy(at);
  flight.leave.copy(at).add(heading);
};
const arriveAt = (at: THREE.Vector3, from: THREE.Vector3) => {
  flight.to.copy(at);
  flight.arrive.copy(at).add(from);
};
function alongFlight() {
  const s = smooth(state.t / state.duration);
  const u = 1 - s;
  return bee.position
    .set(0, 0, 0)
    .addScaledVector(flight.from, u * u * u)
    .addScaledVector(flight.leave, 3 * u * u * s)
    .addScaledVector(flight.arrive, 3 * u * s * s)
    .addScaledVector(flight.to, s * s * s);
}

let pollen = 1;
const velocity = V3();

/** Each mode places the bee, then moves on when its time is up. */
const MODES: Record<Mode, (dt: number, done: boolean) => void> = {
  forage(dt) {
    pathTime += dt;
    bee.position.copy(wander(pathTime));
    pollen = Math.min(1, pollen + dt * 0.2);
    if (state.t > state.duration && !reduceMotion) {
      enter('approach', 2.6);
      departFrom(bee.position, velocity.clone().multiplyScalar(0.9));
      arriveAt(BROOD_PERCH, V3(0, 1.4, 0));
      state.yaw = rnd() * TAU;
      state.pitch = 0.08;
    }
  },
  approach(_dt, done) {
    alongFlight();
    if (done) enter('unload', 4);
  },
  unload(dt, done) {
    bee.position.copy(BROOD_PERCH);
    state.yaw += dt * 0.25;
    pollen = Math.max(0, pollen - dt * 0.32);
    if (pollen > 0.02 && rnd() < dt * 25) emitPollen(bee.localToWorld(V3(0, -0.4, 0.2)), 2, rng);
    if (done) {
      enter('hop', 1.3);
      state.pot = Math.floor(rnd() * pots.length);
      departFrom(bee.position, V3(0, 1, 0));
      arriveAt(potPerches[state.pot].place, V3(0, 1, 0));
    }
  },
  hop(_dt, done) {
    alongFlight();
    state.yaw = potPerches[state.pot].yaw;
    state.pitch = 0.32;
    if (done) enter('drink', 4.5);
  },
  drink(_dt, done) {
    bee.position.copy(potPerches[state.pot].place);
    if (done) enter('fan', 2.6);
  },
  fan(_dt, done) {
    bee.position.copy(potPerches[state.pot].place);
    state.pitch = 0.05;
    if (done) {
      enter('takeoff', 1.6);
      pathTime += 1.8;
      departFrom(bee.position, V3(0, 1.6, 0));
      const join = wander(pathTime);
      arriveAt(join, join.clone().sub(wander(pathTime + 0.1)).multiplyScalar(8));
    }
  },
  takeoff(_dt, done) {
    alongFlight();
    if (done) enter('forage', rr(5, 8));
  },
};

/* ---------- attitude ---------- */

let roll = 0;
const previous = wander(0);
bee.position.copy(previous);
const facing = (pitch: number, yaw: number, bank = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, bank, 'YXZ'));

/** Leans into turns and climbs while flying, then settles to the perch's heading. */
function steer(dt: number) {
  velocity.lerp(bee.position.clone().sub(previous).divideScalar(Math.max(dt, 1e-4)), ease(5, dt));
  previous.copy(bee.position);
  const perch = facing(state.pitch, state.yaw);
  if (PERCHED.has(state.mode)) {
    bee.quaternion.slerp(perch, ease(3, dt));
    return;
  }
  const speed = Math.hypot(velocity.x, velocity.z);
  const heading = new THREE.Euler().setFromQuaternion(bee.quaternion, 'YXZ').y;
  const yaw = speed > 0.05 ? Math.atan2(velocity.x, velocity.z) : heading;
  const turn = Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading));
  roll += (clamp(-turn * 1.2, -0.5, 0.5) - roll) * ease(3, dt);
  const pitch = -0.12 - clamp(velocity.y * 0.08, -0.3, 0.3) + clamp(speed * 0.04, 0, 0.2);
  const aim = facing(pitch, yaw, roll);
  if (ARRIVING.has(state.mode)) aim.slerp(perch, smooth((state.t / state.duration - 0.5) / 0.5));
  bee.quaternion.slerp(aim, ease(4, dt));
}

/* ---------- body parts ---------- */

/** Eased switches between ways of holding the body, each 0..1. */
const posture = { fold: 0, stand: 0, tongue: 0 };

interface Moment {
  /** Scene time in seconds. */
  t: number;
  perched: boolean;
  /** Feet reach for the ground just before touching down. */
  landed: boolean;
  fanning: boolean;
  /** 0 with wings folded, 1 in flight. */
  flying: number;
  /** Wing beat angle, slowed so it can be seen. */
  beat: number;
}

function takeStock(dt: number, t: number): Moment {
  const { mode, duration } = state;
  const within = (from: number, to: number) => state.t > from && state.t < duration - to;
  const perched = PERCHED.has(mode);
  const landed = perched || (ARRIVING.has(mode) && state.t / duration > 0.85);
  const fanning = mode === 'fan' && within(0.3, 0.2);
  const towards = (now: number, on: boolean, rate: number) => now + ((on ? 1 : 0) - now) * ease(rate, dt);
  posture.fold = towards(posture.fold, mode === 'unload' || mode === 'drink', perched && !fanning ? 3 : 12);
  posture.stand = towards(posture.stand, landed, 5);
  posture.tongue = towards(posture.tongue, mode === 'drink' && within(0.4, 0.6), 3);
  return { t, perched, landed, fanning, flying: 1 - posture.fold, beat: t * TAU * 24 };
}

const BLUR = { alpha: 0.09, hidden: 0.005 };
function moveWings({ flying, beat }: Moment) {
  blurAlpha.value = BLUR.alpha * flying * flying;
  wingSets.forEach(({ fp, hp, ghostPhase }) => {
    const real = ghostPhase === null;
    const phase = ghostPhase ?? Math.sin(beat);
    const twist = real ? -0.5 * Math.cos(beat) : phase * 0.25;
    const sweep = lerp(1.38, phase * 0.85, flying);
    const rise = lerp(0.06, 0.18 + 0.2 * phase, flying);
    const pitch = lerp(0, twist, flying);
    fp.rotation.set(pitch, sweep, rise);
    hp.rotation.set(pitch * 0.8, sweep * 0.95 + (1 - flying) * 0.04, rise * 0.9 - (1 - flying) * 0.03);
    fp.visible = hp.visible = real || blurAlpha.value > BLUR.hidden;
  });
}

/** Hover bob, fanning shiver and breathing. */
function moveTrunk({ t, perched, fanning, flying, beat }: Moment) {
  const aloft = perched ? 0 : flying;
  const shiver = fanning ? Math.sin(t * TAU * 40) * 0.012 : 0;
  body.position.set(shiver, aloft * (0.03 * Math.sin(t * TAU * 1.3) + 0.015 * Math.sin(beat * 0.5)), 0);
  body.rotation.z = shiver * 1.5 + aloft * 0.03 * Math.sin(t * 2);
  const pump = Math.sin(t * (perched ? 3.2 : 4.5)) * (fanning ? 1.8 : 1);
  tergites.forEach((plate, i) => {
    plate.scale.y = 1 + 0.04 * pump * (i / 6);
    plate.scale.z = 1 - 0.02 * pump * (i / 6);
  });
  abdomen.rotation.x = 0.12 * aloft + 0.03 * pump + (fanning ? 0.08 : 0);
}

function moveLegs({ t, landed }: Moment) {
  const stand = smooth(posture.stand);
  const shuffling = state.mode === 'unload';
  legs.forEach(({ joints, pair, left }) => {
    const walk = shuffling ? Math.sin(t * 6 + pair * 2.1 + (left ? Math.PI : 0)) * 0.15 : 0;
    // Middle legs push the pollen off the baskets.
    const scrape = shuffling && pair === 1 ? 0.25 * Math.sin(t * 9) : 0;
    const dangle = landed ? 0 : 0.06 * Math.sin(t * 3 + pair);
    const extra = [0, walk + scrape, dangle, 0];
    joints.forEach((joint, k) => (joint.rotation.z = lerp(POSE.fly[pair][k], POSE.stand[pair][k], stand) + extra[k]));
    joints[0].rotation.y = lerp(POSE.yawFly[pair], 0, stand) + walk * 0.5;
  });
  pollenLoads.forEach(({ mesh, full }) => mesh.scale.copy(full).multiplyScalar(Math.max(0.001, pollen)));
}

function moveHead({ t, perched, flying }: Moment) {
  const out = smooth(posture.tongue);
  const lap = posture.tongue > 0.5 ? 0.05 : 0;
  tongueSegs.forEach((link, k) => {
    link.rotation.x = (k === 0 ? lerp(-2.6, -0.7, out) : lerp(0.9, 0.12, out)) + lap * Math.sin(t * 8 + k);
  });
  mandibles.forEach(({ mg, s }) => {
    mg.rotation.y = s * 0.15 * Math.max(0, Math.sin(t * 4)) * (perched ? 1 : 0.2);
  });
  antennae.forEach(({ r, fl, s }, i) => {
    r.rotation.x = -0.9 + 0.12 * Math.sin(t * 2.2 + i) - flying * 0.15;
    r.rotation.y = s * (0.25 + 0.1 * Math.sin(t * 1.7 + i * 2));
    fl.rotation.x = 1.35 + 0.18 * Math.sin(t * 2.6 + i * 1.3) + (perched ? 0.25 : 0);
  });
  const dip = state.mode === 'drink' ? 0.3 : perched ? 0.12 : 0;
  head.rotation.x = 0.25 + dip + 0.04 * Math.sin(t * 1.4);
}

export function update(dt: number, t: number) {
  state.t += dt;
  MODES[state.mode](dt, state.t >= state.duration);
  steer(dt);
  const now = takeStock(dt, t);
  moveWings(now);
  moveTrunk(now);
  moveLegs(now);
  moveHead(now);
  movePollen(dt);
  glow.intensity = 1.5 + 0.15 * Math.sin(t * 1.7) + 0.08 * Math.sin(t * 4.3);
}
