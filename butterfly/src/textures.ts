/** Relief and patterns, computed once at load. Nothing is downloaded. */
import * as THREE from 'three';
import { cells, fbm, type Sampler } from './noise';
import { ANISO } from './scene';
import { TAU, V3, bell, clamp, mix, ramp, smooth } from './utils';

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

/** Turns heights into a tangent-space relief texture; `blue` and `alpha` carry extra data. */
export function reliefTexture(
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

/** Stems and spikes: long fibres with a few pores between them. Runs along y. */
export const fibreRelief = once(() => {
  const fibres = fbm(40, 4, 3, 17);
  const streaks = fbm(96, 6, 2, 31);
  const pores = cells(22, 9, 12);
  return microRelief((u, v) => 0.6 * fibres(u, v) + 0.4 * streaks(u, v) + 0.25 * ramp(0.2, 0.08, pores.near(u, v)), 2, 33);
});

/** Horny parts such as claws and tongue: faint creases. */
export const hornRelief = once(() => {
  const creases = cells(24, 24, 3);
  const grain = fbm(32, 32, 2, 5);
  return microRelief((u, v) => 0.5 * smooth(creases.border(u, v) / 0.3) + 0.3 * grain(u, v), 1.6, 9);
});

/* ---------- butterfly scales ---------- */

/** How many scales fit across one tile of `scaleTile`: along the wing, then across it. */
export const SCALES = { along: 26, across: 40 };
/** Widest shift `scaleTile().place` can store, in scales. */
export const SCALE_REACH = 4;

/**
 * Overlapping scales, laid like roof tiles with their free ends pointing along +u.
 * `shape` holds slope, height and a random tone per scale, in the layout `surface` reads as relief.
 * `place` holds the way back to the middle of the scale, so a whole scale can take one colour from a
 * pattern, plus two more random numbers per scale.
 */
export const scaleTile = once(() => {
  const size = 1024;
  const { along, across } = SCALES;
  const random = (seed: number) => {
    const noise = fbm(along, across, 1, seed);
    return (row: number, column: number) => noise((((row % along) + along) % along) / along, (((column % across) + across) % across) / across);
  };
  const [tone, tilt, spin, jitter] = [201, 202, 203, 204].map(random);
  const height = new Float32Array(size * size);
  const owner = new Int16Array(size * size * 2);
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i++) {
      const u = ((x + 0.5) / size) * along;
      const v = ((y + 0.5) / size) * across;
      // The scale rooted furthest back lies on top, so look for that one first.
      for (let back = 2; back >= 0; back--) {
        const row = Math.floor(u) - back;
        const shift = (row & 1) * 0.5;
        const column = Math.floor(v - shift);
        const side = (v - shift - column) * 2 - 1;
        const length = 1.45 + 0.35 * jitter(row, column);
        const t = (u - row) / length;
        // Rounded end with three shallow teeth.
        const end = 1 - 0.3 * Math.abs(side) ** 2.6 - 0.04 * Math.abs(Math.sin(side * 4.7));
        if (t > end && back > 0) continue;
        const ribs = 0.035 * Math.cos(side * 26);
        height[i] = 0.28 + 0.6 * Math.min(t, 1) - 0.22 * side * side + ribs;
        owner.set([row, column], i * 2);
        break;
      }
    }
  const middle = (i: number) => [owner[i * 2] + 0.95, owner[i * 2 + 1] + (owner[i * 2] & 1) * 0.5 + 0.5] as const;
  const shape = reliefTexture(height, size, size, 2.6, (i) => height[i], (u, v) => {
    const i = Math.floor(v * size) * size + Math.floor(u * size);
    return tone(owner[i * 2], owner[i * 2 + 1]);
  });
  const place = paintTexture(size, size, (u, v, i) => {
    const [mu, mv] = middle(i);
    const [row, column] = [owner[i * 2], owner[i * 2 + 1]];
    return [(mu - u * along) / SCALE_REACH + 0.5, (mv - v * across) / SCALE_REACH + 0.5, tilt(row, column), spin(row, column)];
  });
  return { shape, place };
});

/* ---------- petals and leaves ---------- */

/** Petal: runs from the cone to the tip in u and edge to edge in v. */
export function petalTextures() {
  const w = 1024;
  const h = 256;
  const streaks = fbm(4, 34, 3, 41);
  const fine = fbm(10, 90, 2, 43);
  const cellsSmall = cells(200, 60, 47);
  const blush = fbm(5, 3, 3, 53);
  /** Two deep pleats and a fan of fine veins. */
  const pleats = (v: number) => bell(v - 0.34, 0.035) + bell(v - 0.66, 0.035);
  const veins = (u: number, v: number) => {
    const phase = (v + 0.012 * (streaks(u, v) - 0.5)) * 15;
    return bell(phase - Math.round(phase), 0.13) * (0.6 + 0.4 * streaks(u, v));
  };
  const height = heightField(
    w,
    h,
    (u, v) => 0.7 * fine(u, v) + 0.9 * streaks(u, v) - 2.2 * pleats(v) - 0.7 * veins(u, v) + 0.35 * smooth(1 - cellsSmall.near(u, v)),
  );
  const colour = paintTexture(w, h, (u, v) => {
    let c = mix([0.36, 0.05, 0.22], [0.72, 0.19, 0.5], ramp(0, 0.3, u));
    c = mix(c, [0.86, 0.42, 0.68], ramp(0.35, 1, u) * 0.75);
    c = mix(c, [0.93, 0.6, 0.8], 0.45 * ramp(0.45, 0.75, blush(u, v)) + 0.25 * (streaks(u, v) - 0.4));
    c = mix(c, [0.45, 0.07, 0.3], 0.55 * veins(u, v) + 0.4 * pleats(v));
    c = mix(c, [0.62, 0.34, 0.3], 0.6 * ramp(0.97, 1, u));
    return [...c, 1];
  });
  colour.encoding = THREE.sRGBEncoding;
  return { colour, relief: reliefTexture(height, w, h, 1.1) };
}

/** Leaf: runs from stalk to tip in u and edge to edge in v. Nibbled spots are cut out by alpha. */
export function leafTextures() {
  const w = 1024;
  const h = 512;
  const rib = (across: number) => bell(across, 0.022);
  const sideVein = (u: number, across: number) => {
    const q = (u - 0.28 * Math.abs(across) ** 1.15) * 9;
    return bell(q - Math.round(q), 0.04) * ramp(1, 0.75, Math.abs(across));
  };
  const net = cells(70, 36, 4);
  const blotches = fbm(7, 5, 4, 23);
  const quilting = fbm(30, 16, 2, 7);
  const spots = cells(9, 5, 77);
  const mesh = heightField(w, h, (u, v) => 1 - smooth(net.border(u, v) / 0.22));
  const height = heightField(w, h, (u, v, i) => {
    const across = v * 2 - 1;
    return -1.2 * rib(across) - 0.8 * sideVein(u, across) - 0.22 * mesh[i] + 0.2 * quilting(u, v);
  });
  const colour = paintTexture(w, h, (u, v, i) => {
    const across = v * 2 - 1;
    const veins = Math.max(rib(across), 0.75 * sideVein(u, across), 0.3 * mesh[i]);
    const blotch = blotches(u, v);
    let c = mix([0.12, 0.25, 0.11], [0.27, 0.45, 0.17], clamp(blotch * 1.4 - 0.2, 0, 1));
    c = mix(c, [0.58, 0.74, 0.42], veins * 0.75);
    const spot = spots.near(u, v);
    const bite = ramp(0.2, 0.12, spot) * ramp(0.52, 0.6, blotch) * ramp(0.12, 0.2, Math.abs(across));
    const dry = Math.max(ramp(0.3, 0.17, spot) * ramp(0.48, 0.58, blotch), ramp(0.93, 1, Math.abs(across)) * 0.5, ramp(0.95, 1, u));
    c = mix(c, [0.4, 0.25, 0.13], dry * 0.8);
    return [...c, 1 - bite];
  });
  colour.encoding = THREE.sRGBEncoding;
  return { colour, relief: reliefTexture(height, w, h, 1.6) };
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
