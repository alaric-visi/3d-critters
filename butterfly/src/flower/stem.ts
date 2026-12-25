/** Stem, bracts under the head, toothed leaves, and the fuzz that covers them. */
import * as THREE from 'three';
import { Part, aim, capped, grid, merge, mesh, paint, reshape, rod, scatter, sweep } from '../geometry';
import { addHair, type Hair } from '../hair';
import { surface } from '../surface';
import { leafTextures } from '../textures';
import { GOLD, TAU, V3, bell, lerp, makeRng, mixTint, ramp, tint } from '../utils';
import { STEM_CURVE, flower, plant } from './rig';

const rng = makeRng(3131);
const { rnd, rr } = rng;

const [GREEN, PALE, WINE] = [0x2f5222, 0x5d8a3c, 0x5a2436].map(tint);

/* ---------- stem ---------- */

const curve = new THREE.CatmullRomCurve3(STEM_CURVE);
/** Swells where it carries the flower. */
const stemRadius = (t: number) => 0.054 + 0.012 * t + 0.06 * bell(t, 0.02);
const stem = new Part({ rough: 0.55, coat: 0.25, glow: 0.15 });
stem.add(sweep(curve, stemRadius, { rings: 90, sides: 22, section: (a) => 1 + 0.045 * Math.cos(a * 9) }), ({ x, y, z }) => {
  // Streaked with wine red, as coneflower stems are.
  const streak = 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 9 + y * 1.5);
  return { ...mixTint(mixTint(GREEN, PALE, streak * 0.6), WINE, 0.5 * ramp(0.75, 1, Math.sin(y * 2.1 + x * 30)) * streak), open: lerp(0.35, 1, ramp(-0.35, -0.75, y)) };
});

/* ---------- bracts ---------- */

/** Pointed scales in three overlapping rings, bent back under the petals. */
const BRACTS = 42;
for (let k = 0; k < BRACTS; k++) {
  const row = k % 3;
  const length = 0.2 + 0.05 * row;
  const shape = reshape(rod(length, capped((t) => 0.034 * (1 - t) ** 0.7 + 0.002, 0.05, 0.02), { rings: 10, sides: 8 }).scale(1, 0.28, 1), (p) => {
    p.y -= 2.4 * p.z ** 2 * (0.6 + 0.4 * row);
  });
  const place = new THREE.Matrix4().makeRotationY(k * GOLD).multiply(aim(V3(0.13 + 0.05 * row, -0.36 + 0.028 * row, 0), V3(1, 0.05, 0)));
  // Local up must stay up, or the bracts curl the wrong way.
  stem.add(shape, ({ z }) => ({ ...mixTint(GREEN, PALE, z / length), glow: 0.25, open: lerp(0.4, 1, z / length) }), place);
}
stem.add(rod(0.2, capped((t) => 0.07 + 0.23 * t ** 0.8, 0.02, 0.1), { rings: 12, sides: 24 }).rotateX(-Math.PI / 2).translate(0, -0.5, 0), { ...GREEN, open: 0.5 });

/* ---------- leaves ---------- */

interface LeafPlan {
  /** Distance down the stem, 0 to 1. */
  t: number;
  turn: number;
  size: number;
}
const LEAVES: LeafPlan[] = [
  { t: 0.215, turn: 0.6, size: 0.95 },
  { t: 0.33, turn: 3.4, size: 1.15 },
  { t: 0.44, turn: 1.9, size: 1.3 },
  { t: 0.56, turn: 5.0, size: 1.4 },
];
const leafTexture = leafTextures();
const leafMaterial = surface({ map: leafTexture.colour, mapRelief: leafTexture.relief, side: THREE.DoubleSide, env: 0.7 });
leafMaterial.alphaTest = 0.5;

/** Lance-shaped, toothed, arching up and over from its stalk along +X. */
const leafShape = (rows: number, columns: number) =>
  grid(rows, columns, (u, v) => {
    // Runs right to left, so the upper side is the front.
    const across = 1 - v * 2;
    const edge = Math.abs(across);
    const tooth = 1 + 0.07 * (1 - ((u * 15) % 1)) * ramp(0.12, 0.25, u) * ramp(0.95, 0.8, u) * edge ** 6;
    const half = 0.3 * Math.max(0, Math.sin(Math.PI * u ** 0.75)) ** 0.85 * tooth + 0.012;
    const fold = 0.32 * edge * half + 0.02 * Math.sin(u * 19 + across * 2) * edge * edge;
    return V3(u * 1.9, 0.55 * u - 0.85 * u * u + fold - 0.012 * bell(across, 0.05), across * half);
  });
export const leaves = merge(
  LEAVES.map(({ t, turn, size }) => {
    const place = new THREE.Matrix4().compose(
      curve.getPointAt(t),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0.12)),
      V3(size, size, size),
    );
    return paint(leafShape(72, 18), { light: 0.95, glow: 0.5, rough: 0.5, coat: 0.2 }).applyMatrix4(place);
  }),
);
mesh(leaves, leafMaterial, flower);
stem.build(flower, plant);

/* ---------- fuzz ---------- */

const fuzz = Array.from({ length: 3800 }, (): Hair => {
  // Thickest just below the flower, where the camera comes closest.
  const t = 0.02 + 0.6 * rnd() ** 1.7;
  const a = rnd() * TAU;
  const out = V3(Math.cos(a), 0, Math.sin(a));
  return {
    root: curve.getPointAt(t).addScaledVector(out, stemRadius(t) * 0.97),
    out,
    dir: out.clone().add(V3(rr(-0.3, 0.3), rr(-0.5, 0.2), rr(-0.3, 0.3))),
    length: rr(0.025, 0.07),
    radius: 0.0017,
    colour: { hue: 0.24, sat: 0.18, light: 0.72 },
  };
});
const leafFuzz = scatter(leaves, 2600, rng).map(({ point, normal }): Hair => {
  const out = normal.clone().multiplyScalar(rnd() < 0.5 ? 1 : -1);
  return { root: point, out, dir: out.clone().add(rng.dir().multiplyScalar(0.4)), length: rr(0.012, 0.028), radius: 0.0012, colour: { hue: 0.24, sat: 0.2, light: 0.6 } };
});
addHair(flower, [...fuzz, ...leafFuzz], { curl: 0.2, rootShade: 0.7, coat: 0.3, shine: 0.25, sway: 0.03, segments: 3, thinFrom: 2.6 });
