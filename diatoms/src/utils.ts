/** Maths helpers and seeded random streams. */
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const UP: Readonly<THREE.Vector3> = V3(0, 1, 0);
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
/** 0 at `a`, 1 at `b`, eased between and held beyond. */
export const ramp = (a: number, b: number, x: number) => smooth((x - a) / (b - a));
/** Fraction of the way to a target after `dt` seconds, independent of frame rate. */
export const ease = (rate: number, dt: number) => 1 - Math.exp(-dt * rate);
/** Results of calling `make` for 0 to `count` - 1. */
export const times = <T>(count: number, make: (i: number) => T) => Array.from({ length: count }, (_, i) => make(i));
/** Point on a circle around the vertical. */
export const around = (angle: number, radius: number, y = 0) => V3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
/** A colour given as displayed, turned into the linear one that shaders work with. */
export const linear = (hex: number) => new THREE.Color(hex).convertSRGBToLinear();
/** Names the options that are on, as the switches a shader is compiled with. */
export const switches = (options: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(options).flatMap(([name, on]) => (on ? [[name, '']] : [])));

export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Rng {
  /** Uniform in 0..1. */
  rnd(): number;
  /** Uniform between two values. */
  rr(a: number, b: number): number;
  /** Random unit vector. */
  dir(): THREE.Vector3;
  pick<T>(from: readonly T[]): T;
}

/** Each module owns a stream, so editing one part of the scene never reshuffles another. */
export function makeRng(seed: number): Rng {
  let state = seed;
  const rnd = () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
  const rr = (a: number, b: number) => a + (b - a) * rnd();
  return {
    rnd,
    rr,
    dir: () => {
      const y = rr(-1, 1);
      return around(rnd() * TAU, Math.sqrt(1 - y * y), y);
    },
    pick: (from) => from[Math.floor(rnd() * from.length)],
  };
}
