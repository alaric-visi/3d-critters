/** THE MOTH: a furry body, feathered antennae, four wings and six thin legs. Head towards +Z, back towards +Y. */
import * as THREE from 'three';
import { mixPaint, plain } from '../finish';
import { Part, ball, capped, group, loft, scatter, sweep } from '../geometry';
import type { Hair } from '../hair';
import { scene } from '../scene';
import { Skin, mirrorLimb, type Limb } from '../skin';
import { surface } from '../surface';
import { grainRelief } from '../textures';
import { SIDES, V3, bell, lerp, makeRng, mirrored, ramp } from '../utils';
import { foreWing, hindWing } from './wings';

const rng = makeRng(2468);
const { rnd, rr } = rng;

export const moth = group(scene);
const skin = new Skin();
const FUR = { brown: plain(0x8a6f50), pale: plain(0xd6c3a0), deep: plain(0x3c2b1d), eye: plain(0x0b0705) };

/* ---------- body ---------- */

const part = new Part({ rough: 0.9, relief: 0.4 });
const girth = capped((t) => lerp(0.115, 0.05, t) * (1 + 0.12 * bell(t - 0.35, 0.25)), 0.12, 0.08);
const abdomen = loft((t) => ({ x: 0.5 * t, tall: girth(t) * (1 - 0.05 * Math.cos(t * 44)), wide: girth(t) * (1 - 0.05 * Math.cos(t * 44)) }), { rings: 56, sides: 22 })
  .rotateY(Math.PI / 2)
  .translate(0, -0.01, 0.04);
const chest = ball(0.125, 0.12, 0.165, 18, 24).translate(0, 0.01, 0.13);
const head = ball(0.075, 0.07, 0.065, 14, 20).translate(0, 0, 0.32);
const furs = [
  { on: abdomen, count: 1500, long: 0.042 },
  { on: chest, count: 2300, long: 0.08 },
  { on: head, count: 650, long: 0.045 },
].flatMap(({ on, count, long }) =>
  scatter(on, count, rng).map(({ point, normal }): Hair => {
    const ring = 0.5 + 0.5 * Math.cos((0.04 - point.z) * 88);
    const colour = point.z < 0.03 ? mixPaint(FUR.brown, FUR.pale, 0.7 * ring) : mixPaint(FUR.pale, FUR.brown, ramp(0.02, 0.08, Math.abs(point.x)));
    return { root: point, out: normal, dir: normal.clone().multiplyScalar(0.9).add(V3(0, 0, -0.75)), length: long * rr(0.6, 1.2), radius: 0.0026, colour };
  }),
);
part.add(abdomen, ({ z }) => mixPaint(FUR.deep, FUR.brown, 0.5 + 0.5 * Math.cos((0.04 - z) * 88)));
part.add(chest, FUR.brown).add(head, FUR.brown);
SIDES.forEach((s) => {
  part.add(ball(0.03, 0.034, 0.032, 10, 16), { ...FUR.eye, rough: 0.1, coat: 1, relief: 0 }, V3(s * 0.058, 0.008, 0.345));
  // Three thin legs a side, drawn in.
  [0.22, 0.13, 0.05].forEach((z, k) => {
    const points = [V3(s * 0.06, -0.07, z), V3(s * (0.2 + 0.03 * k), -0.05, z + 0.1 - 0.12 * k), V3(s * (0.27 + 0.04 * k), -0.17, z + 0.1 - 0.17 * k)];
    part.add(sweep(new THREE.CatmullRomCurve3(points), capped((t) => 0.014 * (1 - 0.6 * t), 0.04), { rings: 14, sides: 7 }), { ...FUR.brown, rough: 0.7 });
  });
});
skin.attach({ shape: part.geometry(), hairs: furs }, moth);

/* ---------- antennae ---------- */

/** A curved stem with a row of fine teeth on each side. Right side. */
function antenna(): Limb {
  const stem = new Part({ ...FUR.deep, rough: 0.7, relief: 0 });
  const curve = new THREE.QuadraticBezierCurve3(V3(), V3(0.1, 0.06, 0.18), V3(0.26, 0.03, 0.3));
  stem.add(sweep(curve, capped((t) => 0.008 * (1 - 0.7 * t), 0.04), { rings: 18, sides: 6 }));
  const teeth = Array.from({ length: 90 }, (_, k): Hair => {
    const t = 0.06 + (0.92 * k) / 90;
    const along = curve.getTangentAt(t);
    const out = V3(along.z, 0.15, -along.x).multiplyScalar(SIDES[k % 2]);
    return { root: curve.getPointAt(t), out: V3(0, 1, 0), dir: out.add(along.multiplyScalar(0.5)), length: 0.075 * Math.sin(Math.PI * (0.12 + 0.8 * t)), radius: 0.0028, colour: rnd() < 0.7 ? FUR.brown : FUR.deep };
  });
  return { shape: stem.geometry(), hairs: teeth };
}
const rightAntenna = antenna();
const antennae = SIDES.map((s) => {
  const joint = group(moth, V3(s * 0.03, 0.045, 0.355));
  skin.attach(s > 0 ? rightAntenna : mirrorLimb(rightAntenna, 'x'), joint);
  return { s, joint };
});

/* ---------- wings ---------- */

const wings = [
  { shape: foreWing, root: V3(0.07, 0.05, 0.17), rear: 0 },
  { shape: hindWing, root: V3(0.07, 0.035, 0.07), rear: 1 },
].flatMap(({ shape, root, rear }) =>
  SIDES.map((s) => {
    const joint = group(moth, mirrored(s, root));
    skin.attach(s > 0 ? shape : mirrorLimb(shape, 'x'), joint);
    return { s, rear, joint };
  }),
);

const { mesh, coat } = skin.build(surface({ relief: grainRelief, skinning: true, side: THREE.DoubleSide }), moth, { curl: 0.2, rootShade: 0.55, coat: 0.8, shine: 0.04, segments: 3, sway: 0.1, thinFrom: 5 });

export function showMoth(shown: boolean) {
  mesh.visible = shown;
  if (coat) coat.visible = shown;
}
showMoth(false);

/** `flap` is how hard the wings beat, `folded` how far silk has pressed them down against the body. */
export function poseMoth(t: number, { flap, folded, flying }: { flap: number; folded: number; flying: boolean }) {
  const beat = t * (flying ? 44 : 30);
  wings.forEach(({ s, rear, joint }) => {
    const lift = (flying ? 0.25 : 0.12) + flap * (flying ? 0.95 * Math.sin(beat - rear * 0.5) : 0.75 * Math.max(0, Math.sin(beat - rear * 0.5)));
    joint.rotation.set(0, s * lerp(rear ? 0.12 : 0, rear ? 1.25 : 1.15, folded), s * lerp(lift, -0.35 - 0.25 * rear, folded));
  });
  antennae.forEach(({ s, joint }) => joint.rotation.set(0.12 * Math.sin(t * 3.1 + s) * (1 - folded), s * lerp(0.08 * Math.sin(t * 2.3 + s), 2.2, folded), 0));
}
