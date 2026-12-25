/** Relief and patterns, computed once at load. Nothing is downloaded. */
import * as THREE from 'three';
import { ANISO } from './scene';
import { cells, fbm, type Sampler } from './noise';
import { TAU, V3, bell, clamp, lerp, ramp, smooth } from './utils';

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

/* ---------- cuticle ---------- */

/** Red and green: slope. Blue: how open each point is. Alpha: broad mottling. */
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

interface BallRelief {
  texture: THREE.Texture;
  /** Height at a uv position, for shaping the outline to match. */
  height(u: number, v: number): number;
}

/** Red, green and blue: surface direction in object space. Alpha: how open each point is. */
function ballRelief(field: Float32Array, open: (i: number) => number): BallRelief {
  const e1 = V3();
  const e2 = V3();
  const texture = paintTexture(BALL_W, BALL_H, (u, v, i) => {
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
  return {
    texture,
    height: (u, v) => {
      const row = clamp(Math.floor(v * BALL_H), 0, BALL_H - 1);
      const column = (Math.floor(u * BALL_W) + BALL_W) % BALL_W;
      return field[row * BALL_W + column];
    },
  };
}

/** Honeycombed globe: deep pits with raised lips, and a small socket under every hair. */
export function globeRelief(pits: { dir: THREE.Vector3; size: number }[], sockets: THREE.Vector3[]) {
  const skin = cells(96, 48, 11);
  const field = heightField(BALL_W, BALL_H, (u, v) => 0.0022 * smooth(skin.border(u, v) / 0.4));
  const open = new Float32Array(field.length).fill(1);
  pits.forEach(({ dir, size }) =>
    stamp(dir, size * 1.6, (i, angle) => {
      const d = angle / size;
      const bowl = d < 1 ? (1 - d * d) ** 1.6 : 0;
      // The pit floor is smooth, so the skin pattern fades out inside.
      field[i] = field[i] * (1 - bowl) - 0.13 * bowl + 0.022 * bell(d - 1.13, 0.17);
      open[i] = Math.min(open[i], 1 - 0.8 * bowl);
    }),
  );
  sockets.forEach((dir) =>
    stamp(dir, 0.034, (i, angle) => {
      field[i] += 0.011 * smooth(1 - angle / 0.034);
    }),
  );
  return ballRelief(field, (i) => open[i]);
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
  return ballRelief(field, (i) => 0.35 + 0.65 * rim(i)).texture;
}

/* ---------- wings ---------- */

export interface Vein {
  /** Points in wing space: along, then across. */
  path: readonly (readonly [number, number])[];
  /** Width at the root and at the tip, in thousandths of the wing length. */
  width: readonly [number, number];
}
interface WingPattern {
  veins: Vein[];
  /** Opacity of the clear membrane. */
  clear: number;
  /** How far the leathery base reaches, 0..1. */
  leathery: number;
}

/** Colour data for the membrane, plus raised veins. */
export function wingTextures({ veins, clear, leathery }: WingPattern) {
  const w = 1024;
  const h = 384;
  const sharp = drawVeins(veins, w, h, 1);
  const soft = drawVeins(veins, w, h, 12);
  const smoke = fbm(6, 6, 2, 4);
  const thickness = fbm(5, 3, 3, 8);
  const specks = fbm(180, 70, 1, 2);
  const wrinkles = fbm(60, 24, 2, 6);
  const pattern = paintTexture(w, h, (u, v, i) => {
    const vein = sharp[i];
    const base = 1 - ramp(leathery * 0.4, leathery, u + 0.08 * smoke(u, v));
    // Membrane thickness: contour bands follow the veins, as in a real thin film.
    const film = 0.55 * soft[i] + 0.5 * thickness(u, v);
    const speck = specks(u, v);
    return [
      lerp(0.6 + 0.12 * speck, 0.17, vein) * (1 - 0.25 * base),
      0.42 + 0.3 * Math.sin(film * 13),
      1 - 0.45 * vein,
      Math.max(clear + 0.1 * (speck - 0.5) + 0.62 * base + 0.2 * soft[i], vein * 0.97),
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

export function canvas2d(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true })!;
}
