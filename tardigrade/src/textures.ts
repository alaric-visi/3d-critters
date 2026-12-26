/** Relief, computed once at load. Nothing is downloaded. */
import * as THREE from 'three';
import { cells, fbm, type Sampler } from './noise';
import { ANISO } from './scene';
import { TAU, ramp, smooth } from './utils';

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
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = ANISO;
  t.needsUpdate = true;
  return t;
}

/** Cuticle: crowded low bumps between a net of fine wrinkles. */
function cuticle() {
  const bumps = cells(26, 26, 3);
  const grains = cells(61, 61, 17);
  const wrinkles = cells(9, 9, 7);
  const warp = fbm(8, 8, 3, 5);
  return relief(
    512,
    3.2,
    (u, v) => {
      const bend = 0.09 * warp(u, v);
      const net = smooth(wrinkles.border(u + bend, v - bend) / 0.28);
      return 0.42 * net + 0.34 * ramp(0.62, 0.1, bumps.near(u, v)) + 0.12 * ramp(0.6, 0.1, grains.near(u, v)) + 0.12 * warp(v, u);
    },
    fbm(5, 5, 4, 9),
  );
}

/** Crossing swells for the water. */
function ripples() {
  const chop = fbm(6, 6, 3, 21);
  const wave = (u: number, v: number, a: number, b: number, phase: number) => 0.5 + 0.5 * Math.sin(TAU * (a * u + b * v) + phase);
  return relief(
    256,
    5,
    (u, v) => 0.3 * wave(u, v, 2, 1, 0) + 0.2 * wave(u, v, -1, 3, 2) + 0.12 * wave(u, v, 4, -3, 1) + 0.38 * chop(u, v),
    chop,
  );
}

export const CUTICLE = cuticle();
export const RIPPLES = ripples();

export function canvas2d(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d')!;
}
