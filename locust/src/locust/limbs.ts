/** Pieces every leg is made from: spines in sockets, short bristles, and a padded, clawed foot. */
import * as THREE from 'three';
import { dim, type Paint } from '../finish';
import { Part, aim, ball, capped, sweep } from '../geometry';
import type { Hair } from '../hair';
import { SIDES, TAU, V3, lerp, makeRng, ramp, type Rng } from '../utils';
import { COLOURS } from './rig';

/** A leg part along +X from its joint: +Y is the side the knee points to, +Z faces away from the body. */
export interface Limb {
  shape: THREE.BufferGeometry;
  hairs: Hair[];
}

/** A slightly bowed spine standing in a raised socket, pale at the foot and dark at the tip. */
export function addSpine(part: Part, at: THREE.Vector3, dir: THREE.Vector3, length: number, thick: number, colour: Paint = COLOURS.spine) {
  const place = aim(at, dir);
  const bow = new THREE.QuadraticBezierCurve3(V3(), V3(0, length * 0.07, length * 0.5), V3(0, 0, length));
  part.add(
    sweep(bow, capped((t) => thick * (1 - 0.92 * t), 0.02, 0.03), { rings: 7, sides: 7 }),
    ({ z }) => ({ ...(z / length > 0.55 ? COLOURS.spine : colour), rough: 0.25, coat: 0.9, relief: 0.2 }),
    place,
  );
  part.add(ball(thick * 1.45, thick * 1.45, thick, 6, 9), { ...dim(colour, 0.8), rough: 0.4 }, place);
}

/** Short bristles lying back along a limb. */
export const bristles = ({ rnd, rr }: Rng, length: number, radius: (t: number) => number, count: number, reach: readonly [number, number], colour: Paint) =>
  Array.from({ length: count }, (): Hair => {
    const t = rr(0.03, 0.98);
    const a = rnd() * TAU;
    const out = V3(0, Math.cos(a), Math.sin(a));
    return {
      root: out.clone().multiplyScalar(radius(t) * 0.94).setX(t * length),
      out,
      dir: out.clone().multiplyScalar(rr(0.45, 0.9)).setX(1),
      length: rr(...reach),
      radius: 0.0013,
      colour,
    };
  });

/** Share of the foot taken by each of its three links. */
const LINKS = [0.42, 0.2, 0.38];
/** How steeply a planted foot reaches away and down, in radians. */
export const FOOT_SLOPE = 0.4;

const rng = makeRng(4455);
export function tarsus(length: number, size: number, colour: Paint): Limb {
  const { rnd, rr } = rng;
  const part = new Part({ rough: 0.34, coat: 0.7, relief: 0.5 });
  /** A point `lift` above the sand and `back` short of the toes. */
  const onSand = (back: number, lift: number) =>
    V3(length - back * Math.cos(FOOT_SLOPE) - lift * Math.sin(FOOT_SLOPE), -back * Math.sin(FOOT_SLOPE) + lift * Math.cos(FOOT_SLOPE), 0);
  // Steps down from the ankle, then lies along the sand.
  const line = new THREE.CatmullRomCurve3([V3(), V3(length * 0.16, -length * 0.07, 0), onSand(length * 0.6, 0.042 * size), onSand(length * 0.3, 0.032 * size), onSand(0.02, 0.036 * size)]);
  const width = (k: number) => (0.025 - k * 0.002) * size;
  const down = V3(Math.sin(FOOT_SLOPE), -Math.cos(FOOT_SLOPE), 0);
  LINKS.reduce((start, share, k) => {
    const end = start + share;
    const link = new THREE.CatmullRomCurve3([0, 0.33, 0.67, 1].map((q) => line.getPointAt(Math.min(1, lerp(start, end, q)))));
    // Each link flares at its end and cups the next.
    part.add(sweep(link, capped((t) => width(k) * (0.68 + 0.4 * t), 0.08, 0.1), { rings: 16, sides: 16 }), ({ x, y }) => dim(colour, (1.05 - 0.08 * k) * ramp(-0.4, 0.3, (x + y) / length + 0.3)));
    // Soft paired pads: three under the first link, one under the second.
    const pads = [3, 1, 0][k];
    for (let p = 0; p < pads; p++) {
      const at = line.getPointAt(start + (share * (p + 0.75)) / (pads + 0.3)).addScaledVector(down, width(k) * 0.72);
      SIDES.forEach((s) => part.add(ball(0.026 * size, 0.013 * size, 0.0125 * size, 9, 14), { ...COLOURS.pad, rough: 0.6, coat: 0.15 }, at.clone().setZ(s * 0.0095 * size)));
    }
    return end;
  }, 0);
  const toes = line.getPointAt(1);
  SIDES.forEach((s) => {
    const claw = new THREE.CatmullRomCurve3([V3(-0.012, 0, s * 0.006), V3(0.026, 0.017, s * 0.026), V3(0.058, 0.002, s * 0.042), V3(0.068, -0.026, s * 0.044)].map((p) => p.multiplyScalar(size).add(toes)));
    part.add(sweep(claw, capped((t) => 0.0105 * size * (1 - 0.86 * t), 0.04, 0.05), { rings: 16, sides: 10 }), ({ x }) => ({ ...dim(COLOURS.claw, 1 + 2.5 * ramp(0.045, 0, x - toes.x)), rough: 0.2, coat: 1, relief: 0 }));
  });
  // The large pad between the claws.
  part.add(ball(0.03 * size, 0.013 * size, 0.022 * size, 12, 18), { ...dim(COLOURS.pad, 0.85), rough: 0.5, coat: 0.25, relief: 0.3 }, toes.clone().add(V3(0.026 * size, -0.008 * size, 0)));
  const hairs = Array.from({ length: 170 }, (): Hair => {
    const t = rnd();
    const a = rnd() * TAU;
    const out = V3(0, Math.cos(a), Math.sin(a));
    return { root: line.getPointAt(t).addScaledVector(out, width(t * 2) * 0.9), out, dir: out.clone().add(line.getTangentAt(t)), length: rr(0.012, 0.028), radius: 0.0012, colour: dim(colour, 0.9) };
  });
  return { shape: part.geometry(), hairs };
}
