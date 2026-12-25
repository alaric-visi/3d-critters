/** Relief and patterns, computed once at load. Nothing is downloaded. */
import * as THREE from 'three';
import { cells, fbm, type Sampler } from './noise';
import { ANISO } from './scene';
import { TAU, V3, clamp, lerp, makeRng, mix, ramp, smooth } from './utils';

type Rgba = readonly [r: number, g: number, b: number, a: number];
/** A value for each texel, from its place in the texture and its position in the data. */
type Texel<T> = (u: number, v: number, i: number) => T;

/** Fills a texture from values between 0 and 1. */
function paintTexture(w: number, h: number, pixel: Texel<Rgba>) {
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

function heightField(w: number, h: number, height: Texel<number>) {
  const field = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) field[i] = height((x + 0.5) / w, (y + 0.5) / h, i);
  return field;
}

/** Turns heights into a tangent-space relief texture; `blue` and `alpha` carry extra data. */
function reliefTexture(field: Float32Array, w: number, h: number, strength: number, blue?: Texel<number>, alpha: Texel<number> = () => 1) {
  return paintTexture(w, h, (u, v, i) => {
    const x = i % w;
    const row = i - x;
    const dx = (field[row + ((x + 1) % w)] - field[row + ((x + w - 1) % w)]) * strength;
    const dy = (field[(i + w) % field.length] - field[(i - w + field.length) % field.length]) * strength;
    const n = 1 / Math.hypot(dx, dy, 1);
    return [0.5 - dx * n * 0.5, 0.5 - dy * n * 0.5, blue ? blue(u, v, i) : 0.5 + n * 0.5, alpha(u, v, i)];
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
  return reliefTexture(field, size, size, strength, (_u, _v, i) => field[i], mottle);
}

/** Bakes a texture the first time it is asked for, then hands out the same one. */
function once<T>(bake: () => T) {
  let baked: T | undefined;
  return () => (baked ??= bake());
}

/** Hard shell: fine pits, each with a polished rim, over faint cell outlines and gentle dents. */
export const shellRelief = once(() => {
  const dents = fbm(5, 5, 3, 14);
  const pits = cells(34, 34, 3);
  const small = cells(80, 80, 8);
  return microRelief(
    (u, v) => 0.5 + 0.3 * dents(u, v) - 0.55 * ramp(0.26, 0.05, pits.near(u, v)) + 0.1 * smooth(small.border(u, v) / 0.3),
    1.7,
    21,
  );
});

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

/** Leathery forewing: raised veins with a fine net between them, in the layout `surface` reads as a pattern. */
export function forewingTextures(veins: Vein[], furrow: Vein[]) {
  const w = 2048;
  const h = 512;
  const sharp = drawVeins(veins, w, h, 1);
  const soft = drawVeins(veins, w, h, 10);
  const fold = drawVeins(furrow, w, h, 3);
  const net = cells(230, 58, 5);
  const blotches = fbm(9, 3, 4, 12);
  const grain = fbm(160, 40, 2, 3);
  const mesh = heightField(w, h, (u, v) => 1 - smooth(net.border(u, v) / 0.26));
  const height = heightField(w, h, (u, v, i) => 0.9 * sharp[i] + 0.6 * soft[i] + 0.3 * mesh[i] - 1.3 * fold[i] + 0.12 * grain(u, v));
  const pattern = paintTexture(w, h, (u, v, i) => {
    const blotch = blotches(u, v);
    return [
      0.5 + 0.3 * (blotch - 0.5) + 0.14 * sharp[i] + 0.1 * (u - 0.4),
      0.42 * (0.8 + 0.4 * blotch) * (1 - 0.6 * fold[i]) + 0.17 * sharp[i] + 0.05 * mesh[i],
      (0.62 + 0.38 * Math.max(sharp[i], mesh[i], 0.6 * soft[i])) * (1 - 0.6 * fold[i]),
      0.4 + 0.12 * blotch - 0.12 * sharp[i],
    ];
  });
  return { pattern, relief: reliefTexture(height, w, h, 1.5) };
}

/** Clear hindwing (brightness, film thickness, smokiness, opacity) and raised veins. */
export function hindwingTextures(veins: Vein[]) {
  const w = 1024;
  const h = 512;
  const sharp = drawVeins(veins, w, h, 1);
  const soft = drawVeins(veins, w, h, 12);
  const thickness = fbm(5, 3, 3, 8);
  const net = cells(90, 46, 2);
  const mesh = heightField(w, h, (u, v) => 1 - smooth(net.border(u, v) / 0.16));
  const pattern = paintTexture(w, h, (u, v, i) => {
    const smoke = 0.5 * ramp(0.35, 1, v) + 0.4 * ramp(0.15, 0, u);
    return [
      lerp(1, 0.3, Math.max(sharp[i], 0.5 * mesh[i])),
      0.5 * soft[i] + 0.5 * thickness(u, v),
      smoke,
      Math.max(0.24 + 0.2 * smoke + 0.15 * soft[i], 0.55 * mesh[i], sharp[i] * 0.95),
    ];
  });
  const height = heightField(w, h, (_u, _v, i) => sharp[i] + 0.6 * soft[i] + 0.35 * mesh[i]);
  return { pattern, relief: reliefTexture(height, w, h, 1.5) };
}

/* ---------- floor ---------- */

/** Speckles in fired clay, dark and pale, drawn on a transparent sheet. */
function speckles(size: number) {
  const { rnd, rr, pick } = makeRng(616);
  const g = canvas2d(size, size);
  const fleck = (count: number, least: number, most: number) => {
    for (let i = 0; i < count; i++) {
      const r = lerp(least, most, rnd() ** 3);
      g.fillStyle = pick(['#6a5f53', '#1f1915', '#8d8072', '#15100d', '#4e443b', '#b3a593']);
      g.beginPath();
      g.ellipse(rnd() * size, rnd() * size, r, r * rr(0.6, 1), rnd() * TAU, 0, TAU);
      g.fill();
    }
  };
  fleck(15000, 0.6, 2.4);
  fleck(700, 2, 6.5);
  return g.getImageData(0, 0, size, size).data;
}

/**
 * One glazed tile with grout round its edge.
 * `colour` keeps how rough the glaze is in alpha. `relief` keeps openness in blue, and in alpha how much of it is tile.
 */
export function tileTextures() {
  const size = 1024;
  const flecks = speckles(size);
  const cloud = fbm(4, 4, 4, 61);
  const ragged = fbm(48, 48, 3, 62);
  const grit = cells(230, 230, 63);
  const crazing = cells(17, 17, 64);
  const warp = fbm(11, 11, 4, 65);
  const wear = fbm(6, 6, 5, 66);
  const chips = cells(26, 26, 67);
  const pits = cells(70, 70, 68);
  const scatter = fbm(64, 64, 2, 69);
  const toEdge = (u: number, v: number) => Math.min(u, 1 - u, v, 1 - v);

  /** 0 in the grout, 1 on the tile. The edge wobbles and is chipped here and there. */
  const tile = heightField(size, size, (u, v) => {
    const d = toEdge(u, v);
    if (d > 0.05) return 1;
    const chip = 0.016 * ramp(0.42, 0.16, chips.near(u, v)) * ramp(0.55, 0.66, cloud(v, u));
    return ramp(0.0095, 0.0135, d + 0.004 * (ragged(u, v) - 0.5) - chip);
  });
  const crack = heightField(size, size, (u, v) => {
    const crazed = ramp(0.45, 0.62, cloud(u + 0.3, v));
    if (!crazed) return 0;
    const bend = 0.09 * (warp(u, v) - 0.5);
    return ramp(0.026, 0.006, crazing.border(u + bend, v - bend)) * crazed;
  });
  const pit = heightField(size, size, (u, v) => {
    const pitted = ramp(0.6, 0.72, scatter(u, v));
    return pitted && ramp(0.2, 0.08, pits.near(u, v)) * pitted;
  });
  const height = heightField(size, size, (u, v, i) => {
    const d = toEdge(u, v);
    const cushion = 2.4 * ramp(0.0095, 0.035, d);
    const grout = d < 0.03 ? 1.1 * smooth(1 - grit.near(u, v)) : 0;
    return lerp(grout - 0.6, 2 + cushion, tile[i]) - 0.12 * crack[i] - 0.5 * pit[i];
  });
  const colour = paintTexture(size, size, (u, v, i) => {
    const mist = cloud(u, v);
    const cover = flecks[i * 4 + 3] / 255;
    let c = mix([0.235, 0.222, 0.21], [0.35, 0.335, 0.315], mist);
    c = mix(c, [flecks[i * 4] / 255, flecks[i * 4 + 1] / 255, flecks[i * 4 + 2] / 255], cover * 0.85);
    c = mix(c, [0.1, 0.085, 0.07], 0.42 * crack[i] + 0.7 * pit[i]);
    const worn = ramp(0.5, 0.7, wear(u, v));
    c = mix(c, [0.42, 0.4, 0.375], 0.25 * worn);
    if (tile[i] < 1) {
      const dirt = mix([0.075, 0.06, 0.05], [0.2, 0.17, 0.14], 0.7 * smooth(1 - grit.near(u, v)) + 0.3 * mist);
      c = mix(dirt, c, tile[i]);
    }
    return [...c, lerp(0.95, 0.2 + 0.28 * worn + 0.12 * mist + 0.35 * Math.max(0.5 * crack[i], pit[i]), tile[i])];
  });
  colour.encoding = THREE.sRGBEncoding;
  const relief = reliefTexture(
    height,
    size,
    size,
    1.3,
    (u, v, i) => lerp(0.45, lerp(0.75, 1, ramp(0.0095, 0.03, toEdge(u, v))), tile[i]) * (1 - 0.4 * pit[i]),
    (_u, _v, i) => tile[i],
  );
  return { colour, relief };
}

/** Close-up grain of the glaze. Blue: settled dust. */
export function glazeDetail() {
  const size = 512;
  const ripple = fbm(14, 14, 4, 71);
  const dust = fbm(128, 128, 2, 72);
  const drift = fbm(5, 5, 4, 73);
  const height = heightField(size, size, ripple);
  return reliefTexture(height, size, size, 1.6, (u, v) => ramp(0.5, 0.78, dust(u, v)) * ramp(0.4, 0.65, drift(u, v)));
}
