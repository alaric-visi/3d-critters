/** The front of the body: a furrowed shield with a raised head and eight eyes, the jaws, and the breastplate and leg bases below. */
import * as THREE from 'three';
import { dim, mixPaint } from '../finish';
import { Part, aim, ball, between, blend, capped, ellipsoid, group, loft, mold, reshape, scatter, sweep } from '../geometry';
import type { Hair } from '../hair';
import { mirrorLimb } from '../skin';
import { SIDES, V3, bell, lerp, makeRng, mirrored, ramp } from '../utils';
import { addShaft, addSpine } from './limbs';
import { COLOURS, LEG_PLANS, body, skin } from './rig';

const rng = makeRng(2211);
const { rnd, rr } = rng;

/* ---------- shield ---------- */

/** The pit in the middle of the back, which the furrows spread out from. */
const FOVEA_Z = -0.12;
/** Depth of the furrows, 0..1, at a point on the back. */
function furrows(x: number, y: number, z: number) {
  const side = Math.abs(x);
  const top = ramp(-0.02, 0.07, y);
  const far = Math.hypot(x, z - FOVEA_Z);
  const pit = bell(Math.hypot(x / 0.02, (z - FOVEA_Z) / 0.06), 1);
  // The groove that sets the head apart.
  const collar = bell(side - (0.03 + 0.62 * Math.max(0, z - FOVEA_Z) ** 1.15), 0.016) * ramp(FOVEA_Z, FOVEA_Z + 0.06, z) * ramp(0.4, 0.26, z);
  const angle = Math.atan2(side, z - FOVEA_Z);
  const rays = [1.12, 1.62, 2.12, 2.62].reduce((sum, at) => sum + bell((angle - at) * far, 0.013 + 0.03 * far), 0);
  return top * Math.max(pit, 0.95 * collar, 0.75 * Math.min(1, rays) * ramp(0.05, 0.12, far) * ramp(0.4, 0.3, far));
}

const part = new Part({ rough: 0.34, coat: 0.7, relief: 0.45 });
const shield = mold(
  (p) => {
    const chest = ellipsoid(0, -0.01, -0.03, 0.355, 0.17, 0.4)(p);
    const head = ellipsoid(0, 0.045, 0.27, 0.195, 0.15, 0.235)(p);
    const brow = ellipsoid(0, 0.105, 0.43, 0.105, 0.07, 0.075)(p);
    return blend(0.05, blend(0.09, chest, head), brow);
  },
  { centre: V3(0, 0, 0.08), reach: 0.75, rings: 110, sides: 132 },
);
reshape(shield, (p) => p.addScaledVector(p.clone().sub(V3(0, -0.05, 0.05)).normalize(), -0.021 * furrows(p.x, p.y, p.z)));
part.add(shield, ({ x, y, z }) => {
  const furrow = furrows(x, y, z);
  const side = Math.abs(x);
  const margin = ramp(0.2, 0.34, Math.hypot(x, (z + 0.03) * 0.88)) * ramp(0.38, 0.2, z);
  // A dark wedge runs back from the eyes, with a pale stripe each side.
  const wedge = bell(side, 0.03 + 0.09 * ramp(-0.15, 0.4, z)) * ramp(-0.18, 0, z);
  const tone = mixPaint(mixPaint(COLOURS.carapace, COLOURS.carapacePale, 0.8 * margin + 0.3 * bell(side - 0.13, 0.05) * ramp(0, 0.2, z)), COLOURS.carapaceDark, Math.max(0.75 * wedge, 0.85 * furrow));
  return { ...tone, open: (1 - 0.6 * furrow) * lerp(0.25, 1, ramp(-0.12, 0.05, y)) };
});
const down = scatter(shield, 900, rng, (p, n) => n.y > -0.15 && furrows(p.x, p.y, p.z) < 0.4).map(
  ({ point, normal }): Hair => ({
    root: point,
    out: normal,
    dir: normal.clone().multiplyScalar(rr(0.35, 0.8)).add(V3(0, 0, point.z > 0.38 ? 0.8 : -0.9)),
    length: rr(0.035, 0.085),
    radius: 0.0019,
    colour: rnd() < 0.8 ? COLOURS.hair : COLOURS.hairDark,
  }),
);

/* ---------- eyes ---------- */

const EYE = { ...COLOURS.eye, rough: 0.04, coat: 1, relief: 0 };
/** Two rows of four, right side: place, direction, size. */
const EYES = [
  { at: V3(0.042, 0.112, 0.497), facing: V3(0.25, 0.1, 1), size: 0.031 },
  { at: V3(0.047, 0.169, 0.452), facing: V3(0.35, 0.8, 0.7), size: 0.034 },
  { at: V3(0.142, 0.072, 0.456), facing: V3(0.8, 0.1, 0.8), size: 0.022 },
  { at: V3(0.157, 0.098, 0.418), facing: V3(0.9, 0.55, 0.35), size: 0.022 },
];
SIDES.forEach((s) =>
  EYES.forEach(({ at, facing, size }) => {
    const place = aim(mirrored(s, at), mirrored(s, facing));
    part.add(new THREE.TorusGeometry(size * 0.95, size * 0.26, 8, 24), { ...COLOURS.carapaceDark, rough: 0.4, open: 0.7 }, place);
    part.add(ball(size, size, size * 0.9, 14, 20), EYE, place);
  }),
);

/* ---------- underside ---------- */

part
  .add(ball(0.3, 0.09, 0.35, 18, 30), { ...COLOURS.membrane, rough: 0.6, coat: 0.2, open: 0.4 }, V3(0, -0.07, 0))
  // The breastplate, and the lip in front of it.
  .add(ball(0.15, 0.045, 0.2, 16, 26), { ...COLOURS.sternum, open: 0.75 }, V3(0, -0.15, -0.02))
  .add(ball(0.055, 0.035, 0.055, 12, 18), { ...COLOURS.sternum, open: 0.7 }, V3(0, -0.145, 0.22))
  // The waist.
  .add(sweep(new THREE.LineCurve3(V3(0, 0.0, -0.36), V3(0, 0.05, -0.56)), () => 0.055, { rings: 6, sides: 16 }), { ...COLOURS.membrane, open: 0.5 });
SIDES.forEach((s) => {
  part.add(ball(0.05, 0.042, 0.075, 12, 18), { ...dim(COLOURS.jaw, 1.2), open: 0.7 }, V3(s * 0.08, -0.14, 0.3));
  LEG_PLANS.forEach(({ hip, thick }) => {
    // The fixed first piece of each leg, fanning out from the breastplate, and the ring it turns in.
    const [from, to] = [V3(s * 0.1, -0.12, hip.z * 0.72), mirrored(s, hip)];
    const base = new Part({ rough: 0.36, coat: 0.6, relief: 0.4 });
    addShaft(base, { length: from.distanceTo(to) + 0.02, tall: thick * 1.05, wide: thick * 1.2, colour: dim(COLOURS.leg, 0.75), taper: 0.05, rings: 14, sides: 20 });
    base.add(ball(thick * 0.75, thick * 0.92, thick * 0.92, 14, 20), { ...COLOURS.band, open: 0.7 }, V3(from.distanceTo(to), 0, 0));
    skin.attach({ shape: base.geometry().applyMatrix4(between(from, to)) }, body);
  });
});
skin.attach({ shape: part.geometry(), hairs: down }, body);

/* ---------- jaws ---------- */

/** Way the jaws point, and their length. */
const REACH = V3(0, -0.62, 0.52).normalize();
const JAW = 0.24;
const toJaw = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(1, 0, 0), REACH));

function jawBase() {
  const base = new Part({ rough: 0.26, coat: 0.9, relief: 0.35 });
  const swell = capped((t) => 0.082 * (0.86 + 0.24 * Math.sin(Math.PI * (0.1 + 0.75 * t))) * (1 - 0.22 * t), 0.14, 0.1);
  base.add(loft((t) => ({ x: JAW * t, y: 0.02 * Math.sin(Math.PI * t), tall: swell(t), wide: swell(t) * 0.88 }), { rings: 30, sides: 28 }), ({ x, y }) => ({
    ...mixPaint(COLOURS.jaw, COLOURS.carapaceDark, 0.8 * ramp(0.5, 1, x / JAW)),
    open: lerp(0.5, 1, ramp(-0.05, 0.05, y)) * ramp(-0.02, 0.05, x),
  }));
  // Teeth along the groove the fang folds into.
  for (let k = 0; k < 4; k++) addSpine(base, V3(JAW * (0.74 + 0.07 * k), -0.055, -0.035 + 0.02 * (k % 2)), V3(0.6, -1, -0.3), 0.028, 0.009);
  const fur = Array.from({ length: 130 }, (): Hair => {
    const [t, a] = [rr(0.1, 0.95), rr(-1.5, 1.5)];
    const out = V3(0, Math.cos(a), Math.sin(a));
    return { root: V3(JAW * t, 0.02 * Math.sin(Math.PI * t) + 0.95 * swell(t) * out.y, 0.84 * swell(t) * out.z), out, dir: out.clone().multiplyScalar(0.7).setX(1), length: rr(0.03, 0.075), radius: 0.0018, colour: rnd() < 0.6 ? COLOURS.hair : COLOURS.hairDark };
  });
  const turned = (v: THREE.Vector3) => v.applyMatrix4(toJaw);
  return { shape: base.geometry().applyMatrix4(toJaw), hairs: fur.map((hair) => ({ ...hair, root: turned(hair.root), out: turned(hair.out), dir: turned(hair.dir) })) };
}
/** Folded inwards under the end of the jaw. It swings about Z. */
function fang() {
  const part = new Part({ rough: 0.12, coat: 1, relief: 0 });
  const curve = new THREE.CatmullRomCurve3([V3(0, 0.015, 0), V3(-0.012, -0.035, 0.012), V3(-0.045, -0.085, 0.006), V3(-0.085, -0.112, -0.012)]);
  part.add(sweep(curve, capped((t) => 0.024 * (1 - 0.86 * t), 0.08, 0.04), { rings: 22, sides: 14 }), ({ y }) => mixPaint(COLOURS.fang, COLOURS.dark, ramp(-0.03, -0.09, y)));
  return { shape: part.geometry() };
}
const [rightBase, rightFang] = [jawBase(), fang()];
/** Left then right. */
export const jaws = SIDES.map((s) => {
  const base = group(body, V3(s * 0.078, -0.01, 0.42));
  const tip = group(base, REACH.clone().multiplyScalar(JAW * 0.95).add(V3(s * 0.012, 0, 0)));
  const own = s > 0 ? [rightBase, rightFang] : [mirrorLimb(rightBase, 'x'), mirrorLimb(rightFang, 'x')];
  skin.attach(own[0], base).attach(own[1], tip);
  return { s, base, tip };
});
