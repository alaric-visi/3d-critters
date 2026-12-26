/** Where things are on the log. Everything repeats after `PERIOD`, so the walk never ends. */
import { TAU, makeRng, mod } from '../utils';

/** Length of log before it repeats. */
export const PERIOD = 32;
export const RADIUS = 3.2;

/** The beetle's winding way: how far to the side of the top it walks, at each point along the log. */
const BENDS = [
  { waves: 2, reach: 0.3, start: 0.4 },
  { waves: 5, reach: 0.2, start: 2.1 },
  { waves: 9, reach: 0.06, start: 4 },
];
const turns = (waves: number) => (waves * TAU) / PERIOD;
export const pathAt = (s: number) => BENDS.reduce((x, b) => x + b.reach * Math.sin(turns(b.waves) * s + b.start), 0);
/** Which way the path points, as an angle from straight ahead. */
export const headingAt = (s: number) => Math.atan(BENDS.reduce((k, b) => k + b.reach * turns(b.waves) * Math.cos(turns(b.waves) * s + b.start), 0));

/** Signed distance from `a` to `b` the short way round the repeat. */
export const along = (a: number, b: number) => {
  const d = mod(b - a, PERIOD);
  return d > PERIOD / 2 ? d - PERIOD : d;
};

/** A place on the log: `turn` around it from the top, and `s` along it. */
export interface Site {
  turn: number;
  s: number;
  size: number;
}

const { rr } = makeRng(8128);

const MEALS = 5;
/** Slime mould lies on the path. */
export const SLIME: readonly Site[] = Array.from({ length: MEALS }, (_, i) => {
  const s = 5 + (i * PERIOD) / MEALS + rr(-0.6, 0.6);
  return { s, turn: pathAt(s) / RADIUS, size: rr(1.5, 1.8) };
});

const scatter = (count: number, near: number, far: number, small: number, large: number): readonly Site[] =>
  Array.from({ length: count }, (_, i) => {
    const s = ((i + rr(0.2, 0.8)) * PERIOD) / count;
    const side = i % 2 ? 1 : -1;
    return { s, turn: pathAt(s) / RADIUS + side * rr(near, far), size: rr(small, large) };
  });
/** Glowing mushrooms stand a little to the side. */
export const MYCENA = scatter(11, 0.36, 0.72, 0.8, 1.25);
/** Bracket fungi grow out of the flanks. */
export const BRACKETS = scatter(9, 0.85, 1.35, 0.8, 1.4);
