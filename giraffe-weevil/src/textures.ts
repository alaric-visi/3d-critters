/** Relief and patterns, computed once at load. Nothing is downloaded. */
import * as THREE from 'three';
import { ANISO } from './scene';
import { cells, fbm, type Sampler } from './noise';
import { TAU, V3, bell, clamp, ramp, smooth } from './utils';

type Rgba = readonly [r: number, g: number, b: number, a: number];
type Pixel = (u: number, v: number, i: number) => Rgba;

/** Fills a texture from values between 0 and 1. */
export function paintTexture(w: number, h: number, pixel: Pixel) {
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

export function heightField(w: number, h: number, height: (u: number, v: number, i: number) => number) {
  const field = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) field[i] = height((x + 0.5) / w, (y + 0.5) / h, i);
  return field;
}

/** Turns heights into relief. Red and green: slope. Blue: how open each point is. Alpha: anything else worth carrying. */
export function reliefTexture(field: Float32Array, w: number, h: number, strength: number, open: (i: number) => number, extra: Sampler) {
  return paintTexture(w, h, (u, v, i) => {
    const x = i % w;
    const row = i - x;
    const dx = (field[row + ((x + 1) % w)] - field[row + ((x + w - 1) % w)]) * strength;
    const dy = (field[(i + w) % field.length] - field[(i - w + field.length) % field.length]) * strength;
    const n = 1 / Math.hypot(dx, dy, 1);
    return [0.5 - dx * n * 0.5, 0.5 - dy * n * 0.5, open(i), extra(u, v)];
  });
}

/* ---------- cuticle ---------- */

/** Tiling skin with broad mottling. */
const microRelief = (height: Sampler, strength: number) => {
  const size = 512;
  const mottle = fbm(4, 4, 3, 9);
  const field = heightField(size, size, height);
  return reliefTexture(field, size, size, strength, (i) => field[i], mottle);
};
/** Overlapping scales, like the skin of a real insect under a microscope. */
const scales = cells(20, 30, 3);
const grain = fbm(32, 32, 2, 5);
export const cuticleRelief = microRelief((u, v) => 0.72 * smooth(scales.border(u, v) / 0.3) + 0.28 * grain(u, v), 2.2);
/** Pits with raised rims, over finer scales. */
const punctures = cells(11, 11, 21);
const fineScales = cells(44, 44, 31);
export const puncturedRelief = microRelief((u, v) => {
  const pit = punctures.near(u, v);
  return 0.72 * ramp(0.12, 0.34, pit) + 0.16 * bell(pit - 0.42, 0.09) + 0.12 * smooth(fineScales.border(u, v) / 0.35);
}, 3.2);

/* ---------- relief wrapped on a ball ---------- */

const BALL_W = 512;
const BALL_H = 256;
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
export function eyeRelief(detail = 13) {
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
  const field = near.map((d, i) => spacing * (0.16 * rim(i) - 0.22 * (d / spacing) ** 2));
  return ballRelief(field, (i) => 0.35 + 0.65 * rim(i));
}

export function canvas2d(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true })!;
}
