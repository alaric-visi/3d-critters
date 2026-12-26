/**
 * SHAPE OF THE LOG
 * One height map for everything: the bark's surface and shading, where feet land, and where moss grows.
 * Positions are given as `turn` (angle around the log from the top) or `x` (across), and `s` (along).
 */
import { cells, fbm } from '../noise';
import { tiling } from '../textures';
import { TAU, V3, bell, clamp, lerp, mod, ramp, smooth } from '../utils';
import { MYCENA, PERIOD, RADIUS, SLIME, along, pathAt } from './sites';

const WIDE = 896;
const LONG = 1408;
const ROUND = TAU * RADIUS;

/* ---------- height ---------- */

const height = new Float32Array(WIDE * LONG);
const bare = new Uint8Array(WIDE * LONG);
{
  const plates = cells(33, 12, 3);
  const warp = fbm(14, 22, 4, 11);
  const swell = fbm(9, 11, 2, 23);
  const strings = fbm(150, 24, 2, 29);
  const rot = fbm(9, 13, 4, 31);
  for (let j = 0, i = 0; j < LONG; j++)
    for (let k = 0; k < WIDE; k++, i++) {
      const [u, v] = [(k + 0.5) / WIDE, (j + 0.5) / LONG];
      const bend = warp(u, v) - 0.5;
      /** 0 in the furrow between two plates of bark, 1 on top of one. */
      const plate = smooth(plates.border(u + 0.045 * bend, v + 0.06 * bend) / 0.2);
      // Where the bark has fallen off, softer wood shows below it.
      const gone = ramp(0.585, 0.615, rot(u, v));
      const bark = 0.095 * plate + 0.035 * strings(u, v);
      height[i] = 0.17 * (swell(u, v) - 0.5) + lerp(bark, 0.018 * strings(v, u), gone) - 0.07;
      bare[i] = 255 * gone;
    }
}
const texel = (k: number, j: number) => height[mod(j, LONG) * WIDE + mod(k, WIDE)];
/** Height of the bark above the log's radius. */
function reliefAt(turn: number, s: number) {
  const x = (turn / TAU) * WIDE - 0.5;
  const y = (s / PERIOD) * LONG - 0.5;
  const [k, j] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - k, y - j];
  return lerp(lerp(texel(k, j), texel(k + 1, j), fx), lerp(texel(k, j + 1), texel(k + 1, j + 1), fx), fy);
}

const turnAt = (x: number) => Math.asin(clamp(x / RADIUS, -0.99, 0.99));
/** Height of the bark above the top of a smooth log, at a distance to the side. */
export function heightAt(x: number, s: number) {
  const r = RADIUS + reliefAt(turnAt(x), s);
  return Math.sqrt(Math.max(0, r * r - x * x)) - RADIUS;
}
/** A point standing `lift` off the bark, along the log from `from`. */
export const onLog = (turn: number, s: number, lift = 0, from = 0) => {
  const r = RADIUS + reliefAt(turn, s) + lift;
  return V3(Math.sin(turn) * r, Math.cos(turn) * r - RADIUS, s - from);
};
export const outwards = (turn: number) => V3(Math.sin(turn), Math.cos(turn), 0);

/** Steepest slope the texture can hold. */
export const STEEPEST = 2;
/** Red and green: slope around and along the log. Blue: how open each point is. Alpha: bare wood. */
function shapeMap() {
  const data = new Uint8Array(WIDE * LONG * 4);
  const pack = (slope: number) => 127.5 + 127.5 * clamp(slope / STEEPEST, -1, 1);
  const [stepX, stepY] = [(2 * ROUND) / WIDE, (2 * PERIOD) / LONG];
  for (let j = 0, i = 0; j < LONG; j++)
    for (let k = 0; k < WIDE; k++, i++) {
      const [left, right, back, front] = [texel(k - 1, j), texel(k + 1, j), texel(k, j - 1), texel(k, j + 1)];
      // Lower than its wider surroundings means shaded.
      const around = (texel(k - 5, j) + texel(k + 5, j) + texel(k, j - 5) + texel(k, j + 5)) / 4;
      const open = clamp(0.75 + (height[i] - around) * 11, 0, 1);
      data[i * 4] = pack((right - left) / stepX);
      data[i * 4 + 1] = pack((front - back) / stepY);
      data[i * 4 + 2] = 255 * open;
      data[i * 4 + 3] = bare[i];
    }
  return tiling(data, WIDE, LONG);
}
export const SHAPE_MAP = shapeMap();

/* ---------- cover ---------- */

const mossy = fbm(13, 19, 3, 61);
const crusty = fbm(17, 26, 3, 67);
/** How thickly moss grows, 0 to 1. It keeps off the path, the slime and the mushrooms' feet. */
export function mossAt(turn: number, s: number) {
  const [u, v] = [turn / TAU, s / PERIOD];
  const aside = Math.abs(turn * RADIUS - pathAt(s));
  const clear = SLIME.reduce((k, site) => Math.min(k, ramp(0.5, 0.75, Math.hypot(along(site.s, s), (turn - site.turn) * RADIUS) / site.size)), 1);
  // Thicker towards the damp flanks.
  return ramp(0.55, 0.64, mossy(u, v) + 0.05 * ramp(1, 3, aside)) * ramp(0.42, 0.85, aside) * clear;
}
/** Light that reaches the bark from the mushrooms. */
export const glowAt = (turn: number, s: number) =>
  MYCENA.reduce((sum, site) => sum + site.size * bell(Math.hypot(along(site.s, s), (turn - site.turn) * RADIUS), 0.62), 0);

/** Red: moss. Green: lichen. Blue: mushroom light. */
function coverMap() {
  const [w, h] = [256, 384];
  const data = new Uint8Array(w * h * 4);
  for (let j = 0, i = 0; j < h; j++)
    for (let k = 0; k < w; k++, i += 4) {
      const [u, v] = [(k + 0.5) / w, (j + 0.5) / h];
      const [turn, s] = [(u > 0.5 ? u - 1 : u) * TAU, v * PERIOD];
      data.set([255 * mossAt(turn, s), 255 * crusty(u, v), 255 * Math.min(1, glowAt(turn, s)), 255], i);
    }
  return tiling(data, w, h);
}
export const COVER_MAP = coverMap();
