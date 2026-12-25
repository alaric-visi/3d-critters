/** The two-part neck: a ringed lower half and a smooth, slender upper half. Posed by `behaviour.ts`. */
import { Part, ball, capped, group, rodX } from '../geometry';
import { addHair, type Hair } from '../hair';
import { TAU, V3, bell, makeRng, ramp } from '../utils';
import { INK, INK_2, JOINT, SETA, body, pittedShell, shell } from './rig';

const { rnd, rr } = makeRng(3344);

/** Where the neck leaves the body, and the length of each half. */
export const NECK = { root: V3(0, 0.2, 0.4), lower: 0.66, upper: 0.5 };
export const lowerNeck = group(body);
export const upperNeck = group(body);

/** Rings bunch up near the base, where the neck flexes. */
const rings = (t: number) => ramp(0.62, 0.1, t);
const lowerRadius = (t: number) =>
  0.074 * (1 - 0.42 * t) + 0.026 * bell(t, 0.07) + 0.011 * bell(t - 0.985, 0.03) + 0.0022 * rings(t) * Math.sin(t * 190);

new Part({ ...INK, relief: 0.8 })
  .add(rodX(NECK.lower, capped(lowerRadius, 0.05, 0.025), { rings: 200, sides: 40, section: (a) => 1 + 0.03 * Math.cos(a * 2) }), ({ x }) => {
    const t = x / NECK.lower;
    return { hue: INK.hue + 0.1 * t, open: 1 - 0.45 * rings(t) * (0.5 - 0.5 * Math.sin(t * 190)) - 0.4 * bell(t - 0.95, 0.012) };
  })
  .build(lowerNeck, pittedShell);

const upperRadius = (t: number) => 0.043 * (1 - 0.36 * t) + 0.009 * bell(t - 0.06, 0.05) + 0.01 * ramp(0.8, 1, t);
new Part({ ...INK_2, relief: 0.45 })
  .add(ball(0.045, 0.045, 0.043, 20, 28), { ...JOINT, light: 0.24 })
  .add(
    rodX(NECK.upper, capped(upperRadius, 0.04, 0.05), { rings: 90, sides: 36, section: (a) => 1 - 0.05 * bell(Math.sin(a) + 1, 0.05) }),
    ({ x }) => ({ hue: INK_2.hue + 0.12 * (x / NECK.upper), open: 1 - 0.5 * bell(x - 0.045, 0.012) }),
  )
  .build(upperNeck, shell);

const down = (count: number, length: number, radius: (t: number) => number): Hair[] =>
  Array.from({ length: count }, () => {
    const t = rr(0.06, 0.97);
    const a = rnd() * TAU;
    const out = V3(0, Math.cos(a), Math.sin(a));
    return { root: out.clone().multiplyScalar(radius(t)).setX(t * length), dir: out.setX(1.5), length: rr(0.007, 0.018), radius: 0.0008 };
  });
addHair(lowerNeck, down(110, NECK.lower, lowerRadius), SETA);
addHair(upperNeck, down(50, NECK.upper, upperRadius), SETA);
