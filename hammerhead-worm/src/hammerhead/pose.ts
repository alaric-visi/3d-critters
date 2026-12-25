/**
 * POSE
 * Where every part of the hammerhead is. The head leaves footprints; the rest of the body follows them exactly, over
 * the ground or round the prey. On top come waves of contraction, and a raised front end that swings as it searches.
 */
import type * as THREE from 'three';
import { spanAt } from '../garden/ground';
import { TAU, UP, V3, bell, clamp, ease, lerp, ramp, smooth } from '../utils';
import { body } from './body';
import { LENGTH } from './form';

/** A curve that moves with the prey: onto it, round it and off again. */
export interface Track {
  /** Finds the place at distance `s`. Returns how much of its weight the track bears there: 0 on the ground, 1 on the prey. */
  place(s: number, at: THREE.Vector3, up: THREE.Vector3): number;
  /** How deep `p` lies inside the prey: roughly how far off, as a negative number, when outside. When inside, sets `out` to the shortest way out. */
  depthAt(p: THREE.Vector3, out: THREE.Vector3): number;
}
interface Footprint {
  at: THREE.Vector3;
  up: THREE.Vector3;
  /** Distance along the track, or null on open ground. */
  s: number | null;
  /** What `place` returned. */
  grip: number;
}

/** What the animal is doing with its body. Set by `hunt.ts`, and eased towards here. */
export const intent = {
  /** Casting about with its head: 0 to 1. */
  search: 0,
  /** Has found a scent: 0 to 1. */
  scent: 0,
  /** Speed over the ground. */
  speed: 0,
  /** Fullness: 1 when hungry. */
  plump: 1,
};
/** The same, eased; and how far the waves and the swing have got. */
const now = { search: 0, scent: 0, speed: 0, plump: 1, wave: 0, beat: 0 };

const { at, up, side, girth, heft, drape, count, step } = body;

/** Half the width at each node, a little inside the thin rim, and the thickness. */
const HEAD_NODES = Math.round(0.3 / step);
const halfWidth = (i: number) => girth[i] * (i < HEAD_NODES ? 0.3 : 0.15 * ramp(LENGTH, LENGTH - 1.6, i * step));
const thickness = (i: number) => heft[i] * 0.095 * ramp(LENGTH, LENGTH - 1.2, i * step);

/* ---------- footprints ---------- */

const STRIDE = 0.018;
/** Newest first. The first one is the head, and always moving. */
const prints: Footprint[] = [];

/** Puts the head somewhere, leaving footprints behind it. */
export function moveHead(to: THREE.Vector3, facing: THREE.Vector3, s: number | null) {
  const [head, last] = prints;
  if (!last || head.at.distanceTo(last.at) > STRIDE) prints.unshift({ at: to.clone(), up: facing.clone(), s, grip: 0 });
  else {
    head.at.copy(to);
    head.up.copy(facing);
    head.s = s;
  }
}
export const isClearOfTrack = () => prints.every((p) => p.s === null);

/** How far each node's weight is on the prey rather than the ground. */
const grip = new Float32Array(count);

/** How far each node is pulled along the body by the passing wave, and how much that squeezes it. */
const WAVE = TAU / 1.15;
const waveSize = (d: number) => 0.024 * ramp(0.3, 1, d) * ramp(LENGTH, LENGTH - 0.6, d);
const shift = (d: number) => waveSize(d) * Math.sin(WAVE * d - now.wave);
const stretch = (d: number) => waveSize(d) * WAVE * Math.cos(WAVE * d - now.wave);

function followFootprints() {
  const reach = 1 + 0.05 * smooth(now.speed / 0.25) - 0.06 * now.search;
  let k = 0;
  let walked = 0;
  let gap = prints[0].at.distanceTo(prints[1].at);
  for (let i = 0; i < count; i++) {
    const d = i * step;
    const want = d * reach + shift(d);
    while (walked + gap < want && k < prints.length - 2) {
      walked += gap;
      k++;
      gap = prints[k].at.distanceTo(prints[k + 1].at);
    }
    const [a, b] = [prints[k], prints[k + 1]];
    const t = clamp((want - walked) / Math.max(gap, 1e-6), 0, 1);
    at[i].lerpVectors(a.at, b.at, t);
    up[i].lerpVectors(a.up, b.up, t);
    grip[i] = lerp(a.grip, b.grip, t);
  }
  // Footprints the tail has passed are finished with.
  prints.length = Math.min(prints.length, k + 12);
}

/* ---------- settling onto the ground ---------- */

const soft = new Float32Array(count);
/** Averages each value with its neighbours. */
function soften(values: Float32Array, passes: number) {
  for (let pass = 0; pass < passes; pass++) {
    soft.set(values);
    for (let i = 0; i < count; i++) values[i] = (soft[Math.max(0, i - 1)] + 2 * soft[i] + soft[Math.min(count - 1, i + 1)]) / 4;
  }
}
const height = new Float32Array(count);
/** Height and sideways tilt as they really are, easing towards what the ground asks, so nothing jumps at an edge. */
const settled = { height: new Float32Array(count).fill(NaN), tilt: new Float32Array(count) };
const SETTLING = 9;
const CROSSING = 0.46;
const FAR_ENOUGH = Math.round(0.8 / step);

/** Rides up where the body crosses over its own older part. */
function climbOverSelf() {
  for (let i = 0; i < count; i++)
    for (let j = i + FAR_ENOUGH; j < count; j++) {
      if (grip[i] > 0.3 || grip[j] > 0.01) continue;
      const gap = Math.hypot(at[i].x - at[j].x, at[i].z - at[j].z);
      if (gap < CROSSING) height[i] = Math.max(height[i], at[j].y + 1.1 * thickness(j) * smooth((CROSSING - gap) / 0.18));
    }
}

/** The steepest it comes down off the edge of a leaf, or off its own back, for each node along. */
const STEEPEST = 0.22 * step;
/** Hangs across the gap beside an edge instead of folding over it. Climbing the prey is steeper, and left alone. */
function bridgeEdges() {
  const hang = (i: number, from: number) => {
    if (grip[from] < 0.01 && grip[i] < 0.01) height[i] = Math.max(height[i], height[from] - STEEPEST);
  };
  for (let i = 1; i < count; i++) hang(i, i - 1);
  for (let i = count - 2; i >= 0; i--) hang(i, i + 1);
}

const HALF_WIDTH = 0.14;
const edge = V3();
const heightBeside = (i: number, across: number) => {
  edge.copy(at[i]).addScaledVector(side[i], across * HALF_WIDTH);
  return spanAt(edge.x, edge.z);
};

function restOnGround(dt: number) {
  for (let i = 0; i < count; i++) height[i] = Math.max(at[i].y, spanAt(at[i].x, at[i].z));
  climbOverSelf();
  // Bridge small gaps instead of dipping into them.
  soft.set(height);
  for (let i = 1; i < count - 1; i++) height[i] = lerp(Math.max(soft[i - 1], soft[i], soft[i + 1]), soft[i], grip[i]);
  bridgeEdges();
  soften(height, 4);
  const k = ease(SETTLING, dt);
  for (let i = 0; i < count; i++) {
    const was = settled.height[i];
    // On the prey, follow it exactly.
    settled.height[i] = Number.isNaN(was) ? height[i] : lerp(was, height[i], Math.max(k, grip[i]));
    at[i].y = settled.height[i];
  }
  body.settle();
  for (let i = 0; i < count; i++) {
    const [left, right] = [heightBeside(i, -1), heightBeside(i, 1)];
    settled.tilt[i] += (clamp((right - left) / (2 * HALF_WIDTH), -0.45, 0.45) * 0.8 - settled.tilt[i]) * k;
    const tilt = settled.tilt[i];
    edge.copy(UP).addScaledVector(side[i], -tilt).normalize();
    up[i].lerp(edge, 1 - grip[i]).normalize();
    const onGround = 1 - grip[i];
    drape.left[i] = clamp(left - at[i].y + tilt * HALF_WIDTH, -0.07, 0.05) * onGround;
    drape.right[i] = clamp(right - at[i].y - tilt * HALF_WIDTH, -0.07, 0.05) * onGround;
  }
  soften(drape.left, 3);
  soften(drape.right, 3);
  smoothTurns();
}

/** Rounds off kinks where the path passes between the ground and the prey. */
function smoothTurns() {
  for (let pass = 0; pass < 3; pass++)
    for (let i = 1; i < count - 1; i++) {
      up[i].multiplyScalar(2).add(up[i - 1]).add(up[i + 1]).normalize();
      at[i].multiplyScalar(2).add(at[i - 1]).add(at[i + 1]).multiplyScalar(0.25);
    }
}

/* ---------- the raised front ---------- */

/** Nodes that can leave the ground. */
const FRONT = Math.round(1.15 / step);

function raiseFront(time: number) {
  const searching = now.search * (0.75 + 0.25 * Math.sin(time * 0.83));
  const lift = 0.018 + 0.05 * now.scent + 0.2 * searching;
  const swing = 0.035 + 0.05 * now.scent + 0.3 * now.search;
  for (let i = 0; i < FRONT; i++) {
    const f = 1 - i / FRONT;
    // Up from the ground, then level, so the head looks ahead and dips to taste the soil.
    const rise = lift * smooth(f * 1.35) + 0.035 * now.search * Math.sin(time * 2.1) * f ** 5;
    // Each part lags behind the one in front, so the swing travels like a whip.
    const lag = (1 - f) * 1.3;
    const sway = swing * f * f * Math.sin(now.beat - lag) + 0.25 * swing * f ** 4 * Math.sin(now.beat * 2.3 - lag * 2);
    const free = 1 - 0.7 * grip[i];
    at[i].addScaledVector(up[i], rise * free).addScaledVector(side[i], sway * free);
    const down = 1 - smooth(rise / 0.05);
    drape.left[i] *= down;
    drape.right[i] *= down;
  }
}

/** Nodes under the head and neck. The head is too broad to fold as tightly as the body can. */
const STIFF = Math.round(0.62 / step);
/** Most it can bend at each node: on the ground, and more when curling round the prey. */
const MOST_BEND = { flat: 0.17, curled: 0.34 };
const [way, wanted, heading] = [V3(), V3(), V3()];

/** Limits how sharply the front end can bend or twist, working forwards from the shoulders. */
function stiffenHead() {
  way.subVectors(at[STIFF - 1], at[STIFF]).normalize();
  wanted.copy(at[STIFF - 1]);
  for (let i = STIFF - 2; i >= 0; i--) {
    // `wanted` is where this node's neighbour was before it moved.
    heading.subVectors(at[i], wanted);
    const length = heading.length();
    heading.normalize();
    wanted.copy(at[i]);
    const angle = way.angleTo(heading);
    const most = lerp(MOST_BEND.flat, MOST_BEND.curled, grip[i]);
    if (angle > most) heading.lerpVectors(way, heading, most / angle).normalize();
    way.copy(heading);
    at[i].copy(at[i + 1]).addScaledVector(way, length);
    up[i].lerp(up[i + 1], 0.65 - 0.4 * grip[i]).normalize();
  }
  liftHead();
}

const lifted = new Float32Array(STIFF);
/** Straightening can push the head into the ground. Raises it as a whole, so it does not crease over every crumb. */
function liftHead() {
  for (let i = 0; i < STIFF; i++) lifted[i] = Math.max(0, spanAt(at[i].x, at[i].z) - at[i].y);
  for (let i = 0; i < STIFF; i++) {
    let lift = 0;
    for (let j = 0; j < STIFF; j++) lift = Math.max(lift, lifted[j] * bell(i - j, 5));
    at[i].y += lift;
  }
}

/* ---------- keeping out of the prey ---------- */

/** The prey's soft skin gives this much where the sole grips it. */
const GIVE = 0.008;
const pushes = Array.from({ length: count }, () => V3());
const [sample, out] = [V3(), V3()];
/** Where each part would be if the prey were not there, and how far it has been eased aside. */
const wanting = Array.from({ length: count }, () => V3());
const pushed = Array.from({ length: count }, () => V3());
const YIELDING = 24;
/** Keeps the body out of the prey, easing each part aside so that touching it never makes the body jump. */
function stayOutside(prey: Track, dt: number) {
  at.forEach((p, i) => wanting[i].copy(p));
  pushOut(prey);
  const k = ease(YIELDING, dt);
  for (let i = 0; i < count; i++) {
    pushed[i].lerp(out.subVectors(at[i], wanting[i]), k);
    at[i].addVectors(wanting[i], pushed[i]);
  }
  body.settle();
}

/** Moves every part that would be inside the prey to its surface, taking neighbouring parts along so that nothing creases. */
function pushOut(prey: Track) {
  for (let pass = 0; pass < 4; pass++) {
    let touching = false;
    for (let i = 0; i < count; i++) {
      pushes[i].set(0, 0, 0);
      // Most of the body is nowhere near.
      if (prey.depthAt(at[i], out) < -halfWidth(i) - thickness(i) - step) continue;
      let deepest = GIVE;
      for (const across of [-1, -0.5, 0, 0.5, 1])
        for (const high of [0, 1]) {
          sample.copy(at[i]).addScaledVector(side[i], across * halfWidth(i)).addScaledVector(up[i], high * thickness(i) * (1 - 0.8 * across * across));
          const depth = prey.depthAt(sample, out);
          if (depth <= deepest) continue;
          deepest = depth;
          pushes[i].copy(out).multiplyScalar(depth - GIVE);
          touching = true;
        }
    }
    if (!touching) return;
    for (let i = 0; i < count; i++) {
      out.set(0, 0, 0);
      let most = 0;
      let weights = 0;
      for (let j = Math.max(0, i - 6); j <= Math.min(count - 1, i + 6); j++) {
        const size = pushes[j].length();
        if (size === 0) continue;
        const near = bell(i - j, 3);
        most = Math.max(most, size * near);
        out.addScaledVector(pushes[j], near);
        weights += near * size;
      }
      if (weights > 0) at[i].addScaledVector(out, most / weights);
      at[i].y = Math.max(at[i].y, spanAt(at[i].x, at[i].z));
    }
    body.settle();
  }
}

/* ---------- girth ---------- */

function squeeze(time: number) {
  for (let i = 0; i < count; i++) {
    const d = i * step;
    const thin = stretch(d);
    // Swallowed food spreads out from the middle.
    const fed = 1 + (now.plump - 1) * (0.5 + 0.8 * bell(d - 2.05, 0.9));
    const gulp = 0.4 * (now.plump - 1) * Math.sin(time * 3 - Math.abs(d - 2.05) * 7) * bell(d - 2.05, 0.8);
    girth[i] = (fed + gulp) * (1 - 0.9 * thin) * (1 - 0.2 * grip[i]);
    heft[i] = (fed + gulp) * (1 - 0.7 * thin) * (1 + 0.1 * grip[i]);
  }
}

export function poseHammerhead(dt: number, time: number, track: Track) {
  const k = ease(1.8, dt);
  for (const key of ['search', 'scent', 'speed', 'plump'] as const) now[key] += (intent[key] - now[key]) * k;
  // Added up a little at a time: multiplying the clock by a changing rate would make them leap.
  now.wave += dt * (0.7 + 9 * now.speed);
  now.beat += dt * lerp(1.7, 1.15, now.search);
  for (const p of prints) if (p.s !== null) p.grip = track.place(p.s, p.at, p.up);
  followFootprints();
  restOnGround(dt);
  body.settle();
  raiseFront(time);
  stiffenHead();
  body.settle();
  squeeze(time);
  stayOutside(track, dt);
  body.mood.x = Math.max(now.scent, 0.6 * now.search) * (1 - grip[0]);
  body.mood.y = grip[0];
  body.upload();
}

/** Lays the animal down along a gentle curve, ending at `to` and heading along `heading`. */
export function layDown(to: THREE.Vector3, heading: number) {
  const p = to.clone();
  for (let i = 0, a = heading; i < (LENGTH * 1.3) / STRIDE; i++) {
    prints.push({ at: V3(p.x, spanAt(p.x, p.z), p.z), up: UP.clone(), s: null, grip: 0 });
    a += 0.007 * Math.cos(i * 0.02);
    p.x -= Math.cos(a) * STRIDE;
    p.z -= Math.sin(a) * STRIDE;
  }
}

/** Something crossing the body has to be this far to the side of it before it can come down again. */
const BESIDE = { near: 0.1, far: 0.3 };
/** The height of the back near (x, z), and how surely something there is over it: 0 to 1. Ignores parts wrapped round the prey. */
export function backAt(x: number, z: number) {
  let [height, over] = [0, 0];
  for (let i = 0; i < count; i++) {
    if (grip[i] > 0.01) continue;
    const gap = Math.hypot(at[i].x - x, at[i].z - z) - halfWidth(i);
    if (gap > BESIDE.far) continue;
    const sure = ramp(BESIDE.far, BESIDE.near, gap);
    height = Math.max(height, at[i].y + thickness(i));
    over = Math.max(over, sure);
  }
  return { height, over };
}
/** Sets `out` to the sideways move that would take a ball at `p` clear of the body. Ignores parts wrapped tightly round the prey. */
export function wayClear(p: THREE.Vector3, radius: number, out: THREE.Vector3) {
  out.set(0, 0, 0);
  let most = 0;
  for (let i = 0; i < count; i++) {
    const thick = thickness(i);
    if (grip[i] > 0.9 || Math.abs(p.y - at[i].y - thick / 2) > radius + thick / 2) continue;
    const [dx, dz] = [p.x - at[i].x, p.z - at[i].z];
    const gap = Math.hypot(dx, dz);
    const overlap = halfWidth(i) + radius - gap;
    if (overlap <= most) continue;
    most = overlap;
    out.set(dx, 0, dz).multiplyScalar(overlap / Math.max(gap, 1e-3));
  }
  return out;
}
/** Distance over the ground to the nearest part of the body, leaving out the first `from` nodes. */
export function distanceTo(x: number, z: number, from = 0) {
  let nearest = Infinity;
  for (let i = from; i < count; i++) nearest = Math.min(nearest, Math.hypot(at[i].x - x, at[i].z - z));
  return nearest;
}
