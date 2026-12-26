/**
 * SHAPE OF THE WOOD
 * One height map for everything: the wood's surface and shading, where feet land, and where lichen grows. Boards are round-
 * cornered beams; a place on one is given as `across` (round the beam from the middle of its top) and `along`.
 */
import { cells, fbm } from '../noise';
import { tiling } from '../textures';
import { TAU, V3, bell, clamp, lerp, makeRng, mod, ramp } from '../utils';

const { rnd, rr } = makeRng(4404);

export const RAIL = { half: 1.25, deep: 0.95, long: 11 };
const CORNER = 0.2;
const FLAT = RAIL.half - CORNER;
const BEND = (CORNER * Math.PI) / 2;
const SIDE = RAIL.deep - 2 * CORNER;
/** From the middle of the top, round to the middle of the bottom. */
export const HALF_ROUND = 2 * FLAT + 2 * BEND + SIDE;
const ROUND = 2 * HALF_ROUND;

/** A point on the smooth outline of a beam, and the way out from it. */
export function outline(across: number) {
  const side = Math.sign(across) || 1;
  let left = Math.abs(across);
  const at = (x: number, y: number, turn: number) => ({ x: side * x, y, nx: side * Math.sin(turn), ny: Math.cos(turn) });
  if (left < FLAT) return at(left, 0, 0);
  left -= FLAT;
  if (left < BEND) return at(FLAT + CORNER * Math.sin(left / CORNER), CORNER * (Math.cos(left / CORNER) - 1), left / CORNER);
  left -= BEND;
  if (left < SIDE) return at(RAIL.half, -CORNER - left, Math.PI / 2);
  left -= SIDE;
  if (left < BEND) return at(FLAT + CORNER * Math.cos(left / CORNER), -CORNER - SIDE - CORNER * Math.sin(left / CORNER), Math.PI / 2 + left / CORNER);
  return at(FLAT - (left - BEND), -RAIL.deep, Math.PI);
}

/* ---------- height ---------- */

const WIDE = 896;
const LONG = 1280;
const height = new Float32Array(WIDE * LONG);
/** Red: grey lichen. Green: yellow lichen. Blue: knots. Alpha: rust. */
const cover = new Uint8Array(WIDE * LONG * 4);

interface Knot {
  p: number;
  s: number;
  r: number;
}
const KNOTS: Knot[] = [
  { p: 0.72, s: 1.5, r: 0.13 },
  { p: -0.62, s: -2.1, r: 0.17 },
  { p: 0.35, s: -4.2, r: 0.12 },
  { p: -0.8, s: 3.9, r: 0.14 },
  { p: 1.75, s: 0.4, r: 0.15 },
  { p: -1.7, s: -0.9, r: 0.16 },
  { p: 1.8, s: -3.4, r: 0.12 },
];
export const NAILS = [-1, 1].flatMap((end) => [-0.55, 0.55].map((p) => ({ p: p + 0.05 * end, s: end * 4.95 })));

/** Splits that open along the grain as wood dries. */
const SPLITS = Array.from({ length: 34 }, () => ({ p: rr(-HALF_ROUND, HALF_ROUND) * 0.7, s: rr(-5.4, 5.4), half: rr(0.25, 1.5), wide: rr(0.006, 0.019), deep: rr(0.03, 0.08), wave: rnd() * TAU }));
/** Lichen grows outwards in discs with lobed edges. */
const DISCS = Array.from({ length: 62 }, () => {
  const [p, s] = [rr(-2, 2), rr(-5.4, 5.4)];
  // Fewer in the middle, where she walks and scrapes.
  const busy = bell(p, 0.55);
  return { p, s, r: rr(0.05, 0.22) * (1 - 0.75 * busy), yellow: rnd() < 0.4, spin: rnd() * TAU, lobes: Math.round(rr(7, 13)) };
}).filter(({ p, s }) => KNOTS.every((k) => Math.hypot(k.p - p, k.s - s) > 0.4));

{
  const grain = fbm(96, 5, 3, 3);
  const rings = fbm(26, 3, 3, 7);
  const swell = fbm(5, 5, 3, 13);
  const wander = fbm(6, 7, 3, 17);
  const crumbs = cells(170, 290, 23);
  const pocked = fbm(18, 30, 3, 29);
  for (let j = 0, i = 0; j < LONG; j++) {
    const s = ((j + 0.5) / LONG - 0.5) * RAIL.long;
    const knots = KNOTS.filter((k) => Math.abs(k.s - s) < k.r * 7);
    const splits = SPLITS.filter((k) => Math.abs(k.s - s) < k.half);
    const discs = DISCS.filter((k) => Math.abs(k.s - s) < k.r * 1.4);
    const nails = NAILS.filter((k) => Math.abs(k.s - s) < 1.2);
    for (let k = 0; k < WIDE; k++, i++) {
      const p = ((k + 0.5) / WIDE - 0.5) * ROUND;
      const [u, v] = [k / WIDE, j / LONG];
      // The grain parts to flow round each knot.
      let [shift, eye] = [0.05 * (wander(u, v) - 0.5), 0];
      let rim = 0;
      for (const knot of knots) {
        const [dp, ds] = [p - knot.p, s - knot.s];
        shift -= Math.sign(dp) * knot.r * 0.75 * Math.exp(-Math.abs(dp) / (knot.r * 1.6)) * bell(ds, knot.r * 2.4);
        const d = Math.hypot(dp, ds * 0.72) / knot.r;
        if (d > 1.3) continue;
        eye = Math.max(eye, ramp(1, 0.85, d));
        rim += 0.012 * Math.sin(d * 24) * ramp(1, 0.8, d) - 0.03 * bell(d - 0.98, 0.07) + 0.012 * ramp(1, 0.7, d);
      }
      const q = u + shift / ROUND;
      // Soft pale wood wears away between hard dark ridges.
      const ridge = 1 - Math.abs(2 * grain(q, v) - 1);
      const band = rings(q, v);
      let h = 0.03 * (ridge - 0.5) * (1 - eye) * (0.5 + band) + 0.03 * (band - 0.5) + 0.075 * (swell(u, v) - 0.5) + rim;
      for (const split of splits) {
        const t = (s - split.s) / split.half;
        const middle = split.p - shift + 0.012 * Math.sin(s * 4 + split.wave) + 0.006 * Math.sin(s * 13 + split.wave);
        const near = Math.abs(p - middle) / (split.wide * Math.sqrt(1 - t * t));
        if (near < 1.6) h -= split.deep * Math.sqrt(1 - t * t) * ramp(1.5, 0.45, near);
      }
      let [grey, yellow] = [0, 0];
      for (const disc of discs) {
        const [dp, ds] = [p - disc.p, s - disc.s];
        const angle = Math.atan2(ds, dp) + disc.spin;
        const d = (Math.hypot(dp, ds) / disc.r) * (1 + 0.16 * Math.abs(Math.sin(angle * disc.lobes * 0.5)) - 0.1 + 0.07 * Math.sin(angle * 3 + disc.spin) + 0.75 * (pocked(u, v) - 0.5));
        if (d > 1.05) continue;
        const thick = ramp(1, 0.86, d) * (0.65 + 0.35 * ramp(0.2, 0.75, d));
        if (disc.yellow) yellow = Math.max(yellow, thick);
        else grey = Math.max(grey, thick);
      }
      const lichen = Math.max(grey, yellow);
      if (lichen > 0) h += lichen * (0.012 + 0.017 * ramp(0.65, 0.1, crumbs.near(u, v)));
      let rust = 0;
      for (const nail of nails) {
        const [dp, ds] = [p - nail.p, s - nail.s];
        rust = Math.max(rust, bell(dp + 0.03 * Math.sin(ds * 9), 0.085) * Math.exp(-Math.abs(ds) / 0.32), bell(Math.hypot(dp, ds), 0.14));
        h -= 0.012 * bell(Math.hypot(dp, ds), 0.1);
      }
      height[i] = h;
      cover.set([255 * grey, 255 * yellow, 255 * eye, 255 * rust], i * 4);
    }
  }
}
const texel = (k: number, j: number) => height[mod(j, LONG) * WIDE + mod(k, WIDE)];
/** Height of the wood above the smooth outline. */
export function reliefAt(across: number, along: number) {
  const x = (across / ROUND + 0.5) * WIDE - 0.5;
  const y = (along / RAIL.long + 0.5) * LONG - 0.5;
  const [k, j] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - k, y - j];
  return lerp(lerp(texel(k, j), texel(k + 1, j), fx), lerp(texel(k, j + 1), texel(k + 1, j + 1), fx), fy);
}

/** Height of the top of the rail in the world. */
export function heightAt(x: number, z: number) {
  const out = Math.min(Math.abs(x), RAIL.half - 0.01);
  const past = out - FLAT;
  if (past <= 0) return reliefAt(x, z);
  const turn = Math.asin(past / CORNER);
  return CORNER * (Math.cos(turn) - 1) + reliefAt(Math.sign(x) * (FLAT + turn * CORNER), z) * Math.cos(turn);
}
/** A point on the rail's surface, standing `lift` off it. */
export function onRail(across: number, along: number, lift = 0) {
  const { x, y, nx, ny } = outline(across);
  const h = reliefAt(across, along) + lift;
  return V3(x + nx * h, y + ny * h, along);
}
/** Lichen, 0 to 1, where something might be planted. */
export const crowded = (across: number, along: number) => {
  const i = mod(Math.floor((along / RAIL.long + 0.5) * LONG), LONG) * WIDE + mod(Math.floor((across / ROUND + 0.5) * WIDE), WIDE);
  return Math.max(cover[i * 4], cover[i * 4 + 1]) / 255;
};
/** Where a place falls on the maps. */
export const mapped = (across: number, along: number) => [across / ROUND + 0.5, along / RAIL.long + 0.5] as const;

/** Steepest slope the texture can hold. */
export const STEEPEST = 2.5;
/** Red and green: slope across and along. Blue: how open each point is. Alpha: depth of a split. */
function shapeMap() {
  const data = new Uint8Array(WIDE * LONG * 4);
  const pack = (slope: number) => 127.5 + 127.5 * clamp(slope / STEEPEST, -1, 1);
  const [stepX, stepY] = [(2 * ROUND) / WIDE, (2 * RAIL.long) / LONG];
  for (let j = 0, i = 0; j < LONG; j++)
    for (let k = 0; k < WIDE; k++, i++) {
      const [left, right, back, front] = [texel(k - 1, j), texel(k + 1, j), texel(k, j - 1), texel(k, j + 1)];
      // Lower than its wider surroundings means shaded.
      const around = (texel(k - 4, j) + texel(k + 4, j) + texel(k - 7, j) + texel(k + 7, j)) / 4;
      const dip = height[i] - around;
      data[i * 4] = pack((right - left) / stepX);
      data[i * 4 + 1] = pack((front - back) / stepY);
      data[i * 4 + 2] = 255 * clamp(0.8 + dip * 20, 0, 1);
      data[i * 4 + 3] = 255 * ramp(-0.012, -0.045, dip);
    }
  return tiling(data, WIDE, LONG);
}
export const SHAPE_MAP = shapeMap();
export const COVER_MAP = tiling(cover, WIDE, LONG);
