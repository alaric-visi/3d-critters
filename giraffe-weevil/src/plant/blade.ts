/**
 * BLADE
 * The shape of a leaf at any moment of being rolled, for both the processor (which places feet on it) and the
 * graphics chip (which draws it). The roll is a spiral with an exact formula, so nothing is rebuilt per frame.
 */
import * as THREE from 'three';
import { clamp } from '../utils';

/** Length, greatest half-width and radius of the roll's outer turn. */
export const LEAF = { L: 5, W: 0.9, R0: 0.22 };
/** How fast the spiral tightens, per radian. */
const TIGHTEN = 0.03;
/** Upward tilt of each half, like an open book. */
const TILT = 0.07;

/** Half-width at a distance from the stalk. */
export const leafHalf = (b: number) =>
  LEAF.W * Math.sin(Math.PI * clamp((b / LEAF.L) * 0.95 + 0.05, 0, 1)) ** 0.6 * (1 - (0.12 * b) / LEAF.L);
/** Height of the flat blade at a sideways offset. */
export const leafY = (x: number) => TILT * Math.abs(x);

/** What part of the leaf exists and how much of it is rolled, laid out for shaders. */
export class LeafShape extends THREE.Vector4 {
  constructor(length: number, rolled = 0) {
    super();
    this.become(0, length, rolled, LEAF.L);
  }
  /** Runs from `start` to `end`, with the last `rolled` of it rolled up. Growth beyond `cut` is new. */
  become(start: number, end: number, rolled: number, cut: number) {
    return this.set(start, end, rolled, cut);
  }
}

const f = (x: number) => x.toFixed(5);
/** `leaf` is a `LeafShape`; `at` is distance from the stalk, then -1..1 from edge to edge. */
export const BLADE_GLSL = `
float leafHalf(vec4 leaf, float b) {
  float t = clamp(b / ${f(LEAF.L)} * 0.95 + 0.05, 0.0, 1.0);
  float w = ${f(LEAF.W)} * pow(max(sin(3.14159265 * t), 0.0), 0.6) * (1.0 - 0.12 * b / ${f(LEAF.L)});
  // Narrows into the stalk.
  w *= mix(0.05, 1.0, sqrt(smoothstep(-0.02, 0.4, b)));
  // New growth comes to a point of its own until it reaches full length.
  float tip = clamp((leaf.y - b) / clamp((leaf.y - leaf.w) * 1.2, 0.02, 0.9), 0.0, 1.0);
  return w * mix(1.0, pow(tip, 0.6), clamp((${f(LEAF.L)} - leaf.y) / 0.8, 0.0, 1.0) * step(leaf.w, leaf.y - 0.01));
}
/** Angle wound around the roll; 0 where the leaf is still flat. */
float leafTurn(vec4 leaf, float b) {
  return (1.0 - exp(-${f(TIGHTEN / LEAF.R0)} * max(b - leaf.y + leaf.z, 0.0))) / ${f(TIGHTEN)};
}
vec3 leafPoint(vec4 leaf, vec2 at) {
  float b = at.x, a = at.y;
  float edge = a * a * a * a;
  float w = leafHalf(leaf, b) * a;
  float turn = leafTurn(leaf, b);
  float rolling = min(turn, 1.0);
  float lift = ${f(TILT)} * abs(w) * exp(-1.5 * turn) + 0.004 * sin(b * 3.1 + a) + edge * 0.018 * sin(b * 8.3 + a * 2.0) * (1.0 - 0.6 * rolling);
  // Rolled layers buckle a little and never line up exactly.
  lift += rolling * (0.006 * sin(b * 5.3 + a * 4.0) + 0.004 * sin(b * 13.0 - a * 7.0));
  float r = ${f(LEAF.R0)} * (1.0 - ${f(TIGHTEN)} * turn) - lift;
  float flatZ = min(b, leaf.y - leaf.z);
  return vec3(w + rolling * 0.012 * sin(turn * 1.7), ${f(LEAF.R0)} - r * cos(turn), flatZ + r * sin(turn));
}
/** Axes at a point: across the blade, out of its upper side, and towards the tip. */
void leafFrame(vec4 leaf, vec2 at, out vec3 across, out vec3 up, out vec3 along) {
  along = leafPoint(leaf, at + vec2(0.01, 0.0)) - leafPoint(leaf, at - vec2(0.01, 0.0));
  across = leafPoint(leaf, at + vec2(0.0, 0.02)) - leafPoint(leaf, at - vec2(0.0, 0.02)) + vec3(1e-5, 0.0, 0.0);
  up = normalize(cross(along, across));
  along = normalize(along);
  across = cross(up, along);
}
`;
