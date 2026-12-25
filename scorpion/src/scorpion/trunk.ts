/** The back: seven overlapping plates that slide over each other, soft skin at the sides, and the combs underneath. */
import * as THREE from 'three';
import { dim, mixPaint } from '../finish';
import { Part, ball, capped, grid, group, loft, scatter, sweep } from '../geometry';
import type { Hair } from '../hair';
import { cells } from '../noise';
import { mirrorLimb } from '../skin';
import { SIDES, V3, bell, lerp, makeRng, mirrored, ramp } from '../utils';
import { BACK_FRONT, COLOURS, PLATE_Z, back, backWidth, body, plateAt, skin } from './rig';

const rng = makeRng(3344);
const { rr } = rng;

/** Backwards along -Z, for something that lies along +X. */
const backwards = (g: THREE.BufferGeometry) => g.rotateY(Math.PI / 2);
const lumps = cells(9, 31, 6);

/** Angle from the top at which a plate ends. */
const SPAN = 1.46;
const LAST = back.length - 1;

/** The hard plate over segment `i`. `u` runs front to back, `v` from right to left. */
function tergite(i: number) {
  const [front, rear] = [PLATE_Z[i] + 0.045, PLATE_Z[i + 1] - 0.035];
  const relief = (u: number, a: number) => {
    const side = Math.abs(a);
    const beads = 0.55 + 0.45 * Math.cos(u * 34 + i);
    const keel = (bell(a, 0.035) + (i > 1 ? 0.8 * bell(side - 0.42, 0.035) : 0) + (i === LAST ? 0.9 * bell(side - 0.8, 0.04) : 0)) * beads * ramp(0.25, 0.4, u) * ramp(0.95, 0.88, u);
    // Granules crowd towards the hind edge.
    const lump = Math.sqrt(Math.max(0, 1 - (lumps.near(u, 0.5 + a * 0.3) / 0.36) ** 2)) * ramp(0.3, 0.8, u) * ramp(0.96, 0.9, u);
    // The smooth front lip slides under the plate ahead.
    const lip = bell(u - 0.22, 0.035);
    return { keel, lip, lump };
  };
  const g = grid(32, 76, (u, v) => {
    const a = SPAN * (1 - 2 * v);
    const side = Math.abs(a);
    const z = lerp(front, rear, Math.min(1, u / 0.95));
    const w = backWidth(z);
    const { keel, lip, lump } = relief(u, a);
    const roll = ramp(0.93, 1, u);
    const under = ramp(SPAN * 0.95, SPAN, side);
    const height = lerp(0.235, 0.17, ramp(4.5, 7, i + u)) * (1 + 0.05 * u);
    const out = 1 + 0.035 * u - 0.05 * roll + 0.016 * bell(u - 0.9, 0.05);
    const y = -0.02 + height * out * Math.max(0, Math.cos(a)) ** 0.72 + 0.011 * keel + 0.005 * lump - 0.008 * lip - 0.02 * under;
    return V3(w * out * Math.sin(a) - Math.sign(a) * 0.035 * under, y, z - 0.012 * Math.cos(a) * u);
  });
  const hairs = scatter(g, 85, rng, (_p, n) => n.y > 0).map(
    ({ point, normal }): Hair => ({ root: point, out: normal, dir: normal.clone().multiplyScalar(rr(0.6, 1.1)).add(V3(0, 0, -0.8)), length: rr(0.025, 0.07), radius: 0.0014, colour: COLOURS.hair }),
  );
  const part = new Part({ rough: 0.5, coat: 0.45 });
  part.add(g, (_p, _n, uv) => {
    const [u, a] = [uv.x, SPAN * (1 - 2 * uv.y)];
    const { keel, lip } = relief(u, a);
    const margin = Math.max(ramp(0.88, 0.94, u), ramp(SPAN * 0.78, SPAN * 0.95, Math.abs(a)));
    const tone = mixPaint(COLOURS.tergite, COLOURS.trim, 0.65 * margin + 0.18 * keel);
    const deep = ramp(0.2, 0.02, u);
    return { ...tone, light: tone.light * (1 - 0.55 * deep) * (1 - 0.4 * lip) * (1 - 0.25 * bell(a, 0.3) * (1 - margin)), open: 1 - 0.65 * deep - 0.3 * lip };
  });
  return { shape: part.geometry(), hairs };
}

/** A smooth belly plate. Those with breathing slits carry a dark one on each side. */
function sternite(i: number) {
  // The last one stops short of where the skin rounds off.
  const [front, rear] = [PLATE_Z[i] + 0.03, PLATE_Z[i + 1] + (i === LAST ? 0.09 : -0.025)];
  const part = new Part({ rough: 0.34, coat: 0.7, relief: 0.35 });
  part.add(
    grid(10, 30, (u, v) => {
      const a = 1.2 * (2 * v - 1);
      const z = lerp(front, rear, Math.min(1, u / 0.93));
      // Follows the skin closely, and tucks its hind and outer edges into it.
      const out = 1.05 + 0.03 * u - 0.1 * ramp(0.92, 1, u) - 0.1 * ramp(1.1, 1.2, Math.abs(a));
      return V3(backWidth(z) * 0.955 * out * Math.sin(a), -0.05 - 0.145 * out * Math.cos(a), z);
    }),
    (_p, _n, uv) => ({ ...dim(COLOURS.sternite, 1 - 0.5 * ramp(0.2, 0, uv.x)), open: 0.7 }),
  );
  if (i < LAST) SIDES.forEach((s) => part.add(ball(0.042, 0.008, 0.012, 8, 18), { ...COLOURS.dark, relief: 0 }, V3(s * backWidth(rear) * 0.55, -0.18, rear + 0.09)));
  return { shape: part.geometry() };
}

/** Soft, folded skin that shows at the sides, between the plates above and below. */
function pleura() {
  const length = BACK_FRONT - PLATE_Z[LAST + 1];
  const part = new Part({ ...COLOURS.membrane, rough: 0.6, coat: 0.25 });
  const round = capped(() => 1, 0.04, 0.06);
  part.add(
    backwards(
      loft((t) => ({ x: length * t, tall: 0.145 * round(t), wide: backWidth(BACK_FRONT - length * t) * 0.955 * round(t) }), {
        rings: 70,
        sides: 44,
        // Pleats run lengthways, and gather at every joint.
        section: (a, t) => 1 + 0.018 * Math.cos(a * 22) * Math.abs(Math.sin(a)) - 0.03 * bell((plateAt(BACK_FRONT - length * t) % 1) - 0.5, 0.12),
      }),
    ).translate(0, -0.05, BACK_FRONT),
    { open: 0.7 },
  );
  return { shape: part.geometry() };
}

back.forEach((joint, i) => {
  const rigid = { frame: body, joints: [joint], at: () => 0 };
  skin.attach(tergite(i), rigid);
  // The first two belly plates are hidden by the combs and hips.
  if (i >= 2) skin.attach(sternite(i), rigid);
});
skin.attach(pleura(), { frame: body, joints: back, at: ({ z }) => plateAt(z) });

/* ---------- combs ---------- */

/** One comb: a jointed spine with a row of soft teeth that taste the ground. */
function comb() {
  const part = new Part({ rough: 0.4, coat: 0.5, relief: 0.2 });
  const spine = new THREE.CatmullRomCurve3([V3(), V3(0.11, -0.012, -0.04), V3(0.24, -0.02, -0.1), V3(0.36, -0.012, -0.19)]);
  part.add(sweep(spine, capped((t) => 0.03 * (1 - 0.55 * t) * (1 - 0.18 * bell((t * 3) % 1, 0.08)), 0.05, 0.08), { rings: 40, sides: 14 }), COLOURS.comb);
  for (let k = 0; k < 24; k++) {
    const t = 0.1 + (0.86 * k) / 23;
    part.add(ball(0.0068, 0.012, 0.036 * (1 - 0.35 * t), 7, 9), dim(COLOURS.comb, 0.9 + 0.2 * (k % 2)), spine.getPointAt(t).add(V3(-0.012, -0.014, -0.034)));
  }
  return { shape: part.geometry() };
}
const right = comb();
/** Left then right. */
export const combs = SIDES.map((s) => {
  const joint = group(body, mirrored(s, V3(0.05, -0.175, 0.3)));
  skin.attach(s > 0 ? right : mirrorLimb(right, 'x'), joint);
  return { s, joint };
});
