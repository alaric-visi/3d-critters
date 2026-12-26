/** The shape of the skin: one surface from snout to tail, with the legs growing out of it. */
import * as THREE from 'three';
import { V3, bell, clamp, lerp, ramp, smooth } from '../utils';
import { meshOf } from './mesher';
import { LENGTH, LEG_PLANS, attach, legPull } from './rig';

const HALF = LENGTH / 2;

/* ---------- trunk ---------- */

/** Half-width along the body, tail to lips. */
const OUTLINE = [
  [-1.45, 0], [-1.435, 0.1], [-1.38, 0.21], [-1.26, 0.33], [-1.08, 0.43], [-0.85, 0.5], [-0.5, 0.55], [-0.15, 0.565], [0.2, 0.55],
  [0.5, 0.52], [0.74, 0.465], [0.94, 0.4], [1.1, 0.325], [1.22, 0.24], [1.32, 0.17], [1.4, 0.132], [1.45, 0.115],
] as const;
/** Folds between the plump segments, then shallower ones across them. */
const FOLDS = [
  { z: 0.9, depth: 0.1, width: 0.05 },
  { z: 0.37, depth: 0.125, width: 0.055 },
  { z: -0.2, depth: 0.125, width: 0.055 },
  { z: -0.78, depth: 0.12, width: 0.055 },
  { z: 1.17, depth: 0.06, width: 0.03 },
  { z: 0.64, depth: 0.035, width: 0.03 },
  { z: 0.09, depth: 0.04, width: 0.03 },
  { z: -0.49, depth: 0.04, width: 0.03 },
  { z: -1.06, depth: 0.04, width: 0.03 },
];
const STEPS = 1024;
const tabulate = (value: (z: number) => number) => Float32Array.from({ length: STEPS + 1 }, (_, i) => value((i / STEPS) * LENGTH - HALF));
const look = (table: Float32Array, z: number) => {
  const at = clamp(((z + HALF) / LENGTH) * STEPS, 0, STEPS - 1e-3);
  const i = at | 0;
  return table[i] + (table[i + 1] - table[i]) * (at - i);
};
const curve = new THREE.SplineCurve(OUTLINE.map(([z, r]) => new THREE.Vector2(z, r))).getPoints(2000);
let cursor = 0;
const plain = tabulate((z) => {
  while (cursor < curve.length - 2 && curve[cursor + 1].x < z) cursor++;
  const [a, b] = [curve[cursor], curve[cursor + 1]];
  return Math.max(0, lerp(a.y, b.y, clamp((z - a.x) / (b.x - a.x || 1), 0, 1)));
});
const pinch = tabulate((z) => FOLDS.reduce((sum, f) => sum + f.depth * bell(z - f.z, f.width) - 0.25 * f.depth * bell(z - f.z, f.width * 3.5), 0));
const lean = tabulate((z) => (look(plain, z + 0.004) - look(plain, z - 0.004)) / 0.008);

/** Half-width of the trunk, for placing things inside it. */
export const girthAt = (z: number) => look(plain, z);
/** The body is a little flatter underneath. */
export const ROOF = 0.94;
export const BELLY = 0.8;

const blend = (a: number, b: number, k: number) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const carve = (a: number, hole: number, k: number) => -blend(-a, hole, k);

function trunk(x: number, y: number, z: number) {
  const flat = y / (y > 0 ? ROOF : BELLY);
  const out = Math.hypot(x, flat);
  // Folds sweep back down the sides and fade out underneath.
  const back = z + 0.16 * x * x + 0.012 * Math.sin(9 * y + 4 * z);
  const depth = 0.35 + 0.65 * smooth((flat / (out + 1e-6) + 0.75) / 1.1);
  const slope = clamp(look(lean, z), -3, 3);
  const r = look(plain, z) * (1 - look(pinch, back) * depth) + 0.006 * Math.sin(8 * x + 3 * z) * Math.sin(7 * y + 5 * z);
  const side = (out - r) / Math.sqrt(1 + slope * slope);
  const end = Math.abs(z) - HALF;
  if (end > 0) return Math.hypot(Math.max(0, out - (z > 0 ? 0.115 : 0)), end);
  return Math.max(side, z > 0 ? end : -9);
}

/** Middle of the left eyespot, which is painted on the skin. */
export const EYE = V3(0.268, 0.165, 1.04);
const LIPS = { z: 1.435, ring: 0.088, thick: 0.034, mouth: 0.056 };
function snout(d: number, x: number, y: number, z: number) {
  if (z < 1.2) return d;
  const out = Math.hypot(x, y);
  const lips = Math.hypot(out - LIPS.ring, z - LIPS.z) - LIPS.thick;
  return carve(blend(d, lips, 0.04), Math.max(out - LIPS.mouth, 1.33 - z), 0.03);
}

/* ---------- legs ---------- */

const LEFT = LEG_PLANS.flatMap((plan, leg) => (plan.side > 0 ? [{ leg, hip: plan.hip, axis: plan.foot.clone().sub(plan.hip) }] : []));
const JOIN = 0.13;
/** Thick at the body, ringed, with a rounded tip. */
const legGirth = (t: number) => lerp(0.215, 0.118, Math.pow(t, 0.75)) * (1 + 0.06 * ramp(0.3, 0.5, t) * Math.cos(t * 21)) + 0.012 * bell(t - 0.98, 0.12);

/** What the last call to `distance` found: distances to trunk and nearest leg, which leg, and how far along it. */
const found = { trunk: 0, leg: 0, which: 0, t: 0 };

function distance(x: number, y: number, z: number) {
  const ax = Math.abs(x);
  found.trunk = snout(trunk(ax, y, z), ax, y, z);
  found.leg = Infinity;
  let d = found.trunk;
  for (const { leg, hip, axis } of LEFT) {
    if (Math.abs(z - hip.z - axis.z / 2) > 0.62) continue;
    const [px, py, pz] = [ax - hip.x, y - hip.y, z - hip.z];
    const t = clamp((px * axis.x + py * axis.y + pz * axis.z) / axis.lengthSq(), 0, 1);
    const apart = Math.hypot(px - axis.x * t, py - axis.y * t, pz - axis.z * t) - legGirth(t);
    d = blend(d, apart, JOIN);
    if (apart < found.leg) {
      found.leg = apart;
      found.which = x < 0 ? leg + 1 : leg;
      found.t = t;
    }
  }
  return d;
}

const OPEN_REACH = 0.08;

/** `aSkin`: how open each point is (0 in a deep fold), how much it belongs to a leg, and how far along that leg. */
export function skinGeometry(step: number) {
  const g = meshOf(distance, [-0.92, -0.72, -1.72], [0.92, 0.62, 1.56], step);
  const { position, normal } = g.attributes;
  const skin = new Float32Array(position.count * 3);
  attach(g, (p, i) => {
    distance(p.x, p.y, p.z);
    const { which, t } = found;
    const share = ramp(-0.09, 0.09, found.trunk - found.leg) * ramp(0.08, 0.42, t);
    const out = (k: number) => p.getComponent(k) + normal.array[i * 3 + k] * OPEN_REACH;
    skin.set([clamp(distance(out(0), out(1), out(2)) / OPEN_REACH, 0, 1), share, t], i * 3);
    return legPull(p.z, which, t, share);
  });
  g.setAttribute('aSkin', new THREE.BufferAttribute(skin, 3));
  return g;
}
