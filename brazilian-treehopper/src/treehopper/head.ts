/** Head: broad ridged face, faceted eyes, simple eyes, bristle antennae and the feeding beak. */
import * as THREE from 'three';
import { Part, ball, blend, capped, ellipsoid, group, mesh, mold, rod, scatter } from '../geometry';
import { addHair } from '../hair';
import { iriMat } from '../iridescence';
import { eyeRelief } from '../textures';
import { SIDES, V3, bell, lerp, makeRng, ramp } from '../utils';
import { body, shell } from './rig';

const rng = makeRng(1187);
const { rr } = rng;

export const head = group(body, V3(0, -0.02, 0.66));
head.rotation.x = 0.35;

const skull = ellipsoid(0, 0, 0, 0.25, 0.2, 0.17);
const face = ellipsoid(0, -0.05, 0.1, 0.19, 0.17, 0.09);
const muzzle = ellipsoid(0, -0.18, 0.11, 0.085, 0.07, 0.06);
const EYE = { x: 0.215, y: 0.04, z: 0.03, r: V3(0.1, 0.11, 0.1) };
/** Raised collar the eye sits in. */
const socket = ellipsoid(0.165, EYE.y, EYE.z, 0.075, 0.122, 0.112);

/** 1 on the swollen face plate, 0 on the crown. */
const onFace = (p: THREE.Vector3) => ramp(0.07, 0.0, p.y + 0.5 * p.x * p.x) * ramp(0.1, 0.14, p.z);
/** Curved grooves either side of a smooth midline, where the sucking muscles attach. */
const grooves = (p: THREE.Vector3) =>
  onFace(p) * ramp(0.018, 0.05, Math.abs(p.x)) * ramp(0.17, 0.12, Math.abs(p.x)) * (0.5 + 0.5 * Math.sin(p.y * 270 + Math.abs(p.x) * 95));

const headShape = mold(
  (p) => {
    const mirrored = V3(Math.abs(p.x), p.y, p.z);
    const mass = blend(0.025, blend(0.02, skull(p), socket(mirrored)), face(p), muzzle(p));
    const keel = 0.006 * bell(p.x, 0.012) * ramp(-0.02, 0.1, p.y);
    return mass + 0.0042 * grooves(p) - keel;
  },
  { centre: V3(0, -0.03, 0.03), reach: 0.36, rings: 100, sides: 104 },
);

const parts = new Part({ metal: 0.65, rough: 0.3, relief: 0.8 });
parts.add(headShape, (p) => {
  const f = onFace(p);
  return {
    hue: lerp(0.02, -0.05, f) + 0.05 * ramp(-0.12, -0.2, p.y),
    light: lerp(0.48, 0.45, f),
    open: 1 - 0.55 * grooves(p) - 0.5 * ramp(-0.02, -0.12, p.z),
    relief: lerp(0.9, 0.45, f),
  };
});
SIDES.forEach((s) => {
  // Simple eyes: smooth amber beads.
  parts.add(ball(0.021, 0.021, 0.014), { hue: 0.0, sat: 0.55, light: 0.72, iri: 0.15, rough: 0.06, metal: 0.2, relief: 0 }, V3(s * 0.07, 0.125, 0.115));
  // First two antenna joints.
  parts.add(ball(0.031), { hue: 0.1, light: 0.32 }, V3(s * 0.15, -0.01, 0.135));
  parts.add(ball(0.02, 0.02, 0.032), { hue: 0.04 }, V3(s * 0.165, -0.01, 0.168));
});
parts.build(head, shell);
addHair(
  head,
  scatter(headShape, 260, rng, (p) => p.z > -0.02 && Math.abs(p.x) < 0.19).map(({ point, normal }) => ({
    root: point,
    dir: normal.add(V3(0, -0.5, 0.1)),
    length: rr(0.014, 0.036),
    radius: 0.0011,
  })),
  { hue: 0.2 },
);

const eyeMaterial = iriMat({ ball: eyeRelief(), pupil: true, hue: 0.1, light: 0.46, rough: 0.16, metal: 0.75, coat: 1.6 });
const eyeShape = new THREE.SphereGeometry(1, 48, 32);
SIDES.forEach((s) => {
  const eye = mesh(eyeShape, eyeMaterial, head);
  eye.position.set(s * EYE.x, EYE.y, EYE.z);
  eye.scale.copy(EYE.r);
});

export const antennae = SIDES.map((s) => {
  const bristle = group(head, V3(s * 0.165, -0.01, 0.185));
  const length = 0.24;
  const whip = rod(length, capped((t) => lerp(0.0075, 0.0008, t ** 0.7) * (1 + 0.16 * Math.sin(t * 70)), 0.03), { rings: 60, sides: 8 });
  new Part({ hue: 0.16, sat: 0.6, light: 0.5, relief: 0 }).add(whip).build(bristle, shell);
  addHair(
    bristle,
    Array.from({ length: 46 }, () => {
      const t = rr(0.05, 0.95);
      const out = rng.dir().setZ(0.5);
      return { root: V3(0, 0, t * length), dir: out, length: rr(0.012, 0.028), radius: 0.0009 };
    }),
    { hue: 0.2 },
  );
  return { bristle, side: s };
});

export const rostrum = group(head, V3(0, -0.2, 0.04));
{
  const beak = new Part({ hue: -0.04, light: 0.42 });
  const place = new THREE.Matrix4();
  [
    { length: 0.13, bend: -2.0 },
    { length: 0.14, bend: -0.12 },
    { length: 0.12, bend: -0.12 },
  ].forEach(({ length, bend }, k) => {
    place.multiply(new THREE.Matrix4().makeRotationX(bend));
    const width = 0.026 * (1 - k * 0.22);
    const radius = capped((t) => width * (1 - 0.25 * t) * (1 + 0.12 * bell(t - 0.92, 0.08)), 0.12, 0.08);
    // Groove down the front, where the piercing stylets lie.
    const joint = rod(length, radius, { rings: 18, sides: 20, section: (a) => 1 - 0.2 * bell(Math.sin(a) - 1, 0.12) });
    beak.add(joint, k === 2 ? { hue: 0.1, light: 0.26 } : {}, place);
    place.multiply(new THREE.Matrix4().makeTranslation(0, 0, length * 0.96));
  });
  beak.add(rod(0.05, (t) => 0.005 * (1 - t), { rings: 4, sides: 8 }), { light: 0.08, iri: 0.1 }, place);
  beak.build(rostrum, shell);
}
