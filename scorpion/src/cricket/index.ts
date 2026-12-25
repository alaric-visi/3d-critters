/** THE CRICKET, in its natural colours. +Z is forward. It is modelled small and scaled up whole. */
import * as THREE from 'three';
import { mixPaint, plain } from '../finish';
import { Part, aim, ball, capped, ellipsoid, blend, grid, group, loft, mold, sweep } from '../geometry';
import { scene } from '../scene';
import { Skin, mirrorLimb } from '../skin';
import { surface } from '../surface';
import { shellRelief } from '../textures';
import { SIDES, V3, bell, lerp, mirrored, ramp } from '../utils';

const COLOURS = {
  body: plain(0x5a3c22),
  pale: plain(0x9a7a4c),
  leg: plain(0x85602f),
  wing: plain(0x75532f),
  vein: plain(0xa88a5a),
  dark: plain(0x160d08),
  eye: plain(0x0b0604),
};
const SCALE = 1.35;
/** Height of its middle above the ground when it stands. */
export const CRICKET_Y = 0.135;

export const cricket = group(scene);
cricket.scale.setScalar(SCALE);
export const abdomen = group(cricket, V3(0, 0.005, 0.07));
const skin = new Skin();

const backwards = (g: THREE.BufferGeometry) => g.rotateY(Math.PI / 2);

/* ---------- head and saddle ---------- */

const front = new Part({ rough: 0.3, coat: 0.9, relief: 0.35 });
front.add(
  // A round brow over a short, blunt face.
  mold((p) => blend(0.03, ellipsoid(0, 0.045, 0.235, 0.08, 0.075, 0.062)(p), ellipsoid(0, -0.02, 0.252, 0.056, 0.062, 0.045)(p)), { centre: V3(0, 0.02, 0.24), reach: 0.2, rings: 34, sides: 40 }),
  ({ x, y }) => mixPaint(COLOURS.body, COLOURS.pale, 0.6 * bell(Math.abs(x) - 0.03, 0.008) * ramp(0.03, 0.08, y) + 0.5 * ramp(-0.03, -0.07, y)),
);
front.add(
  // The saddle behind it, with a rolled rim front and back.
  backwards(
    loft((t) => ({ x: 0.155 * t - 0.2, tall: 0.082 * capped((u) => 1 + 0.05 * bell(u - 0.08, 0.05) + 0.04 * bell(u - 0.92, 0.05), 0.05)(t), wide: 0.094 * capped((u) => 1 + 0.05 * bell(u - 0.08, 0.05) + 0.04 * bell(u - 0.92, 0.05), 0.05)(t), y: 0.02 }), { rings: 30, sides: 40 }),
  ),
  ({ x, y, z }) => mixPaint(COLOURS.body, COLOURS.pale, 0.55 * bell(Math.abs(x) - 0.045, 0.014) * bell(z - 0.12, 0.03) * ramp(0.05, 0.08, y) + 0.4 * ramp(0.02, -0.03, y)),
);
SIDES.forEach((s) => {
  front.add(ball(0.027, 0.031, 0.024, 14, 18), { ...COLOURS.eye, rough: 0.06, coat: 1, relief: 0 }, V3(s * 0.07, 0.055, 0.255));
  // Mouth feelers.
  front.add(sweep(new THREE.CatmullRomCurve3([V3(s * 0.03, -0.055, 0.275), V3(s * 0.045, -0.085, 0.31), V3(s * 0.035, -0.12, 0.315)]), capped((t) => 0.0065 * (0.8 + 0.5 * t), 0.08, 0.1), { rings: 12, sides: 8 }), COLOURS.pale);
});
skin.attach({ shape: front.geometry() }, cricket);

/* ---------- abdomen ---------- */

const rear = new Part({ rough: 0.38, coat: 0.7, relief: 0.4 });
const LENGTH = 0.36;
const RINGS = 8;
rear.add(
  backwards(
    loft((t) => {
      const fat = capped((u) => (0.88 + 0.12 * Math.sin(Math.PI * u)) * (1 - 0.35 * ramp(0.6, 1, u)) * (1 + 0.035 * ((u * RINGS) % 1)), 0.08, 0.07)(t);
      return { x: LENGTH * t - 0.02, tall: 0.076 * fat, wide: 0.087 * fat };
    }, { rings: 80, sides: 36 }),
  ),
  ({ y, z }) => {
    const ring = ((-z / LENGTH) * RINGS + 0.44) % 1;
    const tone = mixPaint(COLOURS.body, COLOURS.pale, 0.55 * ramp(0.02, -0.05, y) + 0.3 * ramp(0.85, 0.97, ring));
    return { ...tone, light: tone.light * (1 - 0.4 * bell(ring, 0.12)) };
  },
);
SIDES.forEach((s) => rear.add(sweep(new THREE.CatmullRomCurve3([V3(s * 0.035, 0.01, -0.32), V3(s * 0.075, 0.03, -0.42), V3(s * 0.12, 0.035, -0.53)]), capped((t) => 0.0085 * (1 - 0.88 * t), 0.05), { rings: 18, sides: 8 }), COLOURS.leg));
rear.add(sweep(new THREE.CatmullRomCurve3([V3(0, -0.015, -0.32), V3(0, -0.01, -0.45), V3(0, 0.005, -0.6)]), capped((t) => 0.0075 * (1 - 0.3 * t + 0.5 * bell(t - 0.95, 0.05)), 0.03), { rings: 20, sides: 8 }), COLOURS.dark);
skin.attach({ shape: rear.geometry() }, abdomen);

/* ---------- wings ---------- */

/** How near a raised vein is, `u` along the wing and `across` it. */
const veinAt = (u: number, across: number) => Math.max(bell((across * 6 + u * 0.8) % 1 - 0.5, 0.09), 0.7 * bell((u * 13 + across * 1.7) % 1 - 0.5, 0.07));
/** One leathery forewing: flat over the back, folded down the flank, with raised veins. Right side. */
function wing() {
  const face = (up: 1 | -1) =>
    grid(56, 30, (u, v) => {
      const across = up > 0 ? 1 - v : v;
      const width = 0.135 * (1 - 0.55 * ramp(0.72, 1, u) ** 2);
      const out = across * width;
      const fold = Math.max(0, out - 0.082);
      const vein = veinAt(u, across);
      return V3(Math.min(out, 0.082) + fold * 0.35 - 0.012, 0.012 * Math.sin(Math.PI * Math.min(1, across * 1.5)) - fold * 0.95 - 0.02 * u + up * 0.0018 + (up > 0 ? 0.0032 * vein : 0), -0.4 * u);
    });
  const part = new Part({ rough: 0.42, coat: 0.5, relief: 0.2 });
  ([1, -1] as const).forEach((up) =>
    part.add(face(up), (_p, _n, uv) => {
      const across = up > 0 ? 1 - uv.y : uv.y;
      return mixPaint(COLOURS.wing, COLOURS.vein, 0.65 * veinAt(uv.x, across) + 0.3 * bell(across - 0.62, 0.05));
    }),
  );
  return { shape: part.geometry() };
}
const rightWing = wing();
const wings = SIDES.map((s) => {
  const joint = group(cricket, V3(0, 0.085 + (s > 0 ? 0.004 : 0), 0.085));
  skin.attach(s > 0 ? rightWing : mirrorLimb(rightWing, 'x'), joint);
  return { s, joint };
});

/* ---------- feelers ---------- */

const feeler = new Part({ ...COLOURS.leg, rough: 0.5, relief: 0 });
feeler.add(sweep(new THREE.CatmullRomCurve3([V3(), V3(0.12, 0.12, 0.25), V3(0.35, 0.15, 0.35), V3(0.62, 0.08, 0.25), V3(0.8, 0, 0.05)]), capped((t) => 0.0062 * (1 - 0.8 * t) * (1 + 0.1 * Math.cos(t * 300)), 0.01), { rings: 90, sides: 6 }));
const feelers = SIDES.map((s) => {
  const joint = group(cricket, V3(s * 0.028, 0.075, 0.29));
  skin.attach(s > 0 ? { shape: feeler.geometry() } : mirrorLimb({ shape: feeler.geometry() }, 'x'), joint);
  return { s, joint };
});

/* ---------- legs ---------- */

interface LegPlan {
  z: number;
  /** How far round towards the front the leg points. */
  yaw: number;
  thigh: number;
  shin: number;
  hind: boolean;
}
const LEGS: LegPlan[] = [
  { z: 0.17, yaw: 0.55, thigh: 0.11, shin: 0.13, hind: false },
  { z: 0.08, yaw: 0.15, thigh: 0.12, shin: 0.14, hind: false },
  { z: -0.02, yaw: -1.24, thigh: 0.28, shin: 0.3, hind: true },
];
function thigh({ thigh: length, hind }: LegPlan) {
  const part = new Part({ rough: 0.35, coat: 0.7, relief: 0.4 });
  const fat = hind ? (t: number) => 0.046 * Math.sin(Math.PI * (0.14 + 0.8 * t)) * (1 - 0.35 * t) + 0.008 : (t: number) => 0.015 * (1 - 0.25 * t) + 0.003;
  const width = capped(fat, 0.05);
  part.add(loft((t) => ({ x: length * t, tall: width(t), wide: width(t) * (hind ? 0.55 : 0.8) }), { rings: hind ? 44 : 14, sides: 18 }), ({ x, y }) => {
    const t = x / length;
    // Herringbone ribs across the jumping muscle.
    const rib = hind ? bell(((t * 15 + Math.abs(y) * 45) % 1) - 0.5, 0.2) * ramp(0.02, 0.15, t) * ramp(0.85, 0.7, t) : 0;
    const tone = mixPaint(COLOURS.leg, COLOURS.pale, 0.35 * rib);
    return { ...tone, light: tone.light * lerp(1, 0.45, ramp(0.85, 1, t)) };
  });
  return { shape: part.geometry() };
}
function shin({ shin: length, hind }: LegPlan) {
  const part = new Part({ rough: 0.35, coat: 0.7, relief: 0.2 });
  const thick = hind ? 0.012 : 0.009;
  part.add(loft((t) => ({ x: length * t, tall: capped(() => thick * (1 - 0.35 * t), 0.04)(t), wide: capped(() => thick * (1 - 0.35 * t), 0.04)(t) }), { rings: 14, sides: 10 }), COLOURS.leg);
  if (hind)
    for (let k = 0; k < 12; k++) {
      const side = k % 2 ? 1 : -1;
      const spine = sweep(new THREE.LineCurve3(V3(), V3(0, 0, 0.036)), capped((t) => 0.0048 * (1 - 0.9 * t), 0.05), { rings: 3, sides: 5 });
      part.add(spine, COLOURS.dark, aim(V3(length * (0.22 + k * 0.065), 0.004, side * 0.007), V3(0.6, 0.5, side)));
    }
  // The foot lies nearly flat, ending in two claws.
  const foot = new THREE.CatmullRomCurve3([V3(length - 0.004, 0, 0), V3(length + 0.03, 0.022, 0), V3(length + 0.075, 0.056, 0)]);
  part.add(sweep(foot, capped((t) => 0.0072 * (1 - 0.4 * t) * (1 + 0.25 * Math.cos(t * 19)), 0.06), { rings: 22, sides: 8 }), COLOURS.leg);
  SIDES.forEach((s) => part.add(sweep(new THREE.LineCurve3(foot.getPointAt(0.97), foot.getPointAt(1).add(V3(0.014, 0.004, s * 0.011))), capped((t) => 0.003 * (1 - 0.8 * t), 0.1), { rings: 4, sides: 5 }), COLOURS.dark));
  return { shape: part.geometry() };
}
const legs = LEGS.flatMap((plan) => {
  const [upper, lower] = [thigh(plan), shin(plan)];
  return SIDES.map((s) => {
    const hip = group(cricket, mirrored(s, V3(0.06, -0.012, plan.z)));
    hip.rotation.set(0, -s * plan.yaw, 0, 'YXZ');
    const knee = group(hip, V3(s * plan.thigh, 0, 0));
    skin.attach(s > 0 ? upper : mirrorLimb(upper, 'x'), hip).attach(s > 0 ? lower : mirrorLimb(lower, 'x'), knee);
    return { ...plan, s, hip, knee };
  });
});

const { mesh } = skin.build(surface({ relief: { ...shellRelief, scale: 4, strength: 0.4 }, skinning: true, side: THREE.DoubleSide }), cricket);
export const showCricket = (visible: boolean) => (mesh.visible = visible);
showCricket(false);

interface Pose {
  /** 0 standing, 1 legs flung straight for a jump. */
  jump?: number;
  /** How hard it struggles. */
  kick?: number;
  chirping?: boolean;
  flying?: boolean;
}
export function poseCricket(t: number, { jump = 0, kick = 0, chirping = false, flying = false }: Pose) {
  legs.forEach(({ s, z, hind, hip, knee }) => {
    const beat = t * 14 + z * 20 + (s > 0 ? 0 : 1.7);
    hip.rotation.z = s * (hind ? 0.95 - 0.8 * jump + 0.4 * kick * Math.sin(beat) : 0.55 + 0.5 * kick * Math.sin(beat));
    knee.rotation.z = -s * (hind ? 2.3 - 1.8 * jump - 0.6 * kick * Math.sin(beat + 1) : 1.45 + 0.5 * kick * Math.sin(beat + 1.3));
  });
  feelers.forEach(({ s, joint }) => joint.rotation.set(0.15 * Math.sin(t * 2.3 + s) + 0.4 * kick * Math.sin(t * 9 + s), 0.25 * Math.sin(t * 1.7 + s * 2), 0));
  // It sings by raising its wings and rubbing one over the other.
  wings.forEach(({ s, joint }) => {
    joint.rotation.x = chirping ? 0.3 : flying ? 0.14 : 0;
    joint.rotation.z = s * (chirping ? 0.1 + 0.07 * Math.sin(t * 75) : 0.3 * kick * Math.max(0, Math.sin(t * 30)));
  });
}
