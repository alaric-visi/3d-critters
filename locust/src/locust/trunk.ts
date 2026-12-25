/** Everything fixed to the body: the saddle, the winged thorax behind it, and the hips. */
import * as THREE from 'three';
import { dim } from '../finish';
import { Part, aim, ball, between, blend, capped, ellipsoid, grid, mold, reshape, rodX } from '../geometry';
import { addHair, type Hair } from '../hair';
import { fbm } from '../noise';
import { SIDES, V3, bell, lerp, makeRng, mirrored, mixTint, ramp } from '../utils';
import { LEG_PLANS } from './legs';
import { BRISTLE, COLOURS, body, chitin } from './rig';

const rng = makeRng(1122);
const { rr, rnd } = rng;
const trunk = new Part({ rough: 0.34, coat: 0.7 });

/* ---------- saddle ---------- */

/** Half of the saddle's cross-section, from the crest down to the lower rim: across as a fraction of its width, then height. */
const SECTION = new THREE.SplineCurve(
  [
    [0, 0.415],
    [0.34, 0.386],
    [0.7, 0.302],
    [0.95, 0.13],
    [1.02, -0.08],
    [0.93, -0.27],
  ].map(([x, y]) => new THREE.Vector2(x, y)),
);
/** Three furrows cross the saddle. The hindmost runs over the crest too. */
const FURROWS = [
  { at: 0.3, depth: 0.7, from: 0.12 },
  { at: 0.44, depth: 0.8, from: 0.1 },
  { at: 0.6, depth: 1, from: -1 },
];
/** How deep in a furrow a point is, 0..1. `s` runs front to back, `q` from crest to rim. */
const furrowed = (s: number, q: number) =>
  Math.max(...FURROWS.map(({ at, depth, from }) => depth * bell(s - at - 0.035 * Math.sin(q * 5), 0.011) * ramp(from, from + 0.08, q) * ramp(0.86, 0.74, q)));

const saddlePoint = (s: number, v: number, inset: number) => {
  const side = 2 * v - 1;
  const q = Math.abs(side);
  const { x, y } = SECTION.getPoint(q);
  // Narrow at the waist, flared over the wing roots. The hind edge comes to a blunt point on the back.
  const width = 0.292 + 0.07 * ramp(0.55, 1, s) + 0.022 * ramp(0.3, 0, s) - inset;
  const front = lerp(1.2, 1.1, q) - 0.03 * bell(q - 0.55, 0.2);
  const back = lerp(0.16, 0.66, ramp(0, 0.95, q)) - 0.02 * bell(q - 0.5, 0.2);
  const rim = 0.014 * Math.max(bell(s, 0.02), bell(s - 1, 0.018), bell(q - 1, 0.03));
  const out = rim - 0.017 * furrowed(s, q) - inset;
  const crest = 0.022 * bell(side, 0.035) * (1 - 0.7 * furrowed(s, 1));
  // Arched from front to back: it dips to the neck, and lies down over the wing roots behind.
  const arch = 1 - 0.1 * ramp(0.22, 0, s) - 0.085 * ramp(0.5, 1, s) ** 1.5;
  return V3(Math.sign(side) * x * (width + out), y * (1 + out) * (y > 0 ? arch : 1) + crest * lerp(1, 0.4, s), lerp(front, back, s));
};
const marbling = fbm(6, 6, 4, 404);
const speckle = fbm(30, 30, 2, 405);
trunk.add(grid(110, 120, (s, v) => saddlePoint(s, 1 - v, 0)), ({ x, z }, _n, { x: s, y: v }) => {
  const q = Math.abs(2 * v - 1);
  const mottle = lerp(marbling(x + 0.5, z), speckle(x + 0.5, z), 0.4);
  const furrow = furrowed(s, q);
  // A pale line along the crest, a dark velvet band on each shoulder, and a pale lower rim.
  const band = bell(q - 0.55, 0.07) * ramp(0.02, 0.1, s) * (0.75 + 0.5 * mottle) * (1 - 0.8 * bell(s - 0.52, 0.04));
  const pale = Math.max(bell(q, 0.035), 0.9 * ramp(0.86, 0.95, q), 0.7 * bell(q - 0.44, 0.03));
  const tone = mixTint(mixTint(COLOURS.saddle, COLOURS.trim, pale), COLOURS.stripe, Math.min(1, band * 1.1));
  return {
    ...tone,
    glow: lerp(COLOURS.saddle.glow, 0.7 * COLOURS.saddle.glow, band),
    light: tone.light * (0.74 + 0.5 * mottle) * (1 - 0.6 * furrow) * (1 - 0.35 * bell(s - 1, 0.012)),
    open: 1 - 0.7 * furrow,
    rough: lerp(0.33, 0.5, band),
    coat: lerp(0.8, 0.35, band),
    relief: 1,
  };
});
// The inside, so the rim has thickness and nothing shows through.
trunk.add(grid(20, 40, (s, v) => saddlePoint(s, v, 0.02)), { ...dim(COLOURS.saddle, 0.3), open: 0.25, relief: 0.2, coat: 0 });

/* ---------- winged thorax ---------- */

/** Slanting seams that divide the side of the thorax into plates. */
const SEAMS = [0.7, 0.46, 0.2];
const seamed = ({ y, z }: THREE.Vector3) => Math.max(...SEAMS.map((at) => bell(z + 0.3 * y - at, 0.013)));
const thorax = reshape(
  mold(
    (p) =>
      blend(
        0.07,
        ellipsoid(0, 0.08, 0.38, 0.285, 0.26, 0.56)(p),
        ellipsoid(0, -0.17, 0.44, 0.285, 0.15, 0.6)(p),
        ellipsoid(0, 0.02, 0.95, 0.275, 0.33, 0.32)(p),
        ellipsoid(0, 0.03, 1.14, 0.2, 0.25, 0.2)(p),
      ),
    { centre: V3(0, 0, 0.5), reach: 1.1, rings: 120, sides: 110 },
  ),
  (p) => {
    const seam = seamed(p) * ramp(0.12, 0.2, Math.abs(p.x)) * ramp(-0.3, -0.2, p.y);
    // Plates stand a little proud of the seams between them.
    p.x *= 1 - 0.045 * seam;
    // The breast is flat, with a groove down the middle and one between each pair of legs.
    if (p.y < -0.24) p.y = -0.24 + 0.72 * (p.y + 0.24) + 0.012 * bell(p.x, 0.012) + 0.014 * (bell(p.z - 0.78, 0.018) + bell(p.z - 0.32, 0.018));
  },
);
trunk.add(thorax, (p) => {
  const side = ramp(0.14, 0.22, Math.abs(p.x));
  const seam = Math.max(seamed(p) * side, 0.9 * bell(p.y + 0.24, 0.012) * side);
  const neck = ramp(1.1, 1.17, p.z);
  const low = ramp(-0.12, -0.24, p.y);
  const tone = mixTint(mixTint(COLOURS.thorax, COLOURS.breast, low), COLOURS.membrane, neck);
  const mottle = marbling(p.z * 0.7, p.y + 0.5);
  // A pale slash on each side plate.
  const slash = side * bell(p.z + 0.3 * p.y - 0.58, 0.035) * ramp(-0.2, -0.08, p.y);
  return {
    ...tone,
    glow: COLOURS.thorax.glow,
    light: tone.light * (0.7 + 0.45 * mottle) * (1 - 0.7 * seam) * (1 + 0.4 * slash),
    open: (1 - 0.65 * seam) * lerp(1, 0.45, ramp(0.16, 0.3, p.y)),
    rough: lerp(0.34, 0.65, neck),
    coat: lerp(0.75, 0.1, neck),
  };
});
// Breathing holes in the seams.
SIDES.forEach((s) =>
  [
    [0.275, -0.05, 0.74],
    [0.28, -0.06, 0.49],
  ].forEach(([x, y, z]) => {
    const place = aim(V3(s * x, y, z), V3(s, 0, 0.1));
    trunk.add(new THREE.TorusGeometry(0.022, 0.008, 10, 22).scale(0.7, 1.25, 1), { ...dim(COLOURS.breast, 0.8), relief: 0.2 }, place);
    trunk.add(ball(0.013, 0.024, 0.006, 6, 12), { ...COLOURS.spine, rough: 0.5, coat: 0 }, place);
  }),
);

/* ---------- hips ---------- */

LEG_PLANS.forEach(({ root, hip, coxa, hind }) =>
  SIDES.forEach((s) => {
    const [from, to] = [root, hip].map((p) => mirrored(s, p));
    const length = from.distanceTo(to) + 0.03;
    const width = (t: number) => coxa * (Math.sin(Math.PI * (0.14 + 0.8 * t)) ** 0.6 * (1 - 0.3 * t) + 0.08);
    trunk.add(
      rodX(length, capped(width, 0.14, 0.12), { rings: 26, sides: 26, section: (a) => 1 - 0.2 * Math.abs(Math.sin(a)) + 0.05 * bell(Math.cos(a) - 0.8, 0.12) }),
      ({ x }) => ({ ...dim(COLOURS.thorax, 1.1 - 0.5 * ramp(0.75, 1, x / length)), rough: 0.3, coat: 0.85, relief: 0.8 }),
      between(from, to),
    );
    // The small ring between hip and thigh.
    trunk.add(ball(coxa * 0.62, undefined, undefined, 14, 20), { ...dim(hind ? COLOURS.thigh : COLOURS.limb, 0.5), rough: 0.3, coat: 0.8 }, to);
  }),
);

trunk.build(body, chitin);

/* ---------- down ---------- */

/** Soft pale down on the breast, and a sparse fringe along the lower rim of the saddle. */
const down = [
  ...Array.from({ length: 900 }, (): Hair => {
    const a = rr(-1.35, 1.35);
    const z = rr(0.05, 1.05);
    const out = V3(Math.sin(a), -Math.cos(a), 0);
    return {
      root: V3(0.27 * Math.sin(a), -0.14 - 0.135 * Math.cos(a), z),
      out,
      dir: out.clone().add(V3(0, -0.2, rr(-0.9, -0.2))),
      length: rr(0.025, 0.065),
      radius: 0.0014,
      colour: dim(COLOURS.breast, 1.1),
    };
  }),
  ...Array.from({ length: 260 }, (): Hair => {
    const s = rnd() < 0.5 ? 0 : 1;
    const root = saddlePoint(rr(0.03, 0.97), s, 0);
    const out = V3(s ? 1 : -1, -0.6, 0);
    return { root, out, dir: V3(out.x * 0.4, -1, rr(-0.5, 0)), length: rr(0.014, 0.035), radius: 0.0012, colour: dim(COLOURS.trim, 0.9) };
  }),
];
addHair(body, down, { ...BRISTLE, thinFrom: 3 });
