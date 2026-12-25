/** The curve everything else hangs from. `t` runs from 0 at the head to 1 at the tip of the tail. */
import * as THREE from 'three';
import { bell, clamp, lerp, smooth, UP, V3 } from '../utils';
import { pose } from './pose';
import { addChain, setFrame } from './rig';

export const LENGTH = 8.4;
const STEPS = 96;
/** Where the shoulders sit. */
const ORIGIN_T = 0.3;
export const spineChain = addChain(STEPS + 1);

const list = () => Array.from({ length: STEPS + 1 }, () => V3());
const [places, tangents, sides, ups] = [list(), list(), list(), list()];
const radii = new Float32Array(STEPS + 1);

export function radiusAt(t: number) {
  const bulk = 0.24 + 0.44 * bell(t - 0.34, 0.17);
  const neck = t < 0.05 ? 0.75 + 0.25 * smooth(t / 0.05) : 1;
  const taper = t < 0.52 ? 1 : Math.pow(Math.max(0, 1 - (t - 0.52) / 0.48), 0.95);
  return Math.max(0.03, bulk * neck * taper);
}

const over = (x: number) => Math.max(0, x);

/** Long and level, with a travelling wave; tail and neck swing with turns. */
function flyingCurve(t: number, time: number, z: number, out: THREE.Vector3) {
  const x =
    pose.undulation * Math.sin(time * 2.2 - t * 6.5) * (0.03 + 0.55 * t * t) -
    pose.turn * 1.6 * over(t - 0.3) ** 2 +
    pose.turn * 0.7 * over(0.3 - t) ** 2;
  const y = 0.3 * bell(t - 0.05, 0.13) - 0.35 * over(t - 0.55) ** 2 + 0.1 * Math.sin(time * 1.6 - t * 5) * t - pose.climb * 0.6 * over(t - 0.4) ** 2;
  return out.set(x, y, z);
}
/** Neck raised in an S, back sloping to the hips, tail draped over the rim. */
function perchedCurve(t: number, time: number, z: number, out: THREE.Vector3) {
  const drop = pose.crouch * (t > 0.25 && t < 0.55 ? 1 : 0.6);
  if (t < ORIGIN_T) {
    const s = (ORIGIN_T - t) / ORIGIN_T;
    const arch = 0.25 * Math.sin(s * Math.PI);
    return out.set(0, (2.1 + pose.neckLift) * Math.pow(Math.sin((s * Math.PI) / 2), 1.3) - arch - drop, z * (1 - 0.42 * s) + arch);
  }
  if (t < 0.52) return out.set(0, (-0.38 * (t - ORIGIN_T)) / 0.22 - drop, z);
  const d = (t - 0.52) / 0.48;
  const x = 1.5 * Math.sin(d * 2.3) * d + pose.tailSway * 0.4 * Math.sin(time * 0.9 + d * 3) * d;
  return out.set(x, -0.38 - 4.6 * Math.pow(d, 1.45) - drop, z * (1 - 0.32 * d));
}

const perched = V3();
function place(t: number, time: number, out: THREE.Vector3) {
  const z = (ORIGIN_T - t) * LENGTH;
  return flyingCurve(t, time, z, out).lerp(perchedCurve(t, time, z, perched), pose.perched);
}

export function poseSpine(time: number) {
  const breathAt = (t: number) => 1 + pose.breath * 0.04 * bell(t - 0.34, 0.12);
  for (let i = 0; i <= STEPS; i++) {
    place(i / STEPS, time, places[i]);
    radii[i] = radiusAt(i / STEPS) * breathAt(i / STEPS);
  }
  for (let i = 0; i <= STEPS; i++) tangents[i].subVectors(places[Math.max(0, i - 1)], places[Math.min(STEPS, i + 1)]).normalize();
  // Carry "up" outwards from the shoulders a step at a time, so the body never twists over.
  const start = Math.round(ORIGIN_T * STEPS);
  const carry = (i: number, from: THREE.Vector3) => ups[i].copy(from).addScaledVector(tangents[i], -from.dot(tangents[i])).normalize();
  carry(start, UP);
  for (let i = start - 1; i >= 0; i--) carry(i, ups[i + 1]);
  for (let i = start + 1; i <= STEPS; i++) carry(i, ups[i - 1]);
  for (let i = 0; i <= STEPS; i++) {
    sides[i].crossVectors(ups[i], tangents[i]).normalize();
    setFrame(spineChain.first + i, places[i], sides[i], ups[i], breathAt(i / STEPS));
  }
}

interface Station {
  at: THREE.Vector3;
  /** Towards the head. */
  ahead: THREE.Vector3;
  side: THREE.Vector3;
  up: THREE.Vector3;
  radius: number;
}
/** The body's position, directions and radius at `t`. */
export function stationAt(t: number): Station {
  const i = clamp(t * STEPS, 0, STEPS);
  const a = Math.floor(Math.min(i, STEPS - 1));
  const f = i - a;
  const between = (v: THREE.Vector3[]) => V3().lerpVectors(v[a], v[a + 1], f);
  return {
    at: between(places),
    ahead: between(tangents).normalize(),
    side: between(sides).normalize(),
    up: between(ups).normalize(),
    radius: lerp(radii[a], radii[a + 1], f),
  };
}
