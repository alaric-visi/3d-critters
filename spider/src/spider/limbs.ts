/** Pieces the legs and feelers are made from. Each lies along +X from its joint, with +Y the side the knee points to. */
import * as THREE from 'three';
import { dim, mixPaint, type Paint } from '../finish';
import { Part, aim, capped, loft, sweep } from '../geometry';
import type { Hair } from '../hair';
import { TAU, V3, bell, lerp, makeRng, ramp } from '../utils';
import { COLOURS } from './rig';

const { rnd, rr } = makeRng(4455);

/** A dark ring round a limb, from one fraction of its length to another. */
type Band = readonly [from: number, to: number];
interface Shaft {
  length: number;
  tall: number;
  wide: number;
  colour?: Paint;
  bands?: readonly Band[];
  /** Extra thickness half way along. */
  swell?: number;
  /** How much narrower it is at the far end. */
  taper?: number;
  rings?: number;
  sides?: number;
}

/** 1 inside a band, with soft, slightly ragged edges. */
const banded = (bands: readonly Band[], t: number, angle: number) =>
  bands.reduce((most, [from, to]) => {
    const at = t + 0.012 * Math.sin(angle * 5 + from * 40) + 0.008 * Math.sin(angle * 11);
    return Math.max(most, ramp(from - 0.022, from + 0.022, at) * ramp(to + 0.022, to - 0.022, at));
  }, 0);

/** A closed limb segment: a narrow neck in the joint, a body, and a flared rim that cups the next piece. */
export function addShaft(part: Part, { length, tall, wide, colour = COLOURS.leg, bands = [], swell = 0.12, taper = 0.12, rings = 26, sides = 18 }: Shaft) {
  const profile = capped((t) => (1 - 0.2 * bell(t, 0.05)) * (1 + swell * Math.sin(Math.PI * t ** 0.8)) * (1 - taper * t) * (1 + 0.1 * bell(t - 0.93, 0.05)), 0.05, 0.05);
  part.add(
    loft((t) => ({ x: length * (t * 1.04 - 0.02), tall: tall * profile(t), wide: wide * profile(t) }), {
      rings,
      sides,
      // Faint flutes run lengthways.
      section: (a, t) => 1 + 0.018 * Math.cos(a * 6) * ramp(0.05, 0.2, t) * ramp(0.98, 0.85, t),
    }),
    ({ x, y, z }) => {
      const t = x / length;
      const joint = 0.5 * ramp(0.09, 0.0, t) + 0.45 * ramp(0.91, 0.99, t);
      const tone = mixPaint(colour, COLOURS.band, banded(bands, t, Math.atan2(z, y)));
      return { ...dim(tone, (1 - joint) * lerp(0.72, 1.08, ramp(-tall, tall, y))), open: (1 - 0.5 * joint) * lerp(0.6, 1, ramp(-tall, tall * 0.4, y)) };
    },
  );
}

/** A slightly bowed, dark-tipped spine. */
export function addSpine(part: Part, at: THREE.Vector3, dir: THREE.Vector3, length: number, thick: number, foot: Paint = COLOURS.dark) {
  const bow = new THREE.QuadraticBezierCurve3(V3(), V3(0, length * 0.08, length * 0.5), V3(0, 0, length));
  part.add(sweep(bow, capped((t) => thick * (1 - 0.92 * t), 0.02, 0.04), { rings: 4, sides: 5 }), ({ z }) => ({ ...(z / length > 0.35 ? COLOURS.dark : foot), rough: 0.3, coat: 0.6, relief: 0 }), aim(at, dir));
}
/** Long spines standing in loose rows along a limb. */
export function addSpines(part: Part, { length, tall, wide }: Shaft, count: number, reach: number) {
  for (let k = 0; k < count; k++) {
    const t = lerp(0.2, 0.92, (k + rr(0.2, 0.8)) / count);
    const a = [0.45, 1.75, -1.75, -0.45, 2.7][k % 5] + rr(-0.2, 0.2);
    const out = V3(0, Math.cos(a), Math.sin(a));
    addSpine(part, V3(t * length, tall * 0.93 * out.y, wide * 0.93 * out.z), out.setX(rr(0.75, 1.15)), reach * rr(0.8, 1.2), 0.0085);
  }
}

interface Coat extends Shaft {
  count: number;
  reach: readonly [least: number, most: number];
  /** How far hairs stand up from the limb: 0 along it, 1 straight out. */
  stand?: number;
}
/** Hairs all round a limb: pale over pale skin, dark over the bands, with a few long ones that feel the air. */
export const coat = ({ length, tall, wide, bands = [], taper = 0.12, count, reach, stand = 0.55 }: Coat) =>
  Array.from({ length: count }, (): Hair => {
    const a = rnd() * TAU;
    const t = rr(0.05, 0.96);
    const out = V3(0, Math.cos(a), Math.sin(a));
    const thin = 0.97 * (1 - taper * t);
    const long = rnd() < 0.06;
    return {
      root: V3(t * length, tall * thin * out.y, wide * thin * out.z),
      out,
      dir: out.clone().multiplyScalar((long ? 1.4 : stand) * rr(0.7, 1.3)).setX(1 - stand * 0.6),
      length: rr(...reach) * (long ? 1.9 : 1),
      radius: long ? 0.0014 : 0.0019,
      colour: banded(bands, t, a) > 0.5 ? COLOURS.hairDark : COLOURS.hair,
    };
  });
