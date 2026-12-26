/**
 * The form of the leaf. It scrolls under the animal, so places on it are given as `x` across and `s` along, where
 * s = z + scroll. The same sums are done here for feet and in GLSL for drawing.
 */
import * as THREE from 'three';
import { TAU, bell, glsl, ramp } from '../utils';
import { uScroll } from '../world';

/** Everything on the leaf repeats after this far. */
export const PERIOD = 40;
/** Half the length and width drawn. */
export const REACH = 16;
export const HALF_WIDTH = 5;
/** Loose things shrink away over this distance before the end of the leaf. */
const FADE = 2;

/** How far the sides hang, a raised midrib, and two slanting waves along the length. */
const DROOP = 0.032;
export const MIDRIB = { at: -2.2, height: 0.13, width: 0.32 };
const WAVES = [
  { height: 0.055, pace: (TAU / PERIOD) * 7, slant: 0.5 },
  { height: 0.03, pace: (TAU / PERIOD) * 17, slant: -1.1 },
];

export const heightAt = (x: number, s: number) =>
  WAVES.reduce((sum, { height, pace, slant }) => sum + height * Math.sin(pace * s + slant * x), MIDRIB.height * bell(x - MIDRIB.at, MIDRIB.width) - DROOP * x * x);

export function normalAt(x: number, s: number, out: THREE.Vector3) {
  const e = 0.05;
  return out.set(heightAt(x - e, s) - heightAt(x + e, s), 2 * e, heightAt(x, s - e) - heightAt(x, s + e)).normalize();
}
/** Slope between two points along the leaf, used to lay a body across it. */
export const pitchBetween = (x: number, s0: number, s1: number) => Math.atan2(heightAt(x, s1) - heightAt(x, s0), s1 - s0);

/** Nearest copy of a place on the repeating leaf, as z in the scene. */
export function zOf(s: number) {
  const z = (((s - uScroll.value + REACH) % PERIOD) + PERIOD) % PERIOD;
  return z - REACH;
}
/** Shrinks things to nothing before they reach the end of the leaf. */
export const inView = (z: number) => ramp(REACH, REACH - FADE, Math.abs(z));

/** `leafZ` and `inView` match `zOf` and `inView` above. */
export const SHAPE_GLSL = `
uniform float uScroll;
float leafHeight(vec2 at) {
  float rib = (at.x - (${glsl(MIDRIB.at)})) / ${glsl(MIDRIB.width)};
  return ${WAVES.map(({ height, pace, slant }) => `${glsl(height)} * sin(${glsl(pace)} * at.y + (${glsl(slant)}) * at.x)`).join(' + ')} + ${glsl(MIDRIB.height)} * exp(-rib * rib) - ${glsl(DROOP)} * at.x * at.x;
}
vec3 leafNormal(vec2 at) {
  vec2 e = vec2(0.05, 0.0);
  return normalize(vec3(leafHeight(at - e.xy) - leafHeight(at + e.xy), 0.1, leafHeight(at - e.yx) - leafHeight(at + e.yx)));
}
float leafZ(float s) { return mod(s - uScroll + ${glsl(REACH)}, ${glsl(PERIOD)}) - ${glsl(REACH)}; }
float inView(float z) { return smoothstep(${glsl(REACH)}, ${glsl(REACH - FADE)}, abs(z)); }
`;
