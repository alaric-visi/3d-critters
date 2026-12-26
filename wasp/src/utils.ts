/** Maths helpers and seeded random streams. */
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const UP = new THREE.Vector3(0, 1, 0);

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
/** 0 at `a`, 1 at `b`, eased between and held beyond. */
export const ramp = (a: number, b: number, x: number) => smooth((x - a) / (b - a));
/** Remainder that is never negative, for things that repeat. */
export const mod = (x: number, n: number) => ((x % n) + n) % n;
export const bell = (x: number, width: number) => Math.exp(-((x / width) ** 2));
/** Fraction of the way to a target after `dt` seconds, independent of frame rate. */
export const ease = (rate: number, dt: number) => 1 - Math.exp(-dt * rate);
/** A number, or a list of them, written the way shaders need. */
export const glsl = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
export const glslVec = (v: readonly number[]) => `vec${v.length}(${v.map(glsl).join()})`;

export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export type Rgb = readonly [r: number, g: number, b: number];
/** A display colour, as the amounts of light that shaders work with. */
export const light = (hex: number): Rgb => new THREE.Color(hex).convertSRGBToLinear().toArray() as unknown as Rgb;
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

interface Rng {
  /** Uniform in 0..1. */
  rnd(): number;
  /** Uniform between two values. */
  rr(a: number, b: number): number;
  pick<T>(from: readonly T[]): T;
}

/** Each module owns a stream, so changing one part of the scene never reshuffles another. */
export function makeRng(seed: number): Rng {
  let state = seed;
  const rnd = () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
  return { rnd, rr: (a, b) => a + (b - a) * rnd(), pick: (from) => from[Math.floor(rnd() * from.length)] };
}
