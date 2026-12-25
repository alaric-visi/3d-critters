/** The jumping legs: deep thighs ribbed in a herringbone where the muscle attaches, and long spiny shins. */
import * as THREE from 'three';
import { dim } from '../finish';
import { Part, ball, capped, grid, rodX } from '../geometry';
import type { Hair } from '../hair';
import { SIDES, TAU, V3, bell, clamp, lerp, makeRng, mixTint, ramp, smooth } from '../utils';
import { addSpine, bristles, type Limb } from './limbs';
import { COLOURS } from './rig';

const rng = makeRng(6677);

/* ---------- thigh ---------- */

/** Half the depth of the thigh, seen from the side: deep near the hip, slender towards the knee, which swells. */
const DEPTH = new THREE.SplineCurve(
  [
    [0, 0.085],
    [0.04, 0.14],
    [0.14, 0.198],
    [0.28, 0.2],
    [0.46, 0.152],
    [0.64, 0.1],
    [0.8, 0.067],
    [0.9, 0.072],
    [0.965, 0.09],
    [1, 0.072],
  ].map(([x, y]) => new THREE.Vector2(x, y)),
);
const depthTable = Array.from({ length: 401 }, (_, i) => DEPTH.getPoint(i / 400));
/** The curve is not evenly spaced along the thigh, so find the depth by position. */
function depthAt(t: number) {
  const i = Math.max(1, depthTable.findIndex(({ x }) => x >= t));
  const [a, b] = [depthTable[i - 1], depthTable[i]];
  return lerp(a.y, b.y, clamp((t - a.x) / Math.max(b.x - a.x, 1e-6), 0, 1));
}
const RIBS = 19;
/** Height of the keels that frame the ribs, as a fraction of the depth. */
const KEEL = 0.74;
/** Where the ribs are: between the keels, away from hip and knee. */
const ribbed = (t: number, level: number) => ramp(KEEL - 0.03, KEEL - 0.12, Math.abs(level)) * ramp(0.05, 0.1, t) * ramp(0.84, 0.76, t);
/** Each pair of ribs meets in a V on the midline, pointing to the knee. 1 on a rib, 0 between. */
function ribAt(t: number, level: number) {
  const along = t * RIBS + 1.15 * Math.abs(level);
  const phase = along - Math.floor(along);
  return smooth(1 - Math.abs(phase - 0.42) / 0.42) * (1 - 0.8 * bell(level, 0.045));
}

export function hindFemur(length: number): Limb {
  const part = new Part({ rough: 0.3, coat: 0.85, relief: 0.6 });
  /** How high up the side each vertex sits, -1..1, from the angle round the thigh. */
  const levelOf = (v: number) => {
    const c = Math.cos(v * TAU);
    // Rows crowd on to the broad flat faces, where the ribs are.
    return Math.sign(c) * (1 - (1 - Math.abs(c)) ** 0.82);
  };
  const thigh = grid(230, 84, (t, v) => {
    const level = levelOf(v);
    const side = -Math.sign(Math.sin(v * TAU)) || 1;
    const depth = depthAt(t) * (level > 0 ? 1.05 : 0.95);
    // Flat faces between the keels, then rounding quickly to the top and bottom edges.
    const width = depth * lerp(0.5, 0.8, ramp(0.6, 0.95, t));
    const outline = (1 - Math.abs(level) ** 3.4) ** 0.62;
    const keels = 0.011 * bell(Math.abs(level) - KEEL, 0.045) * ramp(0.02, 0.08, t) * ramp(0.94, 0.86, t);
    const groove = level < -0.86 ? 0.02 * ramp(0.2, 0.5, t) * bell(level + 1, 0.1) : 0;
    const z = width * outline + keels + ribbed(t, level) * (0.0105 * ribAt(t, level) - 0.006);
    const crest = level > 0.97 ? 0.008 * ramp(0.05, 0.15, t) * ramp(0.9, 0.8, t) : 0;
    const cap = Math.sqrt(1 - Math.max(0, 1 - t / 0.02, 1 - (1 - t) / 0.02) ** 2);
    // The broad end reaches a little past the hip.
    return V3(lerp(-0.045, length, t), (level * depth + crest + groove) * cap, side * z * cap);
  });
  part.add(thigh, ({ x, y }, _n, { x: t, y: v }) => {
    const level = levelOf(v);
    const inRibs = ribbed(t, level);
    const rib = ribAt(t, level);
    const keel = bell(Math.abs(level) - KEEL, 0.05) * ramp(0.02, 0.08, t);
    // Slanting dark bars over the top edge, and a black knee behind a pale ring.
    const bars = Math.max(...[0.24, 0.45, 0.65].map((at) => bell(t - at - 0.05 * level, 0.035))) * ramp(0.1, 0.75, level);
    const knee = ramp(0.905, 0.93, t);
    const ring = bell(t - 0.865, 0.022);
    const pale = Math.max(0.75 * keel, 0.6 * inRibs * rib, ring);
    const dark = Math.max(0.55 * inRibs * (1 - rib), 0.85 * bars, 0.92 * knee);
    const tone = mixTint(mixTint(COLOURS.thigh, COLOURS.trim, pale), COLOURS.stripe, dark);
    return {
      ...tone,
      glow: COLOURS.thigh.glow * (1 - 0.4 * knee),
      hue: lerp(COLOURS.thigh.hue, tone.hue, 0.35) + 0.05 * level,
      light: tone.light * (1 - 0.4 * ramp(0.05, 0, x / length)),
      open: (1 - 0.55 * inRibs * (1 - rib)) * (0.8 + 0.2 * ramp(-0.15, 0, y)),
    };
  });
  SIDES.forEach((s) => {
    // Crescent-shaped lobes cup the knee.
    part.add(ball(0.082, 0.056, 0.018, 16, 28), ({ x, y }) => ({ ...mixTint(COLOURS.stripe, COLOURS.thigh, 0.75 * ramp(0.3, 1, Math.hypot(x / 0.082, y / 0.056))), glow: 0.5 * COLOURS.thigh.glow, relief: 0.3 }), V3(length - 0.03, -0.028, s * 0.062));
  });
  return { shape: part.geometry(), hairs: fringe(length) };
}

/** Fine hairs along the upper and lower edges. */
function fringe(length: number) {
  const { rnd, rr } = rng;
  return Array.from({ length: 460 }, (): Hair => {
    const t = rr(0.06, 0.9);
    const up = rnd() < 0.5 ? 1 : -1;
    const lean = rr(-0.5, 0.5);
    const out = V3(0, up, lean).normalize();
    return { root: V3(t * length, up * depthAt(t) * 0.97, lean * 0.05), out, dir: V3(0.8, up, lean), length: rr(0.014, 0.036), radius: 0.0013, colour: dim(COLOURS.thigh, 1.1) };
  });
}

/* ---------- shin ---------- */

export function hindTibia(length: number): Limb {
  const radius = (t: number) => 0.049 * (1 - 0.24 * ramp(0, 0.35, t)) + 0.006 * ramp(0.7, 1, t) + 0.012 * bell(t - 0.985, 0.03) - 0.008 * bell(t - 0.06, 0.03);
  const part = new Part({ rough: 0.28, coat: 0.9, relief: 0.6 });
  part.add(
    rodX(length, capped(radius, 0.025, 0.018), { rings: 80, sides: 28, section: (a) => 1 - 0.1 * Math.abs(Math.sin(a)) + 0.06 * bell(Math.abs(a - Math.PI) - 2.6, 0.2) }),
    ({ x }) => {
      const t = x / length;
      const tone = mixTint(COLOURS.shin, COLOURS.trim, 0.85 * bell(t - 0.125, 0.035));
      return { ...tone, glow: COLOURS.shin.glow, light: tone.light * (1 - 0.72 * ramp(0.075, 0.03, t)) * (1 - 0.3 * ramp(0.93, 1, t)) };
    },
  );
  part.add(ball(0.048, 0.044, 0.042, 14, 20), dim(COLOURS.shin, 0.5), V3(length, 0, 0));
  const pale = { ...COLOURS.trim, glow: 0.4 * COLOURS.trim.glow };
  SIDES.forEach((s) => {
    // Two rows of spines down the back of the shin, longer towards the foot.
    for (let k = 0; k < 10; k++) {
      const t = 0.24 + 0.074 * (k + (s > 0 ? 0 : 0.25));
      addSpine(part, V3(t * length, radius(t) * 0.86, s * 0.024), V3(0.62, 1, s * 0.5), lerp(0.075, 0.105, k / 9), 0.0108, pale);
    }
    // Two pairs of long spurs above the ankle.
    [0.75, -0.45].forEach((up) => addSpine(part, V3(length * 0.982, up * 0.038, s * 0.034), V3(1, up * 0.55, s * 0.5), up > 0 ? 0.135 : 0.165, 0.0145, pale));
  });
  return { shape: part.geometry(), hairs: bristles(rng, length, radius, 700, [0.018, 0.045], dim(COLOURS.shin, 1.05)) };
}
