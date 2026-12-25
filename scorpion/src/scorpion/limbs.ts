/** Pieces the legs and pincers are made from. Each lies along +X from its joint, with +Y the side the knee points to. */
import * as THREE from 'three';
import { dim, type Paint } from '../finish';
import { Part, aim, capped, loft, sweep } from '../geometry';
import type { Hair } from '../hair';
import { TAU, V3, bell, makeRng, ramp, wrapAngle } from '../utils';
import { COLOURS } from './rig';

const { rnd, rr } = makeRng(4455);

/** A raised ridge running along a limb, `at` radians from the top on both sides, broken into a row of granules. */
export interface Keel {
  at: number;
  height: number;
  width?: number;
  beads?: number;
}
/** How much keels swell a limb out at an angle, as a multiplier. */
export function keeled(keels: readonly Keel[], angle: number, t: number) {
  const from = Math.abs(wrapAngle(angle));
  const inside = ramp(0.03, 0.12, t) * ramp(0.99, 0.9, t);
  return 1 + inside * keels.reduce((sum, { at, height, width = 0.09, beads = 0 }) => sum + height * bell(from - at, width) * (beads ? 0.62 + 0.38 * Math.cos(beads * TAU * t) : 1), 0);
}

interface Shaft {
  length: number;
  tall: number;
  wide: number;
  colour: Paint;
  /** Extra thickness half way along. */
  swell?: number;
  /** How much narrower it is at the far end. */
  taper?: number;
  keels?: readonly Keel[];
  rings?: number;
  sides?: number;
}
/** Thickness along a shaft: a narrow neck in the joint, a body, and a flared rim that cups the next piece. */
const shaftProfile = ({ swell = 0.12, taper = 0.12 }: Shaft) =>
  capped((t) => (1 - 0.3 * bell(t, 0.07)) * (1 + swell * Math.sin(Math.PI * t)) * (1 - taper * t) * (1 + 0.1 * bell(t - 0.93, 0.05)), 0.05, 0.05);

/** A closed, keeled limb segment, darker towards its joints. */
export function addShaft(part: Part, shaft: Shaft) {
  const { length, tall, wide, colour, keels = [], rings = 26, sides = 20 } = shaft;
  const profile = shaftProfile(shaft);
  part.add(
    loft((t) => ({ x: length * (t * 1.04 - 0.02), tall: tall * profile(t), wide: wide * profile(t) }), { rings, sides, section: (a, t) => keeled(keels, a, t) }),
    ({ x, y, z }) => {
      const t = x / length;
      const ridge = Math.max(0, Math.hypot(y / tall, z / wide) - 1);
      const joint = 0.55 * ramp(0.12, 0.0, t) + 0.6 * ramp(0.88, 0.99, t);
      return { ...dim(colour, (1 - joint) * (1 + 1.2 * Math.min(0.3, ridge))), open: (1 - 0.5 * joint) * (0.72 + 0.28 * ramp(-tall, tall * 0.3, y)) };
    },
  );
}

/** A slightly bowed, dark-tipped spine. */
export function addSpine(part: Part, at: THREE.Vector3, dir: THREE.Vector3, length: number, thick: number, foot: Paint = COLOURS.dark) {
  const bow = new THREE.QuadraticBezierCurve3(V3(), V3(0, length * 0.08, length * 0.5), V3(0, 0, length));
  part.add(sweep(bow, capped((t) => thick * (1 - 0.9 * t), 0.02, 0.04), { rings: 5, sides: 6 }), ({ z }) => ({ ...(z / length > 0.4 ? COLOURS.dark : foot), rough: 0.25, coat: 0.8, relief: 0 }), aim(at, dir));
}

interface Coat {
  length: number;
  tall: number;
  wide: number;
  count: number;
  reach: readonly [least: number, most: number];
  colour?: Paint;
  /** How far hairs stand up from the limb: 0 along it, 1 straight out. */
  stand?: number;
  thick?: number;
}
/** Hairs all round a limb. */
export const coat = ({ length, tall, wide, count, reach, colour = COLOURS.hair, stand = 0.6, thick = 0.0015 }: Coat) =>
  Array.from({ length: count }, (): Hair => {
    const a = rnd() * TAU;
    const out = V3(0, Math.cos(a), Math.sin(a));
    return {
      root: V3(rr(0.06, 0.95) * length, tall * 0.96 * Math.cos(a), wide * 0.96 * Math.sin(a)),
      out,
      dir: out.clone().multiplyScalar(stand * rr(0.7, 1.3)).setX(1 - stand * 0.7),
      length: rr(...reach),
      radius: thick,
      colour,
    };
  });
