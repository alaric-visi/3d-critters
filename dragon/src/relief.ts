/**
 * RELIEF
 * Small tiling textures computed once at load. Red and green hold the slope of the surface, blue how open it
 * is to the light, and alpha a slow mottling.
 */
import * as THREE from 'three';
import { cells, fbm, type Sampler } from './noise';
import { ANISO } from './scene';
import { clamp, lerp, ramp } from './utils';

function tile(size: number, texels: Uint8Array<ArrayBuffer>) {
  const t = new THREE.DataTexture(texels, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = ANISO;
  t.needsUpdate = true;
  return t;
}
const byte = (x: number) => clamp(Math.round(x * 255), 0, 255);

/** Fills a square texture from samplers over 0..1. */
function bake(size: number, ...channels: [Sampler, Sampler, Sampler, Sampler]) {
  const texels = new Uint8Array(size * size * 4);
  for (let y = 0, k = 0; y < size; y++) for (let x = 0; x < size; x++) for (const c of channels) texels[k++] = byte(c(x / size, y / size));
  return tile(size, texels);
}

/** `open` replaces the usual measure of how far each point stands above its surroundings. */
export function relief(size: number, steepness: number, height: Sampler, mottle: Sampler, open?: Sampler) {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height(x / size, y / size);
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  const texels = new Uint8Array(size * size * 4);
  const REACH = [2, 5, 9];
  for (let y = 0, k = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const here = at(x, y);
      let around = 0;
      if (!open) for (const r of REACH) around += at(x - r, y) + at(x + r, y) + at(x, y - r) + at(x, y + r);
      texels[k++] = byte(0.5 + (at(x - 1, y) - at(x + 1, y)) * steepness);
      texels[k++] = byte(0.5 + (at(x, y - 1) - at(x, y + 1)) * steepness);
      texels[k++] = byte(open ? open(x / size, y / size) : 0.8 + (here - around / (4 * REACH.length)) * 2.2);
      texels[k++] = byte(mottle(x / size, y / size));
    }
  return tile(size, texels);
}

/** Weathered stone: broad lumps, a web of cracks, and grit. */
export function rockRelief() {
  const lumps = fbm(5, 5, 6, 11);
  const plates = cells(7, 7, 23);
  const chips = cells(19, 19, 31);
  const warp = fbm(6, 6, 3, 47);
  const mottle = fbm(4, 4, 6, 59);
  return relief(
    512,
    4.5,
    (u, v) => {
      const bend = (warp(u, v) - 0.5) * 0.14;
      const crack = ramp(0, 0.09, plates.border(u + bend, v - bend));
      const chip = ramp(0, 0.35, chips.border(u - bend, v + bend));
      return lumps(u, v) * 0.75 + crack * 0.16 + chip * 0.09;
    },
    (u, v) => ramp(0.25, 0.75, mottle(u, v)),
  );
}

/** Reptile skin: pebbles with creases between them. */
export function skinRelief() {
  const pebbles = cells(20, 20, 5);
  const grain = cells(61, 61, 9);
  const mottle = fbm(5, 5, 5, 71);
  return relief(
    512,
    5,
    (u, v) => 0.5 * ramp(0, 0.45, pebbles.border(u, v)) + 0.12 * ramp(0, 0.5, grain.border(u, v)),
    (u, v) => ramp(0.2, 0.8, mottle(u, v)),
  );
}

/**
 * Cloud shapes. Red: heaped, cauliflower tops. Green: smaller billows. Blue: torn wisps. Alpha: broad swells.
 */
export function cloudShapes() {
  const [big, middle, small] = [cells(5, 5, 3), cells(11, 11, 13), cells(23, 23, 29)];
  const [fine, finest] = [cells(16, 16, 37), cells(37, 37, 41)];
  const warp = fbm(4, 4, 4, 53);
  const wisps = fbm(8, 8, 6, 61);
  const swell = fbm(3, 3, 3, 67);
  const heap = (d: number) => 1 - Math.min(1, d * d * 1.3);
  return bake(
    512,
    (u, v) => {
      const bend = (warp(u, v) - 0.5) * 0.16;
      return 0.58 * heap(big.near(u + bend, v - bend)) + 0.28 * heap(middle.near(u - bend, v)) + 0.14 * heap(small.near(u, v + bend));
    },
    (u, v) => 0.65 * heap(fine.near(u, v)) + 0.35 * heap(finest.near(u, v)),
    (u, v) => lerp(-0.2, 1.2, wisps(u, v)),
    (u, v) => ramp(0.2, 0.8, swell(u, v)),
  );
}
