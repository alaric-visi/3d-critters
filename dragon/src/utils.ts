/** Maths helpers and seeded random streams. */
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const DEG = TAU / 360;
export const SIDES = [-1, 1] as const;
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
export const bell = (x: number, width: number) => Math.exp(-((x / width) ** 2));
/** Degrees above the horizontal of a direction `a` round a circle, the same on both sides. */
export const elevation = (a: number) => Math.asin(clamp(Math.sin(a), -1, 1)) / DEG;
/** Fraction of the way to a target after `dt` seconds, independent of frame rate. */
export const ease = (rate: number, dt: number) => 1 - Math.exp(-dt * rate);

/** Smooth curve through `[x, y]` points, held flat past the ends. */
export function profile(...points: (readonly [x: number, y: number])[]) {
  const last = points.length - 1;
  const slope = points.map((_, i) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(last, i + 1)]];
    return (b[1] - a[1]) / (b[0] - a[0]);
  });
  return (x: number) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[last][0]) return points[last][1];
    let i = 0;
    while (x > points[i + 1][0]) i++;
    const [[x0, y0], [x1, y1]] = [points[i], points[i + 1]];
    const width = x1 - x0;
    const s = (x - x0) / width;
    const [s2, s3] = [s * s, s * s * s];
    return (
      (2 * s3 - 3 * s2 + 1) * y0 + (s3 - 2 * s2 + s) * width * slope[i] + (3 * s2 - 2 * s3) * y1 + (s3 - s2) * width * slope[i + 1]
    );
  };
}

export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A repeatable stream of random numbers. Each module makes its own, so editing one never reshuffles another. */
export function makeRng(seed: number) {
  let state = seed;
  const rnd = () => ((state = (state * 16807) % 2147483647), (state - 1) / 2147483646);
  return { rnd, rr: (a: number, b: number) => lerp(a, b, rnd()) };
}
export type Rng = ReturnType<typeof makeRng>;
