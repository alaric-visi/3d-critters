/** Six jointed legs. The hind pair carry the pollen baskets. */
import * as THREE from 'three';
import { Part, ball, capped, group, mesh, paint, reshape, rodX } from '../geometry';
import { addHair, type Hair } from '../hair';
import { surface } from '../surface';
import { pollenRelief } from '../textures';
import { SIDES, TAU, V3, makeRng, mix, rgb } from '../utils';
import { AMBER, BLACK, CLAW, SHELL, shell, sides } from './rig';

const { rnd, rr } = makeRng(7531);

interface LegPlan {
  at: THREE.Vector3;
  yaw: number;
  femur: number;
  tibia: number;
  tarsus: number;
  basket: boolean;
}
const PLANS: LegPlan[] = [
  { at: V3(0.18, -0.28, 0.88), yaw: -0.6, femur: 0.36, tibia: 0.32, tarsus: 0.28, basket: false },
  { at: V3(0.24, -0.3, 0.66), yaw: 0.15, femur: 0.4, tibia: 0.36, tarsus: 0.3, basket: false },
  { at: V3(0.24, -0.28, 0.44), yaw: 0.7, femur: 0.46, tibia: 0.46, tarsus: 0.34, basket: true },
];
const COXA = 0.1;
const HARD = { colour: SHELL, coat: 1, rough: 0.36 };
const knee = (r: number) => ball(r, r, r, 10, 14);

/** Bristles around a limb lying along +X. `keep` can leave bare patches. */
function bristles(length: number, radius: number, count: number, reach: [number, number], colour: number, keep = (_angle: number) => true) {
  const hairs: Hair[] = [];
  while (hairs.length < count) {
    const a = rnd() * TAU;
    if (!keep(a)) continue;
    const out = V3(0, Math.cos(a), Math.sin(a));
    hairs.push({
      root: out.clone().multiplyScalar(radius * 0.92).setX(rnd() * length),
      out,
      dir: out.clone().add(V3(rr(0.4, 0.9), rr(-0.15, 0.15), rr(-0.15, 0.15))),
      length: rr(...reach),
      radius: 0.0024,
      colour: rgb(rnd() < 0.25 ? 0x5a3618 : colour),
    });
  }
  return hairs;
}
const LIMB_HAIR = { curl: 0.16, rootShade: 0.45, coat: 0.45, shine: 0.22, thinFrom: 1.4 };

function buildCoxa(joint: THREE.Group) {
  new Part(HARD)
    .add(rodX(COXA * 1.1, capped((u) => 0.052 * (0.9 + 0.2 * Math.sin(Math.PI * u)), 0.15), { rings: 12 }))
    .add(knee(0.042), {}, V3(COXA, 0, 0))
    .build(joint, shell);
  addHair(joint, bristles(COXA, 0.05, 160, [0.03, 0.06], BLACK), LIMB_HAIR);
}

function buildFemur(joint: THREE.Group, length: number) {
  new Part(HARD)
    .add(rodX(length, capped((u) => 0.04 * (0.72 + 0.4 * Math.sin(Math.PI * u ** 0.8)) * (1 - 0.15 * u), 0.04), { rings: 22 }))
    .add(knee(0.031), {}, V3(length, 0, 0))
    .build(joint, shell);
  addHair(joint, bristles(length, 0.04, 380, [0.018, 0.046], BLACK), LIMB_HAIR);
}

/** Places something that lies along +X, turned sideways and then dipped. */
const bent = (at: THREE.Vector3, yaw: number, dip: number) =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, -yaw, dip)).setPosition(at);
const spur = (length: number) => rodX(length, capped((u) => 0.0065 * (1 - u) + 0.0008, 0.1, 0.02), { rings: 6, sides: 8 });

function buildTibia(joint: THREE.Group, length: number) {
  new Part(HARD)
    .add(rodX(length, capped((u) => 0.025 * (0.85 + 0.4 * u), 0.05), { rings: 20 }))
    .add(knee(0.021), {}, V3(length, 0, 0))
    .add(spur(0.075), { colour: CLAW }, bent(V3(length * 0.97, -0.02, 0), 0, -0.45))
    .build(joint, shell);
  addHair(joint, bristles(length, 0.028, 300, [0.016, 0.042], BLACK), LIMB_HAIR);
}

/* ---------- pollen baskets ---------- */

const LOAD = { depth: 0.09, height: 0.1 };
const pollenMaterial = surface({ relief: { texture: pollenRelief(), scale: 1.1, strength: 0.9 } });
/** A kneaded lump, a different colour for every flower visited. */
const loadShape = (() => {
  const g = reshape(ball(1, 1, 1, 30, 40), (p) =>
    p.multiplyScalar(1 + 0.07 * Math.sin(p.x * 5 + p.y * 4) * Math.cos(p.z * 5) + 0.05 * Math.sin(p.x * 9 - p.z * 7) * Math.sin(p.y * 8)),
  );
  const [deep, bright] = [rgb(0xa0540a), rgb(0xcc8616)];
  return paint(g, (p) => {
    const t = 0.5 + 0.5 * Math.sin(p.x * 4 + p.y * 3 + p.z * 2);
    return { colour: mix(deep, bright, t), rough: 0.9, coat: 0, glow: 0.06 };
  });
})();

interface PollenLoad {
  mesh: THREE.Mesh;
  /** Scale when the basket is full. */
  full: THREE.Vector3;
}
export const pollenLoads: PollenLoad[] = [];

/** Broad, flat and shiny on the outside, fenced in by long curved hairs. */
function buildBasket(joint: THREE.Group, length: number) {
  const width = (u: number) => 0.046 * (0.72 + 0.7 * u - 0.18 * u * u);
  new Part(HARD)
    .add(rodX(length, capped(width, 0.05), { rings: 26, sides: 20 }).scale(1, 1, 0.42), { coat: 1.6, rough: 0.24, relief: 0.5 })
    .add(knee(0.026), {}, V3(length, 0, 0))
    .build(joint, shell);
  const hairs = SIDES.flatMap((s) =>
    Array.from({ length: 170 }, (): Hair => {
      const u = rr(0.04, 1);
      const out = V3(0, s, 0.3).normalize();
      return {
        root: V3(u * length, s * width(u) * 0.95, rr(-0.008, 0.012)),
        out,
        dir: V3(rr(0.1, 0.5), s * rr(0.6, 1.1), rr(0.4, 1)),
        length: rr(0.07, 0.135),
        radius: 0.0028,
        colour: rgb(rnd() < 0.3 ? 0xc07c22 : 0x3a2412),
      };
    }),
  );
  addHair(joint, [...hairs, ...bristles(length, 0.03, 160, [0.03, 0.05], BLACK, (a) => Math.sin(a) < -0.2)], { ...LIMB_HAIR, curl: 0.3 });

  const load = mesh(loadShape, pollenMaterial, joint);
  load.position.set(length * 0.6, 0, 0.05);
  pollenLoads.push({ mesh: load, full: V3(length * 0.42, LOAD.height, LOAD.depth) });
}

/* ---------- foot ---------- */

/** Share of the foot taken by each of its five links. */
const LINKS = [0.42, 0.15, 0.13, 0.12, 0.18];
function buildFoot(joint: THREE.Group, length: number, basket: boolean) {
  const foot = new Part({ ...HARD, colour: 0x2a1b10 });
  LINKS.reduce((x, share, k) => {
    const link = length * share;
    const wide = (k === 0 ? (basket ? 0.031 : 0.021) : 0.0165) * (1 - k * 0.06);
    // Each link flares at its end and cups the next.
    foot.add(rodX(link * 1.06, capped((u) => wide * (0.68 + 0.42 * u), 0.12), { rings: 10, sides: 12 }).scale(1, 1, k === 0 && basket ? 0.6 : 0.85), {}, V3(x, 0, 0));
    return x + link;
  }, 0);
  // Hooked claws: each in two pieces, splayed apart.
  SIDES.forEach((s) => {
    foot.add(spur(0.036), { colour: CLAW, coat: 1.4 }, bent(V3(length, 0, s * 0.008), s * 0.45, -0.35));
    foot.add(spur(0.03), { colour: CLAW, coat: 1.4 }, bent(V3(length + 0.028, -0.01, s * 0.022), s * 0.2, -1.35));
  });
  foot.add(ball(0.014, 0.008, 0.012, 8, 10), { colour: 0x6a4524, coat: 0.4, glow: 0.4 }, V3(length + 0.006, -0.008, 0));
  foot.build(joint, shell);
  const brush = basket ? 260 : 170;
  addHair(joint, bristles(length * 0.95, 0.016, brush, [0.018, 0.042], AMBER), { ...LIMB_HAIR, segments: 3 });
}

/* ---------- assembly ---------- */

interface Leg {
  /** Coxa, femur, tibia, foot. */
  joints: THREE.Group[];
  /** 0 front, 1 middle, 2 hind. */
  pair: number;
  left: boolean;
}
export const legs: Leg[] = sides.flatMap((side, si) =>
  PLANS.map((plan, pair) => {
    const root = group(side, plan.at);
    root.rotation.y = plan.yaw;
    const coxa = group(root);
    const femur = group(coxa, V3(COXA, 0, 0));
    const tibia = group(femur, V3(plan.femur, 0, 0));
    const foot = group(tibia, V3(plan.tibia, 0, 0));
    buildCoxa(coxa);
    buildFemur(femur, plan.femur);
    if (plan.basket) buildBasket(tibia, plan.tibia);
    else buildTibia(tibia, plan.tibia);
    buildFoot(foot, plan.tarsus, plan.basket);
    return { joints: [coxa, femur, tibia, foot], pair, left: si === 1 };
  }),
);

/** Bend of each joint: one row per pair of legs. */
export const POSE = {
  fly: [
    [-1.2, -0.3, -1.5, 0.2],
    [-1.3, -0.2, -1.4, 0.3],
    [-1.45, 0.2, -0.6, 0.2],
  ],
  stand: [
    [-0.85, 0.55, -1.5, 0.6],
    [-0.95, 0.6, -1.45, 0.6],
    [-1, 0.55, -1.4, 0.55],
  ],
  yawFly: [0.45, 0.4, 0.75],
};
