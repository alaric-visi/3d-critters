/** Two pairs of wings, right side: veined, banded, with an eye spot each and a fringe of long scales. Lying along +X. */
import { mixPaint, plain } from '../finish';
import { Part, grid } from '../geometry';
import type { Hair } from '../hair';
import { fbm } from '../noise';
import type { Limb } from '../skin';
import { V3, bell, lerp, makeRng, ramp } from '../utils';

const { rnd, rr } = makeRng(8118);

interface WingPlan {
  span: number;
  /** Front and back edge at a fraction of the span. */
  lead: (u: number) => number;
  trail: (u: number) => number;
  /** Middle of the eye spot, along and across. */
  eye: readonly [along: number, across: number];
}
const FORE: WingPlan = {
  span: 0.78,
  lead: (u) => 0.08 + 0.09 * Math.sin(Math.PI * 0.75 * u) - 0.12 * u ** 3,
  trail: (u) => -0.12 - 0.2 * ramp(0, 0.8, u) + 0.33 * u ** 7,
  eye: [0.6, 0.38],
};
const HIND: WingPlan = {
  span: 0.52,
  lead: (u) => 0.05 - 0.07 * u - 0.06 * u ** 4,
  trail: (u) => -0.2 - 0.2 * Math.sin(Math.PI * 0.8 * u ** 0.75) + 0.24 * u ** 5,
  eye: [0.6, 0.5],
};
const COLOUR = { brown: plain(0x7d6448), pale: plain(0xc9b490), deep: plain(0x3a2a1c), rust: plain(0xa8633a), blue: plain(0x5a6f96) };
const dust = fbm(40, 30, 3, 91);
const VEINS = 7;

function wing({ span, lead, trail, eye }: WingPlan): Limb {
  /** Veins fan out from the root. */
  const vein = (u: number, v: number) => bell(((v * VEINS + 0.5) % 1) - 0.5, 0.07 / (0.3 + u)) * ramp(0, 0.1, u) * ramp(1, 0.9, u);
  const g = grid(54, 34, (u, v) => {
    const chord = lead(u) - trail(u);
    return V3(span * u, 0.007 * vein(u, v) + 0.035 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) - 0.04 * u * u, lerp(lead(u), trail(u), v) + 0.012 * Math.sin(v * 40) * ramp(0.85, 1, u) * chord);
  });
  const part = new Part({ rough: 0.85, relief: 0.2 });
  part.add(g, (_p, _n, { x: u, y: v }) => {
    const grain = dust(u, v);
    const wave = u + 0.05 * Math.sin(v * 9) + 0.05 * (grain - 0.5);
    const bands = Math.max(bell(wave - 0.3, 0.022), bell(wave - 0.46, 0.016), bell(wave - 0.8, 0.02));
    const far = Math.hypot((u - eye[0]) * span, (v - eye[1]) * 0.36);
    let tone = mixPaint(COLOUR.brown, COLOUR.pale, 0.8 * bell(wave - 0.7, 0.07) + 0.35 * ramp(0.4, 0.8, grain));
    tone = mixPaint(tone, COLOUR.rust, 0.55 * bell(wave - 0.38, 0.06));
    tone = mixPaint(tone, COLOUR.deep, Math.max(0.85 * bands, 0.6 * ramp(0.93, 1, u)));
    tone = mixPaint(tone, COLOUR.deep, ramp(0.062, 0.054, far));
    tone = mixPaint(tone, COLOUR.pale, ramp(0.048, 0.042, far));
    tone = mixPaint(tone, COLOUR.blue, ramp(0.034, 0.028, far));
    tone = mixPaint(tone, COLOUR.deep, ramp(0.018, 0.012, far));
    return { ...mixPaint(tone, COLOUR.deep, 0.35 * vein(u, v)), open: 0.75 + 0.25 * ramp(0, 0.3, u) };
  });
  const fringe = Array.from({ length: 150 }, (): Hair => {
    // Along the back and outer edge.
    const u = rr(0.12, 0.99);
    return { root: V3(span * u, -0.04 * u * u, trail(u)), out: V3(0, 1, 0), dir: V3(0.6 * u, rr(-0.15, 0.15), -1), length: rr(0.025, 0.05), radius: 0.0035, colour: rnd() < 0.5 ? COLOUR.pale : COLOUR.brown };
  });
  return { shape: part.geometry(), hairs: fringe };
}
export const [foreWing, hindWing] = [wing(FORE), wing(HIND)];
