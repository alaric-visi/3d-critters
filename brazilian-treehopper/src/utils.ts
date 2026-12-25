/** Maths helpers and seeded random streams. */
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const GOLD = Math.PI * (3 - Math.sqrt(5));
export const UP = new THREE.Vector3(0, 1, 0);
export const SIDES = [-1, 1] as const;

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
/** 0 below `a`, 1 above `b`, eased between. */
export const ramp = (a: number, b: number, x: number) => smooth((x - a) / (b - a));
export const bell = (x: number, width: number) => Math.exp(-((x / width) ** 2));
/** Fraction of the way to a target after `dt` seconds, independent of frame rate. */
export const ease = (rate: number, dt: number) => 1 - Math.exp(-dt * rate);

export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Rng {
  /** Uniform in 0..1. */
  rnd(): number;
  /** Uniform between two values. */
  rr(a: number, b: number): number;
  /** Random unit vector. */
  dir(): THREE.Vector3;
}

/** Each module owns a stream, so changing one part of the scene never reshuffles another. */
export function makeRng(seed: number): Rng {
  let state = seed;
  const rnd = () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
  const rr = (a: number, b: number) => a + (b - a) * rnd();
  const dir = () => {
    const y = rr(-1, 1);
    const a = rnd() * TAU;
    const r = Math.sqrt(1 - y * y);
    return V3(Math.cos(a) * r, y, Math.sin(a) * r);
  };
  return { rnd, rr, dir };
}
