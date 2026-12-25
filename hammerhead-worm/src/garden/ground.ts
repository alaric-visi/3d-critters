/** The height of the ground. Everything that touches it asks here. */
import { V3, bell, clamp, lerp, ramp, smooth } from '../utils';

/** Gently rolling soil, with nothing on it. */
export const soilHeight = (x: number, z: number) =>
  0.1 * Math.sin(x * 0.55 + 0.3) * Math.sin(z * 0.47 + 1.1) + 0.04 * Math.sin(x * 1.7 + z * 1.3) + 0.015 * Math.sin(x * 4.1 - z * 3.7);

/** The earthworm's hole. `open` runs from 0, filled in, to 1. */
export const burrow = { x: 0, z: 0, open: 0 };
export const BURROW_RADIUS = 0.13;
const DEPTH = 0.65;
/** Past this the soil is undisturbed. */
export const BURROW_REACH = 0.4;

export function burrowHeight(d: number) {
  const wall = smooth(1 - d / BURROW_RADIUS);
  const rim = 0.045 * bell(d - 0.19, 0.06) * ramp(BURROW_REACH, 0.28, d);
  return burrow.open * (rim - DEPTH * wall);
}

/* ---------- things lying on the soil ---------- */

/** Their heights are kept as a map, so that asking costs the same however many there are. */
const HALF = 9;
const CELLS = 600;
const PER_UNIT = CELLS / (2 * HALF);
const cover = new Float32Array(CELLS * CELLS);

/** `top` gives the height above the soil, or 0 beyond the edge. Nothing lies further than `reach` from (x, z). */
export function addCover(x: number, z: number, reach: number, top: (x: number, z: number) => number) {
  const cell = (at: number) => clamp(Math.round((at + HALF) * PER_UNIT), 0, CELLS - 1);
  for (let j = cell(z - reach); j <= cell(z + reach); j++)
    for (let i = cell(x - reach); i <= cell(x + reach); i++)
      cover[j * CELLS + i] = Math.max(cover[j * CELLS + i], top(i / PER_UNIT - HALF, j / PER_UNIT - HALF));
}

function coverAt(x: number, z: number) {
  const u = (x + HALF) * PER_UNIT;
  const v = (z + HALF) * PER_UNIT;
  if (!(u >= 0 && v >= 0 && u < CELLS - 1 && v < CELLS - 1)) return 0;
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const k = j * CELLS + i;
  return lerp(lerp(cover[k], cover[k + 1], u - i), lerp(cover[k + CELLS], cover[k + CELLS + 1], u - i), v - j);
}

export function heightAt(x: number, z: number) {
  const d = Math.hypot(x - burrow.x, z - burrow.z);
  return soilHeight(x, z) + (d < BURROW_REACH ? burrowHeight(d) : coverAt(x, z));
}

/** The same, for something long enough to bridge the burrow instead of dropping in. */
export const spanAt = (x: number, z: number) => Math.max(soilHeight(x, z), heightAt(x, z));

interface Obstacle {
  x: number;
  z: number;
  r: number;
}
/** Things too tall to climb. */
const obstacles: Obstacle[] = [];
export const avoid = (x: number, z: number, r: number) => obstacles.push({ x, z, r });
const LOOK_AHEAD = 1.3;
const BERTH = 0.34;
/** How hard to turn to miss what lies ahead: -1 to 1, or 0 when the way is clear. */
export function dodge(x: number, z: number, heading: number, things: readonly Obstacle[] = obstacles) {
  let turn = 0;
  for (const o of things) {
    const [dx, dz] = [o.x - x, o.z - z];
    const ahead = dx * Math.cos(heading) + dz * Math.sin(heading);
    const beside = dz * Math.cos(heading) - dx * Math.sin(heading);
    if (ahead < -0.1 || ahead > LOOK_AHEAD || Math.abs(beside) > o.r + BERTH) continue;
    const urgency = (1 - Math.abs(beside) / (o.r + BERTH)) * (1 - Math.max(0, ahead) / LOOK_AHEAD);
    if (urgency > Math.abs(turn)) turn = beside > 0 ? -urgency : urgency;
  }
  return turn;
}
/** A body lying on the ground, as things to be dodged. */
export const asObstacles = (at: readonly { x: number; z: number }[], r: number): Obstacle[] => at.map(({ x, z }) => ({ x, z, r }));

export const onSoil = (x: number, z: number, lift = 0) => V3(x, soilHeight(x, z) + lift, z);
