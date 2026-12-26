/**
 * POSE
 * Places every plate. Each one follows the path of the plate ahead and rides on the bark beneath it. As she walks, the tail
 * grips the bark while the body draws away, then lets go and catches up, so a ripple runs forward through the armour.
 */
import * as THREE from 'three';
import { heightAt } from '../log/shape';
import { headingAt, pathAt } from '../log/sites';
import { TAU, V3, bell, ease, lerp, ramp, smooth } from '../utils';
import { uPress, uScroll, uTrack } from '../world';
import { SEGMENTS, TIP } from './anatomy';
import { CYCLE, intent, stride } from './motion';
import { BONE, boneAt } from './rig';

/** Height of the rim of the armour above the bark. */
const CLEARANCE = { walking: 0.075, pressed: -0.012 };
/** Part of the cycle that the tail spends gripping. */
const GRIP = 0.6;
/** How much later each segment lets go than the one behind it, in cycles. */
const LAG = 0.055;

const pulse = (i: number) => {
  const p = stride.cycles - (TIP - i) * LAG;
  return p - Math.floor(p);
};
/** How far ahead of its place a gripping part is, `p` of the way through its cycle. While it grips, it stays put on the bark. */
const drawn = (p: number) => CYCLE * (p < GRIP ? GRIP / 2 - p : lerp(-GRIP / 2, GRIP / 2, smooth((p - GRIP) / (1 - GRIP))));
/** The legs carry the thorax steadily; the further back, the more a segment ripples. */
const looseness = SEGMENTS.map((_, i) => Math.max(0, (i - 1.5) / (TIP - 1.5)) ** 1.1);

/** Eased towards the bark, so that armour rides over bumps instead of rattling on them. */
const ride = SEGMENTS.map(() => ({ y: 0, roll: 0 }));
/** Height of the bark under the front rim of the hood. */
let nose = 0;
const NOSE_AHEAD = 0.42;
let settled = false;
/** Enough of the plates to stand for the whole body when shading the bark. */
const TRACKED = [0, 1, 2, 4, 7, 10];

function followBark(i: number, x: number, s: number, dt: number) {
  const reach = 0.64 * SEGMENTS[i].half;
  const left = 0.5 * (heightAt(x + reach, s - 0.08) + heightAt(x + reach, s + 0.08));
  const right = 0.5 * (heightAt(x - reach, s - 0.08) + heightAt(x - reach, s + 0.08));
  const middle = heightAt(x, s);
  const k = settled ? ease(7, dt) : 1;
  ride[i].y += (Math.max(middle, 0.3 * middle + 0.35 * (left + right)) - ride[i].y) * k;
  ride[i].roll += (Math.atan2(left - right, 2 * reach) - ride[i].roll) * k;
}

/** Each plate leans towards its neighbours, so that overlapping edges never cut through each other. */
function flowing() {
  let line = ride.map(({ y, roll }) => ({ y, roll }));
  for (let pass = 0; pass < 3; pass++)
    line = line.map(({ y, roll }, i) => {
      const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(TIP, i + 1)]];
      return { y: (a.y + 2 * y + b.y) / 4, roll: (a.roll + 2 * roll + b.roll) / 4 };
    });
  return line;
}

const turn = new THREE.Euler(0, 0, 0, 'YXZ');
const quaternion = new THREE.Quaternion();
const position = V3();
const scale = V3();

export function poseBody(dt: number, t: number, lookYaw: number) {
  // She drops at once, and rises slowly.
  uPress.value += ((intent.clamp ? 1 : 0) - uPress.value) * ease(intent.clamp ? 9 : 1.6, dt);
  const press = uPress.value;
  const effort = ramp(0, 0.12, intent.speed);
  const places = SEGMENTS.map((segment, i) => {
    const p = pulse(i);
    const slide = looseness[i] * drawn(p) * (1 - 0.4 * press);
    const s = uScroll.value + segment.z * (1 - 0.03 * press) + slide;
    followBark(i, pathAt(s), s, dt);
    return { s, p };
  });
  const front = places[0].s + NOSE_AHEAD;
  nose += (heightAt(pathAt(front), front) - nose) * (settled ? ease(7, dt) : 1);
  settled = true;
  const line = flowing();

  SEGMENTS.forEach((_, i) => {
    const { s, p } = places[i];
    const [ahead, behind] = [Math.max(0, i - 1), Math.min(TIP, i + 1)];
    let slope = (line[ahead].y - line[behind].y) / Math.max(0.1, places[ahead].s - places[behind].s);
    // Pressing down, the hood tips until its front rim meets the bark.
    if (i === 0) slope = lerp(slope, (nose - line[0].y) / NOSE_AHEAD, lerp(0.2, 0.9, press));
    /** Rises as a segment is let go and hauled forward. */
    const haul = p > GRIP ? Math.sin((Math.PI * (p - GRIP)) / (1 - GRIP)) * looseness[i] : 0;
    const beat = TAU * (stride.cycles - i * 0.07);
    const breath = Math.sin(t * 1.5 - i * 0.45);
    // A shiver as she drops.
    const shiver = 0.004 * bell(press - 0.6, 0.3) * Math.sin(t * 47 + i);
    turn.set(
      -Math.atan(slope) - (0.05 * haul + 0.012 * breath) * (1 - press),
      headingAt(s) + (i === 0 ? 0.22 : i === 1 ? 0.08 : 0) * lookYaw,
      line[i].roll + 0.022 * Math.sin(beat) * effort * (1 - press),
    );
    const rise = lerp(CLEARANCE.walking, CLEARANCE.pressed, press) + (0.02 * haul + 0.006 * Math.cos(2 * beat) * effort + 0.003 * breath) * (1 - press);
    position.set(pathAt(s) + 0.012 * Math.sin(beat) * effort, line[i].y + rise + shiver, s - uScroll.value);
    scale.set(1 + 0.03 * press, 1 - 0.14 * press + 0.012 * breath, 1);
    boneAt(BONE.segment(i)).compose(position, quaternion.setFromEuler(turn), scale);
  });
  TRACKED.forEach((i, k) => {
    const { s } = places[i];
    uTrack.value[k].set(pathAt(s), s - uScroll.value, SEGMENTS[i].half * 0.8);
  });
}
