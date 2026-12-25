/** Thorax, abdomen and hips: everything rigid between the neck and the wing cases. */
import * as THREE from 'three';
import { Part, aim, ball, blend, capped, ellipsoid, mold, rod, scatter } from '../geometry';
import { addHair } from '../hair';
import { SIDES, V3, bell, makeRng, ramp } from '../utils';
import { LEG_PLANS } from './legs';
import { NECK } from './neck';
import { INK, INK_2, SETA, body, pittedShell, shell } from './rig';

const rng = makeRng(1212);
const { rr } = rng;
const mirrored = (p: THREE.Vector3) => V3(Math.abs(p.x), p.y, p.z);
const [frontHip, middleHip, hindHip] = LEG_PLANS.map(({ hip: { x, y, z } }) => ellipsoid(x, y, z, 0.066, 0.062, 0.075));

/* ---------- pronotum: the bell-shaped shield behind the neck ---------- */

const dome = ellipsoid(0, 0.065, 0.12, 0.212, 0.195, 0.19);
const throat = ellipsoid(0, 0.14, 0.3, 0.128, 0.13, 0.15);
const collar = ellipsoid(NECK.root.x, NECK.root.y, NECK.root.z - 0.01, 0.099, 0.093, 0.07);
const hem = (p: THREE.Vector3) => bell(p.z + 0.028, 0.014);
const furrow = (p: THREE.Vector3) => bell(p.z - 0.012, 0.012);
const midline = (p: THREE.Vector3) => bell(p.x, 0.008) * ramp(0.12, 0.2, p.y) * ramp(0.32, 0.2, p.z) * ramp(0.02, 0.06, p.z);
/** Fine cross-wrinkles where the shield narrows. */
const wrinkles = (p: THREE.Vector3) => ramp(0.16, 0.3, p.z) * (0.5 + 0.5 * Math.sin((p.z + 0.5 * p.y) * 260));
const pronotum = mold(
  (p) =>
    blend(0.05, blend(0.09, dome(p), throat(p), collar(p)), frontHip(mirrored(p))) -
    0.009 * hem(p) +
    0.009 * furrow(p) +
    0.005 * midline(p) +
    0.0026 * wrinkles(p),
  { centre: V3(0, 0.09, 0.18), reach: 0.5, rings: 130, sides: 96 },
);

/* ---------- middle and hind thorax, mostly under the wing cases ---------- */

const underside = ellipsoid(0, -0.03, -0.2, 0.262, 0.15, 0.27);
const shoulders = ellipsoid(0, 0.09, -0.1, 0.262, 0.175, 0.15);
const thorax = mold((p) => blend(0.05, blend(0.06, underside(p), shoulders(p)), middleHip(mirrored(p)), hindHip(mirrored(p))) + 0.005 * bell(p.x, 0.007) * ramp(0, -0.1, p.y), {
  centre: V3(0, 0, -0.18),
  reach: 0.6,
  rings: 64,
  sides: 72,
});

/* ---------- abdomen: overlapping plates, closed by a tail plate that shows behind the wing cases ---------- */

const ABDOMEN = 0.72;
const PLATES = 6;
/** 0 just behind a plate's edge, rising to 1 at the next. */
const alongPlate = (t: number) => (t * PLATES) % 1;
const abdomen = rod(ABDOMEN, capped((t) => 0.3 * (0.86 + 0.14 * ramp(0, 0.5, t)) * (1 - 0.035 * (1 - alongPlate(t)) ** 3), 0.42, 0.05), {
  rings: 120,
  sides: 64,
}).scale(1, 0.62, 1);

new Part({ ...INK_2, relief: 0.8 })
  .add(pronotum, (p) => ({ ...INK, hue: INK.hue + 0.12 * p.z, open: 1 - 0.6 * furrow(p) - 0.4 * midline(p) - 0.3 * wrinkles(p) - 0.35 * ramp(-0.02, -0.12, p.y) }))
  .add(ball(0.03, 0.012, 0.042, 12, 18), { ...INK, light: 0.3 }, V3(0, 0.252, -0.004))
  .build(body, pittedShell);

const hips = LEG_PLANS.flatMap(({ hip, socket }) =>
  SIDES.map((side) => {
    const [from, to] = [hip, socket].map((p) => V3(side * p.x, p.y, p.z));
    const reach = to.clone().sub(from);
    return { shape: rod(reach.length() + 0.028, capped((t) => 0.05 * (1 - 0.32 * t), 0.2, 0.3), { rings: 24, sides: 28 }), place: aim(from, reach) };
  }),
);
const lower = new Part({ ...INK_2, relief: 0.8 })
  .add(thorax, ({ x, y }) => ({ open: 1 - 0.3 * ramp(0, -0.12, y) - 0.3 * bell(x, 0.008) }))
  .add(
    abdomen,
    ({ z }) => {
      const at = alongPlate(z / ABDOMEN);
      return { hue: INK_2.hue - 0.06 + 0.05 * at, light: 0.24 + 0.06 * at, open: 0.55 + 0.45 * ramp(0, 0.2, at) };
    },
    V3(0, 0.01, -0.965),
  );
hips.forEach(({ shape, place }) => lower.add(shape, { hue: INK_2.hue - 0.04, light: 0.22, open: 0.85 }, place));
lower.build(body, shell);

addHair(
  body,
  scatter(pronotum, 140, rng, (p) => p.y < 0.02 || p.z > 0.1).map(({ point, normal }) => ({ root: point, dir: normal.add(V3(0, 0, 1.2)), length: rr(0.008, 0.018), radius: 0.0008 })),
  SETA,
);
