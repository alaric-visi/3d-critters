/** Honey pots: hand-built wax walls, brimming with honey. */
import * as THREE from 'three';
import { Part, ball, grid } from '../geometry';
import { surface } from '../surface';
import { TAU, V3, bell, lerp, makeRng, mix, ramp, rgb, shade } from '../utils';
import { wax } from './brood';
import { nest } from './rig';

const { rnd, rr } = makeRng(5555);

interface Pot {
  at: THREE.Vector3;
  radius: number;
  height: number;
}
const RING = 2.35;
const pot = (angle: number, radius: number, height: number): Pot => ({ at: V3(Math.cos(angle) * RING, 0, Math.sin(angle) * RING), radius, height });
/** The bee's perches follow from these. */
export const pots: Pot[] = [
  pot(0.4, 0.35142136939933655, 0.75),
  pot(1.5, 0.3908668826994178, 0.9),
  pot(2.7, 0.340781582892669, 0.7),
  pot(3.9, 0.3489193606459716, 0.85),
  pot(5.1, 0.3952033567570181, 0.78),
];

const FILL = 0.86;
const WALL = 0.05;
/** Outer radius at a fraction of the height: a round belly under a drawn-in neck. */
const belly = (t: number) => 0.62 + 0.38 * ramp(-0.05, 0.22, t) + 0.12 * Math.sin(Math.PI * Math.min(1, t * 1.05)) - 0.16 * ramp(0.7, 1, t);
const WAX_DARK = rgb(0x643610);
const WAX_PALE = rgb(0xb0762c);

/** One continuous skin: up the outside, over the rolled lip, and down inside to below the honey. */
function potWall({ radius, height }: Pot, seed: number) {
  const LIP = [0.56, 0.72];
  return grid(
    48,
    44,
    (u, v) => {
      const a = -v * TAU;
      const pinch = 0.012 * Math.sin(a * 9 + seed) + 0.01 * Math.sin(a * 4 - seed);
      let r: number;
      let y: number;
      if (u < LIP[0]) {
        const t = u / LIP[0];
        // Built up in courses of pressed pellets
        const course = 0.012 * Math.abs(Math.sin(t * 17 + 0.6 * Math.sin(a * 3 + seed)));
        r = radius * belly(t) + course + pinch * t;
        y = t * height;
      } else if (u < LIP[1]) {
        const turn = ((u - LIP[0]) / (LIP[1] - LIP[0])) * Math.PI;
        r = radius * belly(1) + pinch - WALL / 2 + (WALL / 2 + 0.018) * Math.cos(turn);
        y = height + (0.045 + 0.012 * Math.sin(a * 6 + seed)) * Math.sin(turn);
      } else {
        const t = lerp(1, FILL - 0.12, (u - LIP[1]) / (1 - LIP[1]));
        r = radius * belly(t) - WALL;
        y = t * height;
      }
      return V3(Math.cos(a) * r, y, Math.sin(a) * r);
    },
    { closed: true },
  );
}

/** Climbs slightly where it meets the wall. */
const honeySurface = ({ radius, height }: Pot) => {
  const edge = radius * belly(FILL) - WALL * 0.7;
  return grid(16, 48, (u, v) => {
    const a = -v * TAU;
    return V3(Math.cos(a) * u * edge, height * FILL + 0.03 * u ** 9 + 0.003 * Math.sin(u * 9 + a * 2), Math.sin(a) * u * edge);
  }, { closed: true });
};

const HONEY_DEEP = rgb(0x7a2e02);
const HONEY_THIN = rgb(0xe08a14);
const walls = new Part({ rough: 0.6, coat: 0.2, glow: 0.2 });
const honey = new Part({ rough: 0.08, coat: 2, glow: 0.4, relief: 0 });
pots.forEach((p, i) => {
  const { at, radius, height } = p;
  const seed = i * 2.1;
  walls.add(
    potWall(p, seed),
    (q, n) => {
      const t = q.y / height;
      const inside = n.x * q.x + n.z * q.z < 0;
      return {
        colour: mix(WAX_DARK, WAX_PALE, ramp(0.05, 0.95, t + 0.12 * Math.sin(q.x * 9 + q.z * 7 + seed))),
        open: inside ? 0.6 : lerp(0.3, 1, ramp(0, 0.3, t)),
      };
    },
    at,
  );
  honey.add(honeySurface(p), (q) => ({ colour: mix(HONEY_DEEP, HONEY_THIN, (Math.hypot(q.x, q.z) / radius / 0.9) ** 3) }), at);
  // A bubble or two, and runs down the outside
  for (let k = 0; k < 3; k++) {
    const a = rnd() * TAU;
    const r = radius * rr(0.3, 0.7);
    honey.add(ball(0.016, 0.01, 0.016, 8, 12), { colour: 0xf6c050, coat: 3 }, V3(at.x + Math.cos(a) * r, height * FILL + 0.004, at.z + Math.sin(a) * r));
  }
  for (let k = 0; k < 3; k++) {
    const a = rnd() * TAU;
    const top = rr(0.8, 0.95);
    const bottom = rr(0.35, 0.6);
    const run = grid(
      24,
      14,
      (u, v) => {
        const t = lerp(top, bottom, u);
        const half = (0.016 + 0.02 * bell(u - 0.88, 0.12)) * Math.sqrt(Math.max(0, 1 - Math.abs(2 * u - 1) ** 6));
        const across = -v * TAU;
        const r = radius * belly(t) + 0.012 + half * 0.8 * Math.cos(across);
        const side = a + (half * Math.sin(across) + 0.01 * Math.sin(u * 5 + a)) / r;
        return V3(Math.cos(side) * r, t * height, Math.sin(side) * r);
      },
      { closed: true },
    );
    honey.add(run, { colour: 0xd87c10 }, at);
  }
  // Crumbs of wax where the pot meets the soil
  for (let k = 0; k < 14; k++) {
    const a = rnd() * TAU;
    const r = radius * rr(0.72, 1.15);
    const s = rr(0.02, 0.055);
    walls.add(ball(s, s * 0.7, s * 1.1, 8, 10), { colour: shade(WAX_DARK, rr(0.8, 1.3)), open: 0.6 }, V3(at.x + Math.cos(a) * r, s * 0.4, at.z + Math.sin(a) * r));
  }
});
walls.build(nest, wax);
honey.build(nest, surface({ env: 1.3 }));
