/** The two wing cases: ribbed, pitted shells hinged at the shoulders. */
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grid, group, mesh, paint } from '../geometry';
import { addHair, type Hair } from '../hair';
import { shellMaterial } from '../iridescence';
import { cells, fbm } from '../noise';
import { heightField, reliefTexture } from '../textures';
import { SIDES, V3, bell, clamp, lerp, makeRng, ramp, smooth } from '../utils';
import { SETA, body } from './rig';

const { rnd, rr } = makeRng(5150);

const HINGE = V3(0, 0.2, -0.02);
const LENGTH = 0.95;
const WIDTH = 0.365;
const HEIGHT = 0.3;
/** Height of the widest point, and how far round the side the shell wraps. */
const WAIST = 0.1;
const WRAP = 1.95;
const THICKNESS = 0.012;
/** Rows of pits along each case. */
const ROWS = 10;

/** A point on the right-hand case, in body space: `across` from seam to margin, `along` from shoulder to tail. */
function onCase(across: number, along: number, inset = 0) {
  // Slopes down in front to meet the shield, with square shoulders.
  const front = 1 - (1 - clamp(along / 0.24, 0, 1)) ** 3.4;
  const slope = 1 - (1 - clamp(along / 0.42, 0, 1)) ** 2.2;
  const back = clamp((along - 0.5) / 0.5, 0, 1);
  const width = WIDTH * lerp(0.66, 0.93, front) * lerp(1, 1.075, slope) * (1 - back ** 2.8) ** 0.5 * (0.97 + 0.03 * Math.sin(along * 3));
  const height = HEIGHT * lerp(0.44, 0.56, front) * lerp(1, 1.785, slope) * (1 - back ** 2.4) ** 0.62;
  const angle = across * WRAP;
  const [s, c] = [Math.sin(angle), Math.cos(angle)];
  const shoulder = 0.022 * bell(along - 0.1, 0.07) * bell(across - 0.52, 0.17);
  const rib = 0.0012 * Math.cos(across * ROWS * Math.PI * 2) * ramp(1, 0.9, along);
  const swell = 1 + (shoulder - rib - inset) / 0.34;
  const seam = 0.01 * bell(across, 0.03);
  return V3(
    0.0015 + width * s ** 0.86 * swell,
    WAIST - 0.06 * back ** 2 + height * Math.sign(c) * Math.abs(c) ** 0.9 * swell - seam,
    -LENGTH * along,
  );
}

/** Runs from seam to margin in u and shoulder to tail in v. */
function pittedRows() {
  const w = 512;
  const h = 1024;
  const PITS = 38;
  const skin = cells(60, 90, 12);
  const wander = fbm(8, 12, 2, 6);
  const blotches = fbm(4, 7, 3, 9);
  const field = heightField(w, h, (u, v) => {
    const row = u * ROWS;
    const nearest = Math.round(row);
    const off = row - nearest;
    const along = v * PITS + (nearest % 2) * 0.5 + 0.5 * (wander(nearest / ROWS, v) - 0.5);
    const pit = Math.hypot(off / 0.17, (along - Math.round(along)) / 0.27);
    const real = nearest > 0 && nearest < ROWS ? ramp(1, 0.94, v) * ramp(0, 0.03, v) : 0;
    const rib = 0.6 - 0.13 * bell(off, 0.16);
    return rib + real * (0.07 * bell(pit - 1.2, 0.25) - 0.5 * ramp(1, 0.3, pit)) + 0.05 * smooth(skin.border(u, v) / 0.35);
  });
  return reliefTexture(field, w, h, 4.5, (i) => clamp(0.3 + 1.35 * field[i], 0.12, 1), blotches);
}

/** Closes the gap between the outer and inner skins. */
const lip = (steps: number, depth: number, edge: (t: number) => [across: number, along: number]) =>
  grid(4, steps, (t, s) => onCase(...edge(s), t * depth));

const outer = paint(grid(72, 120, (u, v) => onCase(u, v)), ({ x, z }) => ({
  hue: 0.98 + 0.05 * (z / LENGTH) - 0.05 * (x / WIDTH) ** 2,
  light: 0.42,
  rough: 0.3,
  metal: 0.6,
  iri: 0.95,
}));
const lining = { hue: 0.06, light: 0.2, relief: 0, open: 0.4, rough: 0.5 };
const inner = grid(24, 40, (u, v) => onCase(1 - u, v, THICKNESS));
const edges = [lip(60, THICKNESS, (t) => [1, t]), lip(30, 0.07, (t) => [t, 0]), lip(60, THICKNESS, (t) => [0, t])].map((g) =>
  paint(g, { hue: 0.98, light: 0.34, relief: 0, open: 0.65, rough: 0.35, metal: 0.6, iri: 0.95 }),
);
const caseShape = BufferGeometryUtils.mergeBufferGeometries([outer, paint(inner, lining), ...edges])!.translate(-HINGE.x, -HINGE.y, -HINGE.z);

const caseMaterial = shellMaterial({ wrap: { texture: pittedRows(), strength: 1.1 }, coat: 1 });
caseMaterial.side = THREE.DoubleSide;
// The inner skin casts the shadow, which keeps the outer one free of stripes.
caseMaterial.shadowSide = THREE.BackSide;

/** Sparse bristles, thickest towards the tail and the margin. */
const bristles: Hair[] = Array.from({ length: 240 }, () => {
  const across = Math.sqrt(rnd()) * 0.98;
  const along = lerp(0.04, 0.97, Math.sqrt(rnd()));
  const root = onCase(across, along).sub(HINGE);
  const out = V3(Math.sin(across * WRAP), Math.cos(across * WRAP), -1.6);
  return { root, dir: out, length: rr(0.01, 0.024), radius: 0.001 };
});

export const elytra = SIDES.map((side) => {
  const hinge = group(body, HINGE);
  const half = group(hinge);
  half.scale.x = side;
  mesh(caseShape, caseMaterial, half);
  addHair(half, bristles, SETA);
  return { hinge, side };
});
