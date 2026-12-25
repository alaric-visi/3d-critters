/** The abdomen: broad shoulders, a leaf-shaped pattern with a white cross, rows of small pits, and spinnerets at the end. */
import * as THREE from 'three';
import { bleach, dim, mixPaint } from '../finish';
import { Part, aim, ball, capped, grid, group, scatter, sweep } from '../geometry';
import type { Hair } from '../hair';
import { cells, fbm } from '../noise';
import { SIDES, TAU, V3, bell, lerp, makeRng, ramp } from '../utils';
import { COLOURS, body, skin } from './rig';

const rng = makeRng(5566);
const { rnd, rr } = rng;

/** It hinges at the waist and swells back along -Z. */
export const abdomen = group(body, V3(0, 0.06, -0.5));
const LENGTH = 1.62;
const FRONT = 0.2;
const RINGS = 184;
const COLUMNS = 232;

const speckle = cells(38, 82, 11);
const ragged = fbm(60, 110, 2, 13);
const mottle = fbm(7, 9, 3, 12);

/** Half height, half width and the height of the middle, at a fraction from front to back. */
function slice(t: number) {
  const round = Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - t / 0.3) ** 2)) * Math.max(0, 1 - Math.max(0, (t - 0.34) / 0.66) ** 2.1) ** 0.62;
  return { tall: 0.5 * round, wide: 0.54 * round * (1 + 0.05 * bell(t - 0.3, 0.12)), y: 0.2 - 0.17 * ramp(0.35, 1, t) - 0.05 * ramp(0.3, 0, t) };
}

/** Pairs of pits where muscles are fixed inside: fraction along, angle from the top. */
const PITS = [
  [0.24, 0.3],
  [0.38, 0.26],
  [0.5, 0.25],
  [0.62, 0.26],
] as const;
/** How far a point is from a place on the back, in units of length. */
const off = (t: number, side: number, at: number, angle: number) => Math.hypot((t - at) * LENGTH, (side - angle) * slice(at).wide);
const pits = (t: number, side: number) => PITS.reduce((sum, [at, angle]) => sum + bell(off(t, side, at, angle), 0.02), 0);

/** Half the width of the leaf, as an angle, with scalloped edges. */
const leafEdge = (t: number) => (0.98 - 0.62 * ramp(0.2, 0.95, t)) * (1 + 0.13 * Math.abs(Math.sin(t * Math.PI * 5.5)) - 0.09) * ramp(0.05, 0.2, t);
/** The white cross and the spots trailing behind it. */
function cross(t: number, side: number) {
  const dash = (at: number, angle: number, long: number, broad: number) => ramp(1.15, 0.85, Math.hypot(((t - at) * LENGTH) / long, ((side - angle) * slice(at).wide) / broad));
  return Math.max(
    dash(0.2, 0, 0.085, 0.03),
    dash(0.315, 0, 0.055, 0.032),
    dash(0.26, 0.13, 0.026, 0.045),
    dash(0.262, 0.31, 0.022, 0.034),
    dash(0.4, 0, 0.032, 0.02),
    dash(0.47, 0, 0.026, 0.017),
    dash(0.54, 0.1, 0.017, 0.024),
    dash(0.63, 0.1, 0.014, 0.021),
    dash(0.72, 0.09, 0.012, 0.018),
  );
}

function coloured(t: number, angle: number) {
  const side = Math.abs(angle);
  const u = angle / TAU + 0.5;
  const edge = leafEdge(t) + 0.05 * (ragged(t, u) - 0.5);
  const inside = ramp(edge + 0.03, edge - 0.03, side);
  const outline = bell(side - edge, 0.045) * ramp(0.05, 0.14, t);
  const halo = bell(side - edge - 0.13, 0.06) * ramp(0.05, 0.14, t);
  // Small pale flecks, like grains under the skin, crowding towards the shoulders.
  const fleck = ramp(0.36, 0.22, speckle.near(t, u) + 0.16 * (ragged(t, u) - 0.5)) * ramp(0.4, 0.62, mottle(t, u));
  // Chevrons cross the leaf between the scallops.
  const chevron = bell(((t * 5.5 + 0.35 * side + 0.5) % 1) - 0.5, 0.13) * ramp(0.3, 0.42, t);
  const streak = ramp(0.45, 0.7, mottle(t * 0.6 + side * 0.25, u * 2)) * ramp(1.0, 1.5, side);
  let tone = mixPaint(COLOURS.abdomen, COLOURS.flank, ramp(0.9, 1.6, side));
  tone = mixPaint(tone, COLOURS.folium, 0.6 * streak);
  tone = bleach(tone, 0.4 * fleck + 0.3 * halo);
  const leaf = bleach(mixPaint(COLOURS.folium, COLOURS.abdomen, 0.6 * chevron), 0.22 * fleck);
  tone = mixPaint(tone, leaf, inside);
  tone = mixPaint(tone, COLOURS.foliumEdge, 0.9 * outline);
  tone = mixPaint(tone, COLOURS.belly, ramp(2.05, 2.35, side));
  // Two pale commas under the belly.
  tone = bleach(tone, 0.7 * bell(side - 2.72, 0.07) * ramp(0.4, 0.48, t) * ramp(0.75, 0.65, t));
  return bleach(tone, 0.85 * cross(t, side));
}

const part = new Part({ rough: 0.52, coat: 0.3, relief: 0.4 });
/** Finds the fraction along and the angle from the top again. */
function placed({ x, y, z }: THREE.Vector3) {
  const t = (FRONT - z) / LENGTH;
  const { tall, wide, y: middle } = slice(t);
  return { t, angle: Math.atan2(x / Math.max(wide, 1e-4), (y - middle) / Math.max(tall, 1e-4)) };
}
/** How far the skin stands out from a plain egg. */
function swollen(t: number, angle: number) {
  const side = Math.abs(angle);
  const shoulder = 0.12 * bell(off(t, side, 0.25, 0.82), 0.13);
  const folds = 0.005 * Math.sin(t * 95) * ramp(0.5, 0.85, t) * ramp(0.4, 1.2, side);
  const flecks = 0.006 * ramp(0.4, 0.1, speckle.near(t, angle / TAU + 0.5));
  return 1 + shoulder + folds + flecks - 0.055 * pits(t, side) - 0.012 * bell(side, 0.05) * ramp(0.1, 0.3, t) * ramp(0.95, 0.8, t);
}
const sack = grid(
  RINGS,
  COLUMNS,
  (t, v) => {
    // Columns crowd together along the top, where the pattern is.
    const turn = (0.5 - v) * TAU;
    const angle = turn - 0.45 * Math.sin(turn);
    const { tall, wide, y } = slice(t);
    const k = swollen(t, angle);
    return V3(wide * k * Math.sin(angle), y + tall * k * Math.cos(angle), FRONT - LENGTH * t);
  },
  { closed: true },
);
part.add(sack, (p) => {
  const { t, angle } = placed(p);
  const pit = Math.min(1, pits(t, Math.abs(angle)));
  return { ...dim(coloured(t, angle), 1 - 0.7 * pit), open: (1 - 0.6 * pit) * lerp(0.35, 1, ramp(2.6, 1.2, Math.abs(angle))) * lerp(0.45, 1, ramp(0.02, 0.13, t)), coat: 0.3 - 0.15 * cross(t, Math.abs(angle)) };
});

const fur = scatter(sack, 3000, rng).map(({ point, normal }): Hair => {
  const long = rnd() < 0.1;
  const { t, angle } = placed(point);
  const dark = Math.abs(angle) < leafEdge(t);
  return {
    root: point,
    out: normal,
    dir: normal.clone().multiplyScalar(long ? 1.1 : rr(0.35, 0.7)).add(V3(0, 0, -0.8)),
    length: long ? rr(0.08, 0.14) : rr(0.03, 0.06),
    radius: long ? 0.0018 : 0.0014,
    colour: dark && rnd() < 0.55 ? COLOURS.hairDark : COLOURS.hair,
  };
});

/* ---------- spinnerets ---------- */

/** Where silk leaves the body. */
export const SPIGOT = V3(0, -0.16, -1.4);
const NOZZLES = [
  { at: V3(0.052, 0.02, 0.0), dir: V3(0.12, -0.75, -0.7), length: 0.15, thick: 0.04 },
  { at: V3(0.045, 0.045, -0.055), dir: V3(0.1, -0.35, -1), length: 0.14, thick: 0.035 },
  { at: V3(0.02, 0.03, -0.03), dir: V3(0.05, -0.6, -0.8), length: 0.1, thick: 0.02 },
];
part.add(ball(0.12, 0.09, 0.12, 14, 24), { ...dim(COLOURS.belly, 1.3), open: 0.6 }, SPIGOT.clone().add(V3(0, 0.075, 0.03)));
SIDES.forEach((s) =>
  NOZZLES.forEach(({ at, dir, length, thick }) => {
    const out = V3(s * dir.x, dir.y, dir.z).normalize();
    const from = SPIGOT.clone().add(V3(s * at.x, at.y + 0.03, at.z));
    part.add(sweep(new THREE.LineCurve3(V3(), V3(0, 0, length)), capped((t) => thick * (1 - 0.35 * t) * (1 - 0.14 * bell(t - 0.55, 0.05)), 0.05, 0.2), { rings: 16, sides: 16 }), ({ z }) => ({ ...mixPaint(COLOURS.band, COLOURS.membrane, ramp(0.5, 0.95, z / length)), open: 0.8 }), aim(from, out));
    for (let k = 0; k < 16; k++) {
      const spread = V3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).multiplyScalar(0.4);
      fur.push({ root: from.clone().addScaledVector(out, length * rr(0.4, 0.97)).addScaledVector(spread, thick), out: spread.clone().normalize(), dir: out.clone().add(spread), length: rr(0.03, 0.05), radius: 0.0015, colour: COLOURS.hair });
    }
  }),
);
skin.attach({ shape: part.geometry(), hairs: fur }, abdomen);
