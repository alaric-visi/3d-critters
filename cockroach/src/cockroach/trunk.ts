/** Everything fixed to the body: the shield, the thorax beneath it, and the broad flat hips. */
import { dim } from '../finish';
import { Part, ball, between, blend, capped, ellipsoid, grid, mold, reshape, rodX } from '../geometry';
import { addHair, type Hair } from '../hair';
import { fbm } from '../noise';
import { SIDES, TAU, V3, bell, lerp, makeRng, mirrored, mixTint, ramp, smooth } from '../utils';
import { LEG_PLANS, legColour } from './legs';
import { BRISTLE, COLOURS, body, chitin } from './rig';

const { rnd, rr } = makeRng(1122);
const trunk = new Part({ rough: 0.34, coat: 0.7 });

/* ---------- shield ---------- */

const SHIELD = { half: V3(0.68, 0, 0.55), at: V3(0, 0, 0.9) };

/** Outline of the shield: rounded in front, squarer behind. */
function outline(angle: number) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const power = 2 / (sin < 0 ? 2.9 : 2.15);
  return V3(SHIELD.half.x * Math.sign(cos) * Math.abs(cos) ** power, 0, SHIELD.half.z * Math.sign(sin) * Math.abs(sin) ** power);
}
/** Height of the upper face. High behind, where it covers the wing roots, and dipping over the head. */
function shieldTop(x: number, z: number, r: number) {
  const base = 0.325 - 0.32 * x * x - (z > 0 ? 0.3 * z * z : 0);
  const dome = 0.095 * Math.max(0, 1 - r * r) ** 0.62;
  const flange = 0.032 * smooth((r - 0.86) / 0.14) - 0.012 * bell(r - 0.965, 0.022);
  const dents = 0.013 * SIDES.reduce((sum, s) => sum + bell(x - s * (0.17 + 0.25 * z), 0.05) * bell(z + 0.05, 0.16), 0);
  const ridge = 0.012 * bell(x, 0.03) * bell(z + 0.1, 0.3);
  return base + dome - flange - dents + ridge;
}
const THICKNESS = 0.03;
/** One face of the shield, seen from above or below. They meet along the rim. */
const shieldFace = (above: boolean) =>
  grid(
    above ? 84 : 24,
    168,
    (u, v) => {
      // Rings crowd towards the rim, where it curves most.
      const r = Math.sin((u * Math.PI) / 2);
      const p = outline((above ? -1 : 1) * v * TAU).multiplyScalar(r);
      return p.setY(shieldTop(p.x, p.z, r) - (above ? 0 : THICKNESS * (1 - r ** 8)));
    },
    { closed: true },
  );

const marbling = fbm(6, 6, 4, 404);
const speckle = fbm(26, 26, 2, 405);
/** 1 inside the dark two-lobed blotch, 0 outside. */
function blotch(x: number, z: number) {
  const angle = Math.atan2(z + 0.04, x);
  const lobes = 1 + 0.08 * Math.cos(2 * angle) + 0.05 * Math.sin(5 * angle + 0.6) * Math.cos(angle);
  const notches = 1 - 0.24 * bell(angle - Math.PI / 2, 0.2) - 0.12 * bell(angle + Math.PI / 2, 0.17);
  const ragged = 0.12 * (marbling(x * 0.9, z * 0.9) - 0.5);
  return ramp(1.04, 0.9, Math.hypot(x / 0.4, (z + 0.04) / 0.43) / (lobes * notches) + ragged);
}
trunk.add(
  shieldFace(true),
  ({ x, z }) => {
    const dark = blotch(x, z);
    const rim = Math.hypot(x / SHIELD.half.x, z / SHIELD.half.z);
    const mottle = lerp(marbling(x + 0.5, z + 0.5), speckle(x + 0.5, z + 0.5), 0.45);
    // Two paler lobes and a fine seam inside the blotch.
    const lobes = 0.55 * dark * SIDES.reduce((sum, s) => sum + bell(x - s * 0.13, 0.07) * bell(z - 0.02, 0.14), 0);
    const seam = 1 - 0.55 * bell(x, 0.006) * ramp(0.42, 0.3, Math.abs(z));
    const margin = 1 - 0.35 * bell(rim - 0.94, 0.05);
    const tone = mixTint(COLOURS.shield, COLOURS.blotch, dark * (1 - lobes));
    return {
      ...tone,
      glow: lerp(COLOURS.shield.glow, COLOURS.blotch.glow, dark),
      light: tone.light * (0.72 + 0.5 * mottle) * seam * margin,
      hue: tone.hue + 0.05 * (mottle - 0.5),
      rough: lerp(0.36, 0.26, dark),
      coat: 0.7,
      relief: 0.9,
    };
  },
  SHIELD.at,
);
trunk.add(shieldFace(false), { ...dim(COLOURS.shield, 0.45), open: 0.4, relief: 0.4 }, SHIELD.at);

/* ---------- thorax ---------- */

const thoraxForm = (() => {
  const back = ellipsoid(0, 0.06, 0.5, 0.48, 0.14, 0.62);
  const breast = ellipsoid(0, -0.08, 0.42, 0.37, 0.12, 0.66);
  const keel = ellipsoid(0, -0.17, 0.42, 0.07, 0.045, 0.5);
  const neck = ellipsoid(0, 0, 1.1, 0.13, 0.12, 0.26);
  const g = mold((p) => blend(0.05, back(p), breast(p), keel(p), neck(p)), { centre: V3(0, 0, 0.55), reach: 1.2, rings: 80, sides: 72 });
  // Creases between the three segments.
  return reshape(g, (p) => {
    const crease = bell(p.z - 0.62, 0.025) + bell(p.z - 0.18, 0.025);
    p.x *= 1 - 0.05 * crease;
    p.y *= 1 - 0.09 * crease;
  });
})();
trunk.add(thoraxForm, ({ x, y, z }) => {
  const crease = Math.max(bell(z - 0.62, 0.035), bell(z - 0.18, 0.035), 0.8 * bell(y - 0.0, 0.018) * ramp(0.2, 0.32, Math.abs(x)));
  const neck = ramp(0.98, 1.08, z);
  return {
    ...mixTint(dim(COLOURS.thorax, 1 - 0.55 * crease), COLOURS.membrane, neck),
    glow: COLOURS.thorax.glow,
    open: (1 - 0.6 * crease) * lerp(1, 0.6, ramp(0.05, 0.2, y)),
    rough: lerp(0.36, 0.65, neck),
    coat: lerp(0.7, 0.1, neck),
  };
});

/* ---------- hips ---------- */

LEG_PLANS.forEach((plan) =>
  SIDES.forEach((s) => {
    const [from, to] = [plan.root, plan.hip].map((p) => mirrored(s, p));
    const length = from.distanceTo(to) + 0.03;
    const width = (t: number) => 0.125 * Math.sin(Math.PI * (0.12 + 0.84 * t)) ** 0.6 * (1 - 0.42 * t) + 0.012;
    const colour = legColour(plan, -0.04, 0.46, 0x8f4d25);
    trunk.add(
      // Broad and flat, with a raised front edge.
      rodX(length, capped(width, 0.12, 0.1), { rings: 28, sides: 24, section: (a) => (1 - 0.42 * Math.abs(Math.sin(a)) ** 1.5) * (1 + 0.08 * bell(Math.cos(a) - 0.8, 0.12)) }),
      ({ x }) => ({ ...dim(colour, 1 - 0.45 * ramp(0.8, 1, x / length)), rough: 0.3, coat: 0.85, relief: 0.8 }),
      between(from, to),
    );
    trunk.add(ball(0.052, 0.05, 0.05, 14, 18), { ...dim(colour, 0.7), rough: 0.3, coat: 0.8 }, to);
  }),
);

trunk.build(body, chitin);

/** Short fringe along the edge of the shield. */
addHair(
  body,
  Array.from({ length: 420 }, (): Hair => {
    const rim = outline(rnd() * TAU);
    const out = rim.clone().normalize();
    return {
      root: rim.clone().multiplyScalar(0.992).setY(shieldTop(rim.x, rim.z, 1)).add(SHIELD.at),
      out,
      dir: out.clone().add(V3(rr(-0.3, 0.3), rr(-0.7, 0.1), rr(-0.5, 0.1))),
      length: rr(0.014, 0.034),
      radius: 0.0011,
      colour: dim(COLOURS.shield, 0.7),
    };
  }),
  { ...BRISTLE, thinFrom: 3 },
);
