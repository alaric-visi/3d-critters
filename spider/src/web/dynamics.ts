/**
 * WEB DYNAMICS
 * How far each point of the web is pushed towards the viewer: a breeze, ripples spreading from strikes and plucks, and the
 * pull of whatever holds on to it. Worked out the same way here and in shaders, so feet and prey stay on their threads.
 */
import * as THREE from 'three';
import { uTime } from '../scene';
import { clamp, ramp } from '../utils';

/** Beyond this distance from the hub nothing moves. */
const STILL = 3.9;
const RIPPLES = 6;
const LASTS = 4;
/** Eight feet and the prey. */
const PULLS = 9;
const PREY = PULLS - 1;

/** x, y, time it began, strength. */
const ripples = Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0));
/** x, y, strength. */
const pulls = Array.from({ length: PULLS }, () => new THREE.Vector3());
export const webUniforms = { uTime, uRipples: { value: ripples }, uPulls: { value: pulls } };

let next = 0;
export function ripple(x: number, y: number, strength: number) {
  ripples[next].set(x, y, uTime.value, strength);
  next = (next + 1) % RIPPLES;
}
export const pullFoot = (i: number, x: number, y: number, strength: number) => pulls[i].set(x, y, strength);
export const pullPrey = (x: number, y: number, strength: number) => pulls[PREY].set(x, y, strength);

export function webDisp(x: number, y: number) {
  const t = uTime.value;
  let d = 0.1 * Math.sin(t * 0.6 + x * 0.35) * Math.sin(t * 0.45 + y * 0.3 + 1);
  for (const { x: rx, y: ry, z: began, w: strength } of ripples) {
    const age = t - began;
    if (age < 0 || age > LASTS) continue;
    const away = Math.hypot(x - rx, y - ry);
    d += strength * Math.sin(away * 7 - age * 16) * Math.exp(-age * 1.6 - away * 0.7) * ramp(0, 0.5, age * 3 - away);
  }
  for (const { x: px, y: py, z: strength } of pulls) d += strength * Math.exp(-14 * ((x - px) ** 2 + (y - py) ** 2));
  return d * clamp(1 - Math.hypot(x, y) / STILL, 0, 1);
}

export const WEB_GLSL = `
uniform vec4 uRipples[${RIPPLES}];
uniform vec3 uPulls[${PULLS}];
float webDisp(vec2 p) {
  float d = 0.1 * sin(uTime * 0.6 + p.x * 0.35) * sin(uTime * 0.45 + p.y * 0.3 + 1.0);
  for (int i = 0; i < ${RIPPLES}; i++) {
    vec4 r = uRipples[i];
    float age = uTime - r.z;
    if (age < 0.0 || age > ${LASTS.toFixed(1)}) continue;
    float away = distance(p, r.xy);
    d += r.w * sin(away * 7.0 - age * 16.0) * exp(-age * 1.6 - away * 0.7) * smoothstep(0.0, 0.5, age * 3.0 - away);
  }
  for (int i = 0; i < ${PULLS}; i++) {
    vec2 off = p - uPulls[i].xy;
    d += uPulls[i].z * exp(-14.0 * dot(off, off));
  }
  return d * clamp(1.0 - length(p) / ${STILL.toFixed(2)}, 0.0, 1.0);
}
`;
