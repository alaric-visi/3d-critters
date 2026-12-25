/** What the earthworm does: comes up from its burrow, crawls, struggles when caught, and is eaten. */
import * as THREE from 'three';
import { BURROW_RADIUS, asObstacles, burrow, dodge, heightAt, soilHeight } from '../garden/ground';
import { clearOfLeaves } from '../garden/leaves';
import { digBurrow } from '../garden/soil';
import { body as hunterBody } from '../hammerhead/body';
import { backAt, distanceTo, wayClear } from '../hammerhead/pose';
import { UP, V3, clamp, ease, lerp, makeRng, ramp, reduceMotion, smooth, turnTowards } from '../utils';
import { LENGTH, RADIUS, prey, radiusAt, skinMesh } from './body';

const { rr } = makeRng(1881);

type State = 'away' | 'emerging' | 'crawling' | 'caught' | 'remains';
const { at, up, girth, heft, count, step } = prey;
const REST = RADIUS * 0.8;
const RANGE = 6;

const life = {
  state: 'away' as State,
  /** Seconds in this state. */
  clock: 0,
  heading: 0,
  /** Node in the middle of the hammerhead's grip. */
  caughtAt: 0,
  /** 0 to 1. */
  eaten: 0,
  /** How firmly it is held, eased, and what that is easing towards. */
  held: 0,
  holding: false,
  weak: 0,
  nextVisit: 6,
};
const enter = (state: State) => {
  life.state = state;
  life.clock = 0;
};

export const isOut = () => life.state === 'emerging' || life.state === 'crawling';
export const canBeCaught = () => life.state === 'crawling';
export const isVisible = () => skinMesh.visible;

/** Radius at a distance from the nose, as it is now. */
export function girthAt(d: number) {
  const i = clamp(d / step, 0, count - 1.001);
  const a = Math.floor(i);
  return radiusAt(clamp(d / LENGTH, 0, 1)) * lerp(girth[a], girth[a + 1], i - a);
}

/* ---------- coming and going ---------- */

/** It never comes up closer than this to the hammerhead. */
const ROOM = 0.9;
/** Comes up somewhere near `from`, clear of leaves. */
function visit(from: THREE.Vector3) {
  for (let tries = 0; tries < 40; tries++) {
    const [a, r] = [rr(0, Math.PI * 2), rr(2.2, 3.4)];
    burrow.x = from.x + Math.cos(a) * r;
    burrow.z = from.z + Math.sin(a) * r;
    if (Math.hypot(burrow.x, burrow.z) < RANGE && clearOfLeaves(burrow.x, burrow.z) && distanceTo(burrow.x, burrow.z) > ROOM) break;
  }
  const top = soilHeight(burrow.x, burrow.z);
  at.forEach((p, i) => p.set(burrow.x, top - 0.12 - i * step, burrow.z));
  Object.assign(life, { heading: Math.atan2(from.z - burrow.z, from.x - burrow.x) + rr(-1.6, 1.6), eaten: 0, held: 0, weak: 0 });
  enter('emerging');
}

const DIG_SECONDS = 1.6;
/** Opens while there is an earthworm to use it, then slumps shut. */
function tendBurrow(dt: number) {
  const open = clamp(burrow.open + (life.state === 'away' ? -dt / 6 : dt / DIG_SECONDS), 0, 1);
  if (open === burrow.open) return;
  burrow.open = open;
  digBurrow();
}

/* ---------- moving ---------- */

const gap = V3();
/** Pulls node `i` to within a step of node `to`. */
function keepClose(i: number, to: number) {
  gap.subVectors(at[i], at[to]);
  const d = gap.length();
  if (d > step) at[i].copy(at[to]).addScaledVector(gap, step / d);
}
/** The tightest curve such a plump body can make, and the most each node can turn from the last. */
const TURNING = 0.26;
const MOST_BEND = step / TURNING;
const [onward, wanted] = [V3(), V3()];
/** Like `keepClose`, but it also unfolds. `inner` is the node before `to`. */
function trail(i: number, to: number, inner: number, k: number) {
  onward.subVectors(at[to], at[inner]).normalize();
  wanted.subVectors(at[i], at[to]).normalize();
  const angle = onward.angleTo(wanted);
  if (angle > MOST_BEND) wanted.lerp(onward, 1 - MOST_BEND / angle).normalize();
  at[i].lerp(wanted.multiplyScalar(step).add(at[to]), k);
  keepClose(i, to);
}
/** On the ground, or on the hammerhead's back where that is in the way. */
function restHeight(p: THREE.Vector3) {
  const ground = heightAt(p.x, p.z) + REST;
  const { height, over } = backAt(p.x, p.z);
  return lerp(ground, Math.max(ground, height + RADIUS), over);
}
const inBurrow = (p: THREE.Vector3) => Math.hypot(p.x - burrow.x, p.z - burrow.z) < BURROW_RADIUS * 1.1;

function crawl(dt: number, time: number) {
  const [nose] = at;
  // Moves in surges: stretch, grip, pull.
  const speed = (life.state === 'emerging' ? 0.24 : 0.14) * (0.65 + 0.35 * Math.sin(time * 2.6)) * smooth(life.clock / 1.2 + (life.state === 'crawling' ? 1 : 0));
  let turn = 0.5 * Math.sin(time * 0.4) + 1.6 * dodge(nose.x, nose.z, life.heading, asObstacles(hunterBody.at, 0.17));
  if (Math.hypot(nose.x, nose.z) > RANGE) turn += turnTowards(life.heading, Math.atan2(-nose.z, -nose.x), 1) - life.heading;
  const most = speed / TURNING;
  life.heading += clamp(turn, -most, most) * dt;
  nose.x += Math.cos(life.heading) * speed * dt;
  nose.z += Math.sin(life.heading) * speed * dt;
  // The nose lifts and feels about.
  const feel = 0.03 * smooth(Math.sin(time * 1.1) * 2);
  nose.y = lerp(nose.y, Math.max(soilHeight(nose.x, nose.z) + REST, restHeight(nose)) + feel, ease(3, dt));
  for (let i = 1; i < count; i++) {
    keepClose(i, i - 1);
    const ground = restHeight(at[i]);
    if (!inBurrow(at[i]) || at[i].y > ground) at[i].y = Math.max(at[i].y - dt * 0.5, lerp(at[i].y, ground, ease(8, dt)));
  }
}

/** Nodes to each side of the middle of the grip that the hammerhead wraps. */
const GRIPPED = 11;
const line = V3();
/** The loose ends flinch from the hammerhead when it comes this close. */
const WARY = 0.05;
/** The part being wrapped goes rigid and straight, so there is no bend for the hammerhead to cut across. */
function stiffen(dt: number) {
  const { caughtAt } = life;
  line.subVectors(at[caughtAt + GRIPPED], at[caughtAt - GRIPPED]).setY(0).normalize();
  for (let i = caughtAt - GRIPPED; i <= caughtAt + GRIPPED; i++) {
    const [x, z] = [at[caughtAt].x + line.x * (i - caughtAt) * step, at[caughtAt].z + line.z * (i - caughtAt) * step];
    const k = ease(1.2, dt);
    at[i].x = lerp(at[i].x, x, k);
    at[i].z = lerp(at[i].z, z, k);
  }
}

/** The held part is lifted clear of the ground; the free ends writhe, ever more weakly. `sunk` is how far it has settled into the soil. */
function struggle(dt: number, time: number, sunk = 0) {
  const { caughtAt } = life;
  life.held += (Number(life.holding) - life.held) * ease(life.holding ? 1.4 : 3, dt);
  const strength = (1 - life.weak) * (life.state === 'caught' ? Math.max(0.4, life.held) : life.held);
  const [sx, sz] = [-Math.sin(life.heading), Math.cos(life.heading)];
  for (let i = 0; i < count; i++) {
    const away = Math.abs(i - caughtAt);
    const free = ramp(8, 20, away);
    const beat = time * 6.5 + away * 0.42;
    const lift = 0.36 * ramp(20, 8, away) * life.held + 0.09 * strength * free * Math.max(0, Math.sin(beat * 0.63));
    at[i].y = lerp(at[i].y, restHeight(at[i]) + lift - sunk, ease(4, dt));
    const swing = 0.28 * strength * free * Math.sin(beat) * dt;
    at[i].x += sx * swing;
    at[i].z += sz * swing;
    if (away > GRIPPED + 2) at[i].addScaledVector(wayClear(at[i], RADIUS + WARY, gap), ease(10, dt));
  }
  if (life.state === 'caught') stiffen(dt);
  const k = ease(6, dt);
  for (let i = caughtAt + 1; i < count; i++) trail(i, i - 1, i - 2, k);
  for (let i = caughtAt - 1; i >= 0; i--) trail(i, i + 1, i + 2, k);
}

const REMAINS_SECONDS = 9;
/** What is left sinks into the wet soil. */
function decay(dt: number, time: number) {
  life.eaten = Math.min(1, life.eaten + dt / 8);
  struggle(dt, time, 0.2 * ramp(REMAINS_SECONDS - 4, REMAINS_SECONDS - 0.5, life.clock));
  if (life.clock > REMAINS_SECONDS) {
    life.nextVisit = rr(5, 8);
    enter('away');
  }
}

const steps: Record<State, (dt: number, time: number, hunter: THREE.Vector3) => void> = {
  away(dt, _, hunter) {
    if (reduceMotion || burrow.open > 0) return;
    life.nextVisit -= dt;
    if (life.nextVisit <= 0) visit(hunter);
  },
  emerging(dt, time) {
    if (burrow.open < 1) return;
    crawl(dt, time);
    const tail = at[count - 1];
    if (tail.y > heightAt(tail.x, tail.z) - 0.02 && !inBurrow(tail)) enter('crawling');
  },
  crawling: crawl,
  caught: (dt, time) => struggle(dt, time),
  remains: decay,
};

/** Waves of squeezing run from nose to tail. */
function squeeze(time: number) {
  const crawling = isOut() ? 0.15 : 0;
  const panic = life.state === 'caught' ? 0.07 * (1 - life.weak) : 0;
  const shrunk = 1 - 0.58 * life.eaten;
  for (let i = 0; i < count; i++) {
    const wave = crawling * Math.sin(time * 4 - i * 0.55) + panic * Math.sin(time * 9 + i);
    girth[i] = shrunk * (1 + wave);
    heft[i] = shrunk * (1 + wave);
  }
}

/** Moves the earthworm on. Returns false when there is none. */
export function liveEarthworm(dt: number, time: number, hunter: THREE.Vector3) {
  life.clock += dt;
  tendBurrow(dt);
  steps[life.state](dt, time, hunter);
  skinMesh.visible = life.state !== 'away' && burrow.open > 0.5;
  if (!skinMesh.visible) return;
  up.forEach((u) => u.copy(UP));
  prey.settle();
  squeeze(time);
  prey.mood.x = life.eaten;
  prey.upload();
}

/* ---------- being hunted ---------- */

/** Nodes a hammerhead can wrap itself round, with room for its turns on both sides. */
export const GRABBABLE = { from: 13, to: count - 18 };
/** How sharply the part around `node` is bent, in radians. */
export const bendAt = (node: number) => prey.ahead[node - GRIPPED].angleTo(prey.ahead[node + GRIPPED]);
export function nearestTo(p: THREE.Vector3) {
  let node = 0;
  for (let i = 1; i < count; i++) if (at[i].distanceToSquared(p) < at[node].distanceToSquared(p)) node = i;
  return { node, at: at[node], distance: at[node].distanceTo(p) };
}
const [along, nearby] = [V3(), V3()];
/** How deep `p` lies inside the earthworm: roughly how far off, as a negative number, when outside. When inside, sets `out` to the shortest way out. */
export function depthAt(p: THREE.Vector3, out: THREE.Vector3) {
  if (!skinMesh.visible) return -Infinity;
  const { node, distance } = nearestTo(p);
  if (distance > 2 * RADIUS) return RADIUS - distance;
  // The nearest place on the line through the nodes.
  const next = node === 0 || (node < count - 1 && along.subVectors(at[node + 1], at[node]).dot(out.subVectors(p, at[node])) > 0) ? node + 1 : node - 1;
  along.subVectors(at[next], at[node]);
  const f = clamp(out.subVectors(p, at[node]).dot(along) / Math.max(1e-8, along.lengthSq()), 0, 1);
  out.subVectors(p, nearby.copy(at[node]).addScaledVector(along, f));
  const away = out.length();
  if (away < 1e-4) out.copy(UP);
  else out.divideScalar(away);
  return girthAt((node + f * (next - node)) * step) - away;
}
/** Seizes it around `node`. */
export function seize(node: number) {
  life.caughtAt = node;
  enter('caught');
}
/** The hammerhead has it, and lifts it clear of the ground. */
export const hold = () => {
  life.holding = true;
};
/** `weak`: how far its struggles have faded. `eaten`: how much is gone. Both 0 to 1. */
export function feedOn(weak: number, eaten: number) {
  life.weak = weak;
  life.eaten = eaten;
}
export const release = () => {
  life.holding = false;
};
export const abandon = () => enter('remains');
