/**
 * FLIGHT
 * Soar around the spire, approach and land with braking wingbeats, fold up, look around, roar, breathe fire, unfurl,
 * crouch and leap back into the air. Each mode moves the dragon and says what its wings, head and fire should do.
 */
import * as THREE from 'three';
import { gaze, legs, pose, root, wings } from '../dragon';
import { boulderAt, PERCH_BEARING, summitHeight } from '../pinnacle';
import { clamp, ease, lerp, makeRng, reduceMotion, smooth, TAU, UP, V3 } from '../utils';
import { downdraught } from './effects';

const { rnd, rr } = makeRng(4409);

/** How hard the wings are working. */
const BEATS = {
  glide: { rate: 0.25, size: 0.06 },
  cruise: { rate: 1.0, size: 0.75 },
  power: { rate: 1.55, size: 0.95 },
};
type Look = readonly [yaw: number, pitch: number] | 'boulder' | null;
type Mode = 'soar' | 'approach' | 'land' | 'perch' | 'takeoff';

const perchAhead = V3(Math.cos(PERCH_BEARING), 0, Math.sin(PERCH_BEARING));
const perch = perchAhead.clone().multiplyScalar(0.35);
perch.y = summitHeight(perch.x, perch.z) + 1.6;

export const flight = {
  mode: 'soar' as Mode,
  /** Seconds in this mode, and how many it lasts. */
  t: 0,
  duration: rr(14, 18),
  at: V3(),
  velocity: V3(),
  heading: V3(0, 0, 1),
  bank: 0,
  /** Bearing on the circle it soars. */
  bearing: 0,
};
/** What the current mode asks for this frame. */
const intent = { beat: 'glide' as keyof typeof BEATS, fold: 0, look: null as Look, fire: false, smoulder: false };
export const isPerched = () => flight.mode === 'perch' || flight.mode === 'land';
export const breath = intent as Readonly<Pick<typeof intent, 'fire' | 'smoulder'>>;

function enter(mode: Mode, duration: number) {
  Object.assign(flight, { mode, t: 0, duration });
}

/* ---------- paths ---------- */

function circleAt(bearing: number, out: THREE.Vector3) {
  const r = 11.5 + 2.2 * Math.sin(bearing * 0.5);
  return out.set(Math.cos(bearing) * r, 4.2 + 2.4 * Math.sin(bearing * 0.7 + 1), Math.sin(bearing) * r);
}
circleAt(0, flight.at);

/** A smooth path between two places, with a chosen velocity at each end. */
const glidePath = { from: V3(), leaving: V3(), to: V3(), arriving: V3(), seconds: 5 };
function followPath() {
  const { from, leaving, to, arriving, seconds: T } = glidePath;
  const s = clamp(flight.t / T, 0, 1);
  const s2 = s * s;
  const s3 = s2 * s;
  flight.at
    .copy(from)
    .multiplyScalar(2 * s3 - 3 * s2 + 1)
    .addScaledVector(leaving, (s3 - 2 * s2 + s) * T)
    .addScaledVector(to, -2 * s3 + 3 * s2)
    .addScaledVector(arriving, (s3 - s2) * T);
  flight.velocity
    .copy(from)
    .multiplyScalar((6 * s2 - 6 * s) / T)
    .addScaledVector(leaving, 3 * s2 - 4 * s + 1)
    .addScaledVector(to, (-6 * s2 + 6 * s) / T)
    .addScaledVector(arriving, 3 * s2 - 2 * s);
  return s;
}

/* ---------- modes ---------- */

const [here, next] = [V3(), V3()];

function soar(dt: number) {
  const { at, velocity } = flight;
  flight.bearing += dt * 0.36;
  circleAt(flight.bearing, here);
  circleAt(flight.bearing + 0.01, next);
  velocity.subVectors(next, here).normalize().multiplyScalar(0.36 * Math.hypot(here.x, here.z));
  at.lerp(here, ease(2, dt));
  intent.beat = velocity.y > -0.25 ? 'cruise' : 'glide';
  pose.perched = lerp(pose.perched, 0, ease(1.5, dt));
  if (flight.t <= flight.duration || reduceMotion) return;
  glidePath.from.copy(at);
  glidePath.leaving.copy(velocity);
  glidePath.to.copy(perch).addScaledVector(UP, 0.25);
  glidePath.arriving.set(0, -0.5, 0).addScaledVector(perchAhead, 0.4);
  glidePath.seconds = clamp(at.distanceTo(perch) / 3.6, 4, 6.5);
  choosePlants();
  enter('approach', glidePath.seconds);
}

/** Decides where each foot will stand. */
function choosePlants() {
  for (const leg of legs) {
    const along = leg.front ? 1.1 : -1.1;
    // The dragon's own +x side, seen from above.
    const out = leg.side * (leg.front ? 0.78 : 0.9);
    const x = perch.x + perchAhead.x * along + perchAhead.z * out;
    const z = perch.z + perchAhead.z * along - perchAhead.x * out;
    leg.plant.set(x, summitHeight(x, z) + 0.05, z);
  }
}

function approach(dt: number) {
  const s = followPath();
  intent.beat = s > 0.62 ? 'power' : 'cruise';
  if (s > 0.7) for (const leg of legs) leg.standing = lerp(leg.standing, 1, ease(3, dt));
  if (s < 1) return;
  enter('land', 0.9);
  downdraught(perch, 1);
}

function land(dt: number) {
  flight.at.lerp(perch, ease(5, dt));
  flight.velocity.set(0, 0, 0);
  intent.beat = flight.t < 0.5 ? 'power' : 'glide';
  pose.perched = lerp(pose.perched, 1, ease(4, dt));
  for (const leg of legs) {
    leg.standing = 1;
    leg.grip = lerp(leg.grip, 1, dt * 3);
  }
  if (flight.t >= flight.duration) enter('perch', 17);
}

/** What it does while perched, in order: each entry lasts until the time given. */
const PERCH_ACTS: { until: number; act: (t: number, dt: number) => void }[] = [
  { until: 5, act: (t) => (intent.look = [0.5 * Math.sin(t * 0.7), 0.1]) },
  {
    until: 6.6,
    act: () => {
      intent.look = [0, -0.45];
      intent.fold = 0.35;
      roar.start();
    },
  },
  {
    until: 11,
    act: (t) => {
      intent.look = 'boulder';
      intent.fire = t > 7.2 && t < 10.6;
    },
  },
  {
    until: 14.5,
    act: (t) => {
      intent.look = [0.4 * Math.sin(t * 0.5), 0.05];
      intent.smoulder = true;
    },
  },
  {
    until: Infinity,
    act: (_, dt) => {
      intent.look = [0, 0.1];
      intent.fold = 0;
      pose.crouch = lerp(pose.crouch, 0.35, ease(3, dt));
    },
  },
];
function sit(dt: number) {
  const { at, t } = flight;
  at.lerp(here.copy(perch).addScaledVector(UP, -pose.crouch * 0.4), ease(3, dt));
  pose.perched = 1;
  for (const leg of legs) leg.standing = leg.grip = 1;
  intent.fold = 1;
  PERCH_ACTS.find(({ until }) => t < until)!.act(t, dt);
  if (t >= flight.duration) leap();
}

function leap() {
  const bearing = PERCH_BEARING + 0.4;
  glidePath.from.copy(flight.at);
  glidePath.leaving.set(0, 7, 0).addScaledVector(perchAhead, 3);
  circleAt(bearing + 0.5, glidePath.to);
  circleAt(bearing + 0.51, next);
  glidePath.arriving.subVectors(next, glidePath.to).normalize().multiplyScalar(4.5);
  glidePath.seconds = 2.4;
  flight.bearing = bearing + 0.5;
  enter('takeoff', 2.4);
  downdraught(perch, 1.2);
}

function takeOff(dt: number) {
  const s = followPath();
  intent.beat = 'power';
  pose.crouch = lerp(pose.crouch, 0, ease(6, dt));
  pose.perched = lerp(pose.perched, 0, ease(2, dt));
  for (const leg of legs) {
    leg.standing = lerp(leg.standing, 0, ease(flight.t > 0.3 ? 3 : 0, dt));
    leg.grip = 0;
  }
  if (flight.t > 0.25 && flight.t < 0.75 && rnd() < dt * 6) downdraught(perch, 0.5);
  if (s >= 1) enter('soar', rr(14, 20));
}

const MODES: Record<Mode, (dt: number) => void> = { soar, approach, land, perch: sit, takeoff: takeOff };

/* ---------- bearing ---------- */

const [wanted, before, level, axis] = [V3(), V3(), V3(), V3()];
const [x, y, z] = [V3(), V3(), V3()];
const matrix = new THREE.Matrix4();

/** Nose raised to brake on arrival, and to climb away. */
function flare(mode: Mode) {
  if (mode === 'approach') return smooth((flight.t / glidePath.seconds - 0.6) / 0.4) * 0.55;
  if (mode === 'takeoff') return (1 - smooth(flight.t / 1.2)) * 0.7;
  return 0;
}

/** Along its path in flight, banked into turns; facing out from the summit when perched. */
function steer(dt: number, time: number, mode: Mode, onRock: boolean, raised: number) {
  const { velocity, heading } = flight;
  wanted.copy(velocity);
  if (wanted.lengthSq() < 0.04 || onRock) wanted.copy(perchAhead);
  const arriving = flight.t / glidePath.seconds;
  if (mode === 'approach' && arriving > 0.65) wanted.normalize().lerp(perchAhead, smooth((arriving - 0.65) / 0.35));
  before.copy(heading);
  heading.lerp(wanted.normalize(), ease(onRock ? 3 : 2.2, dt)).normalize();

  const turning = Math.atan2(before.x * heading.z - before.z * heading.x, before.dot(heading)) / Math.max(dt, 1e-4);
  flight.bank = lerp(flight.bank, onRock ? 0 : clamp(-turning * 0.9, -0.8, 0.8), ease(2, dt));
  pose.turn = lerp(pose.turn, onRock ? 0 : clamp(turning * 0.8, -1, 1), ease(2, dt));
  pose.climb = onRock ? 0 : clamp(velocity.y * 0.25, -1, 1);
  pose.undulation = onRock ? 0 : lerp(pose.undulation, 1, dt);
  pose.tailSway = onRock ? 1 : 0;
  pose.breath = Math.sin(time * 1.3);

  level.set(heading.x, 0, heading.z).normalize();
  z.copy(heading).applyAxisAngle(axis.crossVectors(UP, level).normalize().negate(), raised);
  x.crossVectors(UP, z).normalize();
  y.crossVectors(z, x);
  root.quaternion.setFromRotationMatrix(matrix.makeBasis(x, y, z));
  root.rotateZ(-flight.bank);
  root.position.copy(flight.at);
  root.updateMatrixWorld(true);
}

/* ---------- wings ---------- */

const beating = { phase: 0, rate: 0.9, size: 0.1, fold: 0, rising: 0 };
/** Flapping, gliding, braking backstrokes, and folding when perched. */
function flap(dt: number) {
  const hard = intent.beat === 'power';
  const { rate, size } = BEATS[intent.beat];
  beating.rate = lerp(beating.rate, rate, ease(3, dt));
  beating.size = lerp(beating.size, size, ease(3, dt));
  beating.phase += dt * beating.rate * TAU;
  beating.fold = lerp(beating.fold, intent.fold, ease(2.2, dt));
  const open = 1 - beating.fold;
  const swing = beating.size * open;
  const [s, c] = [Math.sin(beating.phase), Math.cos(beating.phase)];
  for (const wing of wings) {
    wing.fold = beating.fold;
    wing.raise = 0.14 + swing * s;
    wing.lag = -0.55 * swing * c;
    wing.billow = -0.45 * swing * c * open + 0.05;
    wing.pitch = (hard ? 0.35 : 0) * open * (s < 0 ? 1 : 0.3);
  }
  // Each strong downstroke near the summit throws up dust.
  const { at } = flight;
  const low = at.y - summitHeight(at.x, at.z) < 5.5 && Math.hypot(at.x, at.z) < 4.5;
  if (c < 0 && beating.rising > 0 && hard && low) downdraught(here.set(at.x, 0, at.z), 0.45);
  beating.rising = c;
}

/* ---------- head ---------- */

const roar = {
  /** Seconds in, or null when quiet. */
  t: null as number | null,
  start() {
    this.t ??= 0;
  },
  /** How wide it opens the jaw. */
  step(dt: number) {
    if (this.t === null) return 0;
    this.t += dt;
    const open = 0.75 * Math.sin(Math.PI * clamp(this.t / 1.6, 0, 1));
    if (this.t > 1.7) this.t = null;
    return open;
  },
};

gaze.target.copy(boulderAt).add(V3(0, 0.25, 0));
function turnHead(dt: number, time: number, raised: number) {
  const { look } = intent;
  const aiming = look === 'boulder';
  const [yaw, pitch] = aiming ? [0, 0] : (look ?? [0.15 * Math.sin(time * 0.4), -0.1 * raised]);
  gaze.aim = lerp(gaze.aim, aiming ? 1 : 0, ease(3, dt));
  gaze.yaw = lerp(gaze.yaw, yaw, ease(2.5, dt));
  gaze.pitch = lerp(gaze.pitch, pitch, ease(2.5, dt));
  pose.neckLift = lerp(pose.neckLift, look && pitch < -0.3 ? 0.35 : 0, ease(2, dt));
  pose.jaw = Math.max(0.05 + 0.03 * Math.sin(time * 1.1), roar.step(dt), intent.fire ? 0.55 + 0.05 * Math.sin(time * 20) : 0);
}

export function fly(dt: number, time: number) {
  flight.t += dt;
  const { mode } = flight;
  const onRock = isPerched();
  Object.assign(intent, { beat: 'glide', fold: 0, look: null, fire: false, smoulder: false });
  MODES[mode](dt);
  if (mode === 'soar' || mode === 'takeoff') pose.crouch = lerp(pose.crouch, 0, ease(4, dt));
  const raised = flare(mode);
  steer(dt, time, mode, onRock, raised);
  flap(dt);
  turnHead(dt, time, raised);
}
