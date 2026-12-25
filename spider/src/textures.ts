/** Relief, computed once at load. Nothing is downloaded. */
import * as THREE from 'three';
import { cells, fbm, type Sampler } from './noise';
import { ANISO } from './scene';
import { clamp, ramp, smooth } from './utils';

const SIZE = 512;
type Rgba = readonly [r: number, g: number, b: number, a: number];

/** Fills a tiling texture from values between 0 and 1, given where each texel is in the data. */
function paintTexture(texel: (i: number) => Rgba) {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const c = texel(i);
    for (let k = 0; k < 4; k++) data[i * 4 + k] = clamp(c[k], 0, 1) * 255 + 0.5;
  }
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = ANISO;
  t.needsUpdate = true;
  return t;
}

function heightField(height: Sampler) {
  const field = new Float32Array(SIZE * SIZE);
  for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i++) field[i] = height((x + 0.5) / SIZE, (y + 0.5) / SIZE);
  return field;
}

/** Red and green: slope. Blue and alpha: whatever the material wants to know about each point. */
function relief(height: Sampler, strength: number, blue: (h: number, tone: number) => number, alpha: (h: number, tone: number) => number, tone: Sampler) {
  const field = heightField(height);
  const tones = heightField(tone);
  return paintTexture((i) => {
    const x = i % SIZE;
    const row = i - x;
    const dx = (field[row + ((x + 1) % SIZE)] - field[row + ((x + SIZE - 1) % SIZE)]) * strength;
    const dy = (field[(i + SIZE) % field.length] - field[(i - SIZE + field.length) % field.length]) * strength;
    const n = 1 / Math.hypot(dx, dy, 1);
    return [0.5 - dx * n * 0.5, 0.5 - dy * n * 0.5, blue(field[i], tones[i]), alpha(field[i], tones[i])];
  });
}

/** Hard shell for `surface`: rounded granules of two sizes over gentle dents. Blue: how open. Alpha: broad mottling. */
function bakeShell() {
  const dents = fbm(5, 5, 3, 14);
  const large = cells(26, 26, 3);
  const small = cells(72, 72, 8);
  const height: Sampler = (u, v) => {
    const grain = 1 - (large.near(u, v) / 0.42) ** 2;
    const dust = 1 - (small.near(u, v) / 0.5) ** 2;
    return 0.34 + 0.2 * dents(u, v) + 0.4 * Math.sqrt(Math.max(0, grain)) + 0.14 * Math.max(0, dust);
  };
  return relief(height, 1.5, (h) => h, (_h, tone) => tone, fbm(4, 4, 3, 21));
}
export const shellRelief = { texture: bakeShell(), scale: 1.9, strength: 0.5 };

/** Coarse grains for bark and leaves. Blue and alpha as above. */
function bakeGrain() {
  const grains = cells(110, 110, 71);
  const pits = cells(23, 23, 72);
  const dents = fbm(9, 9, 4, 73);
  const height: Sampler = (u, v) => 0.3 + 0.35 * smooth(1 - grains.near(u, v) * 1.25) + 0.5 * dents(u, v) - 0.4 * ramp(0.2, 0.06, pits.near(u, v));
  return relief(height, 1.2, (h) => 0.45 + 0.6 * h, (_h, tone) => tone, fbm(170, 170, 2, 74));
}
export const grainRelief = { texture: bakeGrain(), scale: 1.4, strength: 0.7 };

/** Silk wound in two directions, one layer over another. */
function bakeSilk() {
  const layers = [
    { fibres: fbm(4, 74, 2, 81), slant: 1 },
    { fibres: fbm(4, 61, 2, 82), slant: -1 },
    { fibres: fbm(3, 90, 2, 83), slant: 2 },
  ];
  const height: Sampler = (u, v) => Math.max(...layers.map(({ fibres, slant }) => fibres(u, v + slant * u)));
  return relief(height, 1.5, (h) => ramp(0.35, 0.95, h), (h) => h, fbm(4, 4, 2, 84));
}
export const silkRelief = { texture: bakeSilk(), scale: 1.6, strength: 0.8 };
