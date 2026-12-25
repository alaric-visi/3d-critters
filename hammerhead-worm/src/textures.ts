/** Relief and patterns, computed once at load. Nothing is downloaded. */
import * as THREE from 'three';
import { cells, fbm, type Sampler } from './noise';
import { ANISO } from './scene';
import { bell, clamp, mix, ramp, smooth, type Rgb } from './utils';

type Rgba = readonly [r: number, g: number, b: number, a: number];
type Pixel = (u: number, v: number, i: number) => Rgba;

/** Fills a tiling texture from values between 0 and 1. */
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
const colourTexture = (w: number, h: number, pixel: Pixel) => {
  const t = paintTexture(w, h, pixel);
  t.encoding = THREE.sRGBEncoding;
  return t;
};

function heightField(w: number, h: number, height: (u: number, v: number, i: number) => number) {
  const field = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) field[i] = height((x + 0.5) / w, (y + 0.5) / h, i);
  return field;
}

/** Red and green: slope. Blue: how open each point is. Alpha: broad mottling. */
function reliefTexture(field: Float32Array, w: number, h: number, strength: number, mottle: Sampler) {
  return paintTexture(w, h, (u, v, i) => {
    const x = i % w;
    const row = i - x;
    const dx = (field[row + ((x + 1) % w)] - field[row + ((x + w - 1) % w)]) * strength;
    const dy = (field[(i + w) % field.length] - field[(i - w + field.length) % field.length]) * strength;
    const n = 1 / Math.hypot(dx, dy, 1);
    return [0.5 + dx * n * 0.5, 0.5 + dy * n * 0.5, field[i], mottle(u, v)];
  });
}
const relief = (size: number, strength: number, seed: number, height: Sampler) =>
  reliefTexture(heightField(size, size, height), size, size, strength, fbm(4, 4, 4, seed));

/* ---------- skin ---------- */

/** Soft flatworm skin: low, crowded gland cells between fine folds that run around the body. */
const slimySkin = () => {
  const glands = cells(44, 52, 3);
  const pores = cells(17, 21, 11);
  const folds = fbm(7, 52, 3, 5);
  return relief(
    512,
    2,
    9,
    (u, v) => 0.24 * smooth(glands.border(u, v) / 0.9) + 0.5 * folds(u, v) + 0.26 * ramp(0.04, 0.3, pores.near(u, v)),
  );
};

/* ---------- soil ---------- */

/** Crumbs over broad lumps, threaded with roots. */
export function soilTextures() {
  const size = 1024;
  const broad = fbm(4, 4, 5, 101);
  const crumbs = cells(38, 38, 103);
  const fine = cells(104, 104, 107);
  const dust = fbm(180, 180, 2, 109);
  const fibres = fbm(6, 130, 2, 113);
  const crossed = fbm(120, 8, 2, 127);
  const clods = fbm(22, 22, 4, 137);
  const root = heightField(size, size, (u, v) => {
    const bend = 0.6 * broad(u, v);
    return ramp(0.79, 0.84, Math.max(fibres(u + bend, v + bend), crossed(u - bend, v + bend)));
  });
  const height = heightField(size, size, (u, v, i) => {
    // Bent out of line, and only here and there, or crumbs look like scales.
    const clod = clods(u, v);
    const [x, y] = [u + 0.035 * clod, v + 0.035 * clods(v, u)];
    const crumb = ramp(0.48, 0.66, broad(v, u)) * smooth(1 - crumbs.near(x, y) / 0.62);
    const grain = ramp(0.4, 0.65, clods(u + 0.5, v)) * smooth(1 - fine.near(x, y) / 0.7);
    return 0.34 * broad(u, v) + 0.34 * clod + 0.22 * crumb + 0.09 * grain + 0.12 * dust(u, v) + 0.1 * root[i];
  });
  const dark: Rgb = [0.1, 0.068, 0.048];
  const brown: Rgb = [0.31, 0.215, 0.145];
  const straw: Rgb = [0.4, 0.3, 0.2];
  const colour = colourTexture(size, size, (u, v, i) => {
    const base = mix(mix(dark, brown, ramp(0.1, 0.95, height[i])), straw, 0.5 * root[i]);
    const speck = 0.72 + 0.56 * dust(u, v);
    return [base[0] * speck, base[1] * speck, base[2] * speck, 1];
  });
  return { colour, relief: reliefTexture(height, size, size, 3.6, fbm(5, 5, 4, 131)) };
}

/* ---------- plants ---------- */

/** Side veins sweep forward from the midrib, with a net between. Red: vein, green: blotches, blue: spots, alpha: net. */
export function leafTextures() {
  const w = 1024;
  const h = 512;
  const VEINS = 9;
  const blotch = fbm(6, 4, 5, 141);
  const net = cells(70, 32, 137);
  const spots = cells(13, 7, 139);
  const veinAt = (u: number, v: number) => {
    const off = Math.abs(v - 0.5) * 2;
    const phase = (u - off * 0.16 - off * off * 0.05) * VEINS;
    const side = bell((phase - Math.round(phase)) / VEINS, 0.0055 * (1.3 - off));
    return Math.max(bell(v - 0.5, 0.013 * (1.2 - u)), 0.85 * side * ramp(0, 0.05, u) * ramp(1, 0.8, off));
  };
  const vein = heightField(w, h, veinAt);
  const mesh = heightField(w, h, (u, v) => smooth(net.border(u, v) / 0.22));
  const height = heightField(w, h, (u, v, i) => 0.55 * vein[i] + 0.2 * mesh[i] + 0.25 * blotch(u, v));
  return {
    pattern: paintTexture(w, h, (u, v, i) => [vein[i], blotch(u, v), ramp(0.34, 0.16, spots.near(u, v)) * ramp(0.45, 0.6, blotch(v, u)), mesh[i]]),
    relief: reliefTexture(height, w, h, 3, blotch),
  };
}

/** Long plates of bark, split by deep cracks. */
const barkRelief = () => {
  const plates = cells(9, 4, 151);
  const flakes = cells(30, 14, 157);
  const fibre = fbm(64, 6, 3, 163);
  const warp = fbm(5, 5, 3, 167);
  return relief(512, 3.4, 171, (u, v) => {
    const bend = 0.08 * warp(u, v);
    return 0.5 * smooth(plates.border(u + bend, v) / 0.3) + 0.2 * smooth(flakes.border(u, v + bend) / 0.3) + 0.3 * fibre(u + bend, v);
  });
};

/** Grit, for stones and clods. */
const gritRelief = () => {
  const pits = cells(22, 22, 181);
  const grain = fbm(24, 24, 4, 191);
  return relief(512, 2.6, 193, (u, v) => 0.35 * ramp(0.1, 0.35, pits.near(u, v)) + 0.65 * grain(u, v));
};

export function canvas2d(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d')!;
}
/** Shared by everything that needs one, so each is baked once. */
export const GRIT = gritRelief();
export const BARK = barkRelief();
export const SLIMY = slimySkin();
