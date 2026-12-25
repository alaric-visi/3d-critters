/**
 * PRELUDE
 */
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};
let seed = 271828;
export const rnd = () => ((seed = (seed * 16807) % 2147483647), (seed - 1) / 2147483646);
export const rr = (a: number, b: number) => a + (b - a) * rnd();
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const UP = V3(0, 1, 0),
  DS = THREE.DoubleSide;
export const lin = (h: number | string) => new THREE.Color(h).convertSRGBToLinear();
