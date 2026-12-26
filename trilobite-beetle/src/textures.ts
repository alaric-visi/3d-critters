/** Relief, computed once at load. Nothing is downloaded. */
import * as THREE from 'three';
import { cells, fbm, type Sampler } from './noise';
import { ANISO } from './scene';
import { ramp, smooth } from './utils';

/** Bytes as a texture that wraps, with mipmaps. */
export function tiling(data: Uint8Array<ArrayBuffer>, width: number, height: number) {
  const t = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = ANISO;
  t.needsUpdate = true;
  return t;
}

/**
 * A tiling texture made from a height between 0 and 1.
 * Red and green: slope. Blue: how open each point is. Alpha: broad mottling.
 */
function relief(size: number, strength: number, height: Sampler, mottle: Sampler) {
  const field = new Float32Array(size * size);
  const at = (i: number) => (i + 0.5) / size;
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) field[i] = height(at(x), at(y));
  const data = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i++) {
      const row = y * size;
      const dx = (field[row + ((x + 1) % size)] - field[row + ((x + size - 1) % size)]) * strength;
      const dy = (field[((y + 1) % size) * size + x] - field[((y + size - 1) % size) * size + x]) * strength;
      const n = 127.5 / Math.hypot(dx, dy, 1);
      data.set([127.5 + dx * n, 127.5 + dy * n, 255 * Math.min(1, field[i]), 255 * mottle(at(x), at(y))], i * 4);
    }
  return tiling(data, size, size);
}

/** Armour: crowded rounded granules, with a few larger ones, over faint wrinkles. */
function cuticle() {
  const granules = cells(38, 38, 3);
  const warts = cells(13, 13, 17);
  const wrinkles = fbm(9, 9, 4, 5);
  return relief(
    512,
    3,
    (u, v) => 0.45 * ramp(0.62, 0.12, granules.near(u, v)) + 0.3 * ramp(0.36, 0.1, warts.near(u, v)) + 0.25 * wrinkles(u, v),
    fbm(5, 5, 4, 9),
  );
}

/** Bark: stringy fibres along the log, with splits between them and scabs of crust. */
function fibres() {
  const strings = fbm(30, 5, 3, 31);
  const splits = cells(15, 3, 37);
  const crust = cells(31, 31, 41);
  const warp = fbm(4, 4, 3, 43);
  return relief(
    512,
    4.5,
    (u, v) => {
      const bend = 0.07 * warp(u, v);
      const split = smooth(splits.border(u + bend, v + 0.5 * bend) / 0.24);
      return 0.6 * ramp(0.25, 0.75, strings(u + bend, v)) + 0.16 * split + 0.12 * ramp(0.6, 0.1, crust.near(u, v)) + 0.12 * warp(v, u);
    },
    fbm(6, 6, 4, 47),
  );
}

export const CUTICLE = cuticle();
export const FIBRES = fibres();

export function canvas2d(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d')!;
}
