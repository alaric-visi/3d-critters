/** Relief and patterns, computed once at load. Nothing is downloaded. */
import * as THREE from 'three';
import { cells, fbm, type Sampler } from './noise';
import { ANISO } from './scene';
import { TAU, V3, bell, clamp, lerp, mix, ramp, shade, smooth, type Rgb } from './utils';

type Rgba = readonly [r: number, g: number, b: number, a: number];
type Pixel = (u: number, v: number, i: number) => Rgba;

/** Fills a texture from values between 0 and 1. */
function paintTexture(w: number, h: number, pixel: Pixel) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const c = pixel((x + 0.5) / w, (y + 0.5) / h, i);
      for (let k = 0; k < 4; k++) data[i * 4 + k] = clamp(c[k], 0, 1) * 255 + 0.5;
    }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = ANISO;
  t.needsUpdate = true;
  return t;
}

function heightField(w: number, h: number, height: (u: number, v: number, i: number) => number) {
  const field = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) field[i] = height((x + 0.5) / w, (y + 0.5) / h, i);
  return field;
}

/** Turns heights into a tangent-space relief texture; `blue` and `alpha` carry extra data. */
function reliefTexture(
  field: Float32Array,
  w: number,
  h: number,
  strength: number,
  blue?: (i: number) => number,
  alpha: Sampler = () => 1,
) {
  return paintTexture(w, h, (u, v, i) => {
    const x = i % w;
    const row = i - x;
    const dx = (field[row + ((x + 1) % w)] - field[row + ((x + w - 1) % w)]) * strength;
    const dy = (field[(i + w) % field.length] - field[(i - w + field.length) % field.length]) * strength;
    const n = 1 / Math.hypot(dx, dy, 1);
    return [0.5 - dx * n * 0.5, 0.5 - dy * n * 0.5, blue ? blue(i) : 0.5 + n * 0.5, alpha(u, v)];
  });
}

export function canvas2d(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true })!;
}

/* ---------- micro-relief for `surface` ---------- */

/** Red and green: slope. Blue: how open each point is. Alpha: broad mottling. */
function microRelief(height: Sampler, strength: number, seed: number) {
  const size = 512;
  const mottle = fbm(4, 4, 3, seed);
  const field = heightField(size, size, height);
  return reliefTexture(field, size, size, strength, (i) => field[i], mottle);
}

/** Bakes a texture the first time it is asked for, then hands out the same one. */
function once<T>(bake: () => T) {
  let baked: T | undefined;
  return () => (baked ??= bake());
}

/** Shell: overlapping scales with scattered pits, one for every missing hair. */
export const shellRelief = once(() => {
  const scales = cells(26, 26, 3);
  const pits = cells(13, 13, 21);
  const grain = fbm(32, 32, 2, 5);
  return microRelief(
    (u, v) => 0.4 * smooth(scales.border(u, v) / 0.3) + 0.2 * grain(u, v) + 0.4 * ramp(0.08, 0.24, pits.near(u, v)),
    2.4,
    9,
  );
});

/** Cocoon silk: fine threads felted together in every direction, with the odd crumb of wax. */
export function silkRelief() {
  const warp = fbm(5, 5, 2, 17);
  const along = fbm(5, 90, 2, 31);
  const across = fbm(84, 6, 2, 45);
  const crumbs = cells(9, 9, 12);
  return microRelief(
    (u, v) => {
      const bend = 0.09 * warp(u, v);
      const threads = lerp(along(u + bend, v + bend), across(u - bend, v + bend), ramp(0.42, 0.58, warp(v, u)));
      return 0.3 + 0.55 * threads + 0.25 * ramp(0.2, 0.08, crumbs.near(u, v));
    },
    1.5,
    33,
  );
}

/** Wax and pollen kneaded together: pressed lumps, tooth marks and fine crumbs. */
export const waxRelief = once(() => {
  const lumps = cells(7, 7, 61);
  const small = cells(19, 19, 67);
  const crumbs = fbm(48, 48, 3, 71);
  const swell = fbm(5, 5, 3, 73);
  const dome = (d: number) => 1 - Math.min(1, d) ** 2;
  return microRelief(
    (u, v) => 0.3 * dome(lumps.near(u, v)) + 0.2 * dome(small.near(u, v)) + 0.25 * crumbs(u, v) + 0.4 * swell(u, v),
    2.6,
    79,
  );
});

/** Pollen: a pile of round grains. */
export function pollenRelief() {
  const grains = cells(18, 18, 83);
  return microRelief((u, v) => Math.sqrt(Math.max(0, 1 - (grains.near(u, v) / 0.72) ** 2)), 3, 87);
}

/* ---------- soil ---------- */

/** Crumbly forest soil: colour and relief that tile together. */
export function soilTextures() {
  const size = 1024;
  const broad = fbm(4, 4, 4, 101);
  const crumbs = cells(46, 46, 103);
  const fine = cells(120, 120, 107);
  const dust = fbm(160, 160, 2, 109);
  const fibres = fbm(7, 150, 2, 113);
  const crossed = fbm(140, 9, 2, 127);
  const clump = heightField(size, size, (u, v) => {
    const mask = ramp(0.4, 0.62, broad(u * 2, v * 2));
    return mask * smooth(1 - crumbs.near(u, v) / 0.6);
  });
  const thread = heightField(size, size, (u, v) => {
    const bend = 0.5 * broad(u, v);
    return ramp(0.7, 0.8, Math.max(fibres(u + bend, v + bend), crossed(u - bend, v + bend)));
  });
  const height = heightField(
    size,
    size,
    (u, v, i) => 0.5 * broad(u, v) + 0.55 * clump[i] + 0.2 * smooth(1 - fine.near(u, v) / 0.7) + 0.12 * dust(u, v) + 0.22 * thread[i],
  );
  const dark: Rgb = [0.1, 0.068, 0.043];
  const brown: Rgb = [0.3, 0.21, 0.135];
  const straw: Rgb = [0.46, 0.36, 0.22];
  const colour = paintTexture(size, size, (u, v, i) => {
    let c = mix(dark, brown, ramp(0.25, 0.95, height[i]));
    c = mix(c, straw, 0.55 * thread[i]);
    return [...shade(c, 0.75 + 0.5 * dust(u, v)), 1];
  });
  colour.encoding = THREE.sRGBEncoding;
  return { colour, relief: reliefTexture(height, size, size, 3.4) };
}

/* ---------- dead leaf ---------- */

/** Side veins sweep forward from the midrib. The edge is cut out by alpha. */
export function leafTextures() {
  const w = 512;
  const h = 256;
  const VEINS = 9;
  const blotch = fbm(5, 4, 4, 131);
  const net = cells(56, 26, 137);
  const holes = cells(6, 3, 139);
  const holeMask = fbm(5, 3, 1, 149);
  const veinAt = (u: number, v: number) => {
    const off = Math.abs(v - 0.5) * 2;
    const phase = (u - off * 0.2) * VEINS;
    const side = bell((phase - Math.round(phase)) / VEINS, 0.006 * (1.3 - off));
    return Math.max(bell(v - 0.5, 0.012), 0.8 * side * ramp(0, 0.06, u));
  };
  const height = heightField(w, h, (u, v) => 0.8 * veinAt(u, v) + 0.25 * smooth(net.border(u, v) / 0.3) + 0.4 * blotch(u, v));
  const colour = paintTexture(w, h, (u, v) => {
    const half = 0.5 * Math.sin(Math.PI * u ** 0.85) ** 0.75 * (1 - 0.05 * Math.abs(Math.sin(u * TAU * VEINS)));
    const inside = half - Math.abs(v - 0.5);
    const eaten = holeMask(u, v) > 0.55 ? ramp(0.3, 0.26, holes.near(u, v)) : 0;
    let c = mix([0.34, 0.19, 0.085], [0.56, 0.36, 0.16], blotch(u, v));
    c = mix(c, [0.17, 0.095, 0.05], ramp(0.55, 0.75, blotch(u + 0.4, v + 0.2)) * 0.8 + 0.5 * ramp(0.06, 0, inside));
    c = mix(c, [0.68, 0.5, 0.28], 0.6 * veinAt(u, v));
    return [...c, inside > 0 ? 1 - eaten : 0];
  });
  colour.encoding = THREE.sRGBEncoding;
  return { colour, relief: reliefTexture(height, w, h, 2.4) };
}

/* ---------- eyes ---------- */

const BALL_W = 1024;
const BALL_H = 512;
const COLUMNS = Array.from({ length: BALL_W }, (_, x) => ((x + 0.5) / BALL_W) * TAU);
const COS = COLUMNS.map(Math.cos);
const SIN = COLUMNS.map(Math.sin);
/** Matches the uv layout of THREE.SphereGeometry. */
const ballDirection = (u: number, v: number) => {
  const theta = Math.PI * (1 - v);
  const phi = u * TAU;
  return V3(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
};

/** Visits every texel within `radius` radians of a point on the ball. */
function stamp(centre: THREE.Vector3, radius: number, visit: (i: number, angle: number) => void) {
  const theta = Math.acos(clamp(centre.y, -1, 1));
  const phi = Math.atan2(centre.z, -centre.x);
  const reach = Math.cos(radius);
  const rowAt = (t: number) => (1 - t / Math.PI) * BALL_H - 0.5;
  const first = Math.max(0, Math.floor(rowAt(theta + radius)));
  const last = Math.min(BALL_H - 1, Math.ceil(rowAt(theta - radius)));
  for (let row = first; row <= last; row++) {
    const t = Math.PI * (1 - (row + 0.5) / BALL_H);
    const s = Math.sin(t);
    const c = Math.cos(t);
    const half = Math.min(BALL_W / 2, Math.ceil(((radius * 1.2) / Math.max(s, 1e-3) / TAU) * BALL_W) + 1);
    const middle = Math.floor((phi / TAU) * BALL_W);
    for (let k = -half; k < half; k++) {
      const x = (middle + k + BALL_W * 2) % BALL_W;
      const dot = (SIN[x] * centre.z - COS[x] * centre.x) * s + c * centre.y;
      if (dot > reach) visit(row * BALL_W + x, Math.acos(Math.min(dot, 1)));
    }
  }
}

/** Red, green and blue: surface direction in object space. Alpha: how open each point is. */
function ballRelief(field: Float32Array, open: (i: number) => number) {
  const e1 = V3();
  const e2 = V3();
  return paintTexture(BALL_W, BALL_H, (u, v, i) => {
    const x = i % BALL_W;
    const row = i - x;
    const up = Math.min(field.length - BALL_W, row + BALL_W) + x;
    const down = Math.max(0, row - BALL_W) + x;
    const dir = ballDirection(u, v);
    const s = Math.max(Math.sin(Math.PI * (1 - v)), 0.02);
    const phi = u * TAU;
    e1.set(Math.sin(phi), 0, Math.cos(phi));
    e2.crossVectors(e1, dir);
    const du = ((field[row + ((x + 1) % BALL_W)] - field[row + ((x + BALL_W - 1) % BALL_W)]) * BALL_W) / (2 * TAU * s);
    const dv = ((field[up] - field[down]) * BALL_H) / (2 * Math.PI);
    if (e2.y < 0) e2.negate();
    dir.addScaledVector(e1, -du).addScaledVector(e2, -dv).normalize();
    return [dir.x * 0.5 + 0.5, dir.y * 0.5 + 0.5, dir.z * 0.5 + 0.5, open(i)];
  });
}

/** Compound eye: a dome for every facet, laid out on a geodesic grid so the cells are hexagonal. */
export function eyeRelief(detail = 20) {
  const near = new Float32Array(BALL_W * BALL_H).fill(9);
  const next = near.slice();
  const corners = new THREE.IcosahedronGeometry(1, detail - 1).attributes.position;
  const facets = new Map<string, THREE.Vector3>();
  for (let i = 0; i < corners.count; i++) {
    const p = V3().fromBufferAttribute(corners, i).normalize();
    facets.set([p.x, p.y, p.z].map((c) => Math.round(c * 1e3)).join(), p);
  }
  const spacing = 1.2 / detail;
  facets.forEach((dir) =>
    stamp(dir, spacing * 1.25, (i, angle) => {
      if (angle < near[i]) {
        next[i] = near[i];
        near[i] = angle;
      } else if (angle < next[i]) next[i] = angle;
    }),
  );
  const rim = (i: number) => smooth((next[i] - near[i]) / (spacing * 0.35));
  const field = near.map((d, i) => spacing * (0.1 * rim(i) - 0.14 * (d / spacing) ** 2));
  return ballRelief(field, (i) => 0.35 + 0.65 * rim(i));
}

/* ---------- wings ---------- */

export interface Vein {
  /** Points in wing space: along, then across. */
  path: readonly (readonly [number, number])[];
  /** Width at the root and at the tip, in thousandths of the wing length. */
  width: readonly [number, number];
}

/** Membrane data (brightness, film thickness, smokiness, opacity) and raised veins. */
export function wingTextures(veins: Vein[]) {
  const w = 1024;
  const h = 384;
  const sharp = drawVeins(veins, w, h, 1);
  const soft = drawVeins(veins, w, h, 14);
  const thickness = fbm(5, 3, 3, 8);
  const specks = cells(150, 58, 2);
  const wrinkles = fbm(60, 24, 2, 6);
  const pattern = paintTexture(w, h, (u, v, i) => {
    const vein = sharp[i];
    // Real wings carry a tiny hair in every speck, thicker towards the smoky outer edge.
    const speck = ramp(0.2, 0.1, specks.near(u, v));
    const smoke = ramp(0.55, 1, u) * 0.6 + 0.4 * ramp(0.12, 0, u);
    return [
      lerp(1, 0.3, vein) * (1 - 0.5 * speck),
      0.55 * soft[i] + 0.5 * thickness(u, v),
      smoke,
      Math.max(0.1 + 0.16 * smoke + 0.2 * speck + 0.12 * soft[i], vein * 0.97),
    ];
  });
  const field = heightField(w, h, (u, v, i) => sharp[i] + 0.7 * soft[i] + 0.12 * wrinkles(u, v));
  return { pattern, relief: reliefTexture(field, w, h, 1.6) };
}

/** Coverage 0..1. `shrink` draws small and scales back up, a blur every browser supports. */
function drawVeins(veins: Vein[], w: number, h: number, shrink: number) {
  const small = canvas2d(Math.round(w / shrink), Math.round(h / shrink));
  const { width: sw, height: sh } = small.canvas;
  small.fillStyle = '#fff';
  veins.forEach(({ path, width }) => {
    const curve = new THREE.SplineCurve(path.map(([u, v]) => new THREE.Vector2(u, v)));
    const steps = Math.ceil((curve.getLength() * sw) / 1.2) + 2;
    for (let k = 0; k <= steps; k++) {
      const p = curve.getPoint(k / steps);
      small.beginPath();
      small.arc(p.x * sw, p.y * sh, (lerp(width[0], width[1], k / steps) / 2000) * sw * Math.sqrt(shrink), 0, TAU);
      small.fill();
    }
  });
  const full = canvas2d(w, h);
  full.imageSmoothingQuality = 'high';
  full.drawImage(small.canvas, 0, 0, w, h);
  const { data } = full.getImageData(0, 0, w, h);
  return Float32Array.from({ length: w * h }, (_, i) => data[i * 4 + 3] / 255);
}
