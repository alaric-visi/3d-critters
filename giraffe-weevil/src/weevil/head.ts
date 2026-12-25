/** Head: sculpted skull and flared snout, faceted eyes, jaws and elbowed antennae. */
import * as THREE from 'three';
import { Part, ball, blend, capped, ellipsoid, grid, group, mesh, mold, paint, rod, scatter, sweep } from '../geometry';
import { addHair, type Hair } from '../hair';
import { shellMaterial } from '../iridescence';
import { eyeRelief } from '../textures';
import { SIDES, TAU, V3, bell, lerp, makeRng, ramp } from '../utils';
import { CLAW, INK, INK_2, JOINT, SETA, body, pittedShell, shell } from './rig';

const rng = makeRng(6060);
const { rnd, rr } = rng;

export const head = group(body);
/** Tilted down from the skull; carries the jaws and antennae. */
const snout = group(head, V3(0, -0.01, 0.12));
snout.rotation.x = 0.25;
snout.updateMatrix();

/* ---------- skull and snout ---------- */

const EYE = { x: 0.05, y: 0.013, z: 0.068, r: V3(0.027, 0.032, 0.033) };
const cranium = ellipsoid(0, 0, 0.05, 0.057, 0.055, 0.088);
const nape = ellipsoid(0, 0, -0.005, 0.042, 0.042, 0.05);
const brow = ellipsoid(0, 0.024, 0.098, 0.034, 0.03, 0.05);
const socket = ellipsoid(EYE.x - 0.008, EYE.y, EYE.z, 0.03, 0.037, 0.039);
const crease = (p: THREE.Vector3) => bell(p.x, 0.005) * ramp(0.02, 0.05, p.y) * ramp(0.0, 0.05, p.z);

const skull = mold(
  (p) => {
    const mirrored = V3(Math.abs(p.x), p.y, p.z);
    return blend(0.012, blend(0.02, cranium(p), nape(p), brow(p)), socket(mirrored)) + 0.0035 * crease(p);
  },
  { centre: V3(0, 0, 0.045), reach: 0.15, rings: 72, sides: 72 },
);

const SNOUT = 0.13;
/** Waisted in the middle and spread at the tip like a spade. */
const snoutWidth = (t: number) => 0.03 - 0.006 * bell(t - 0.42, 0.25) + 0.011 * ramp(0.55, 0.92, t);
/** Grooves the antennae fold back into. */
const groove = (a: number, t: number) => bell(Math.abs(Math.cos(a)) - 1, 0.12) * ramp(0.05, 0.2, t) * ramp(0.62, 0.45, t);
const snoutShape = grid(
  56,
  44,
  (t, v) => {
    const a = v * TAU;
    const close = capped(() => 1, 0.02, 0.07)(t);
    const square = 1 + 0.07 * Math.cos(a * 4 + Math.PI);
    const dent = 1 - 0.16 * groove(a, t);
    const notch = 0.006 * bell(Math.cos(a), 0.3) * ramp(0.8, 1, t);
    return V3(snoutWidth(t) * Math.cos(a) * square * dent * close, -0.0235 * (1 - 0.18 * t) * Math.sin(a) * square * close, (t * 1.02 - 0.05) * SNOUT - notch);
  },
  { closed: true },
);

new Part({ ...INK, relief: 0.7 })
  .add(skull, (p) => ({ open: 1 - 0.5 * crease(p) - 0.35 * bell(Math.hypot(Math.abs(p.x) - EYE.x, p.y - EYE.y, p.z - EYE.z) - 0.036, 0.004) }))
  .add(snoutShape, ({ x, z }) => ({ ...INK_2, hue: INK_2.hue + 0.5 * z, open: 1 - 0.3 * bell(Math.abs(x) - 0.024, 0.003) * ramp(0.09, 0.05, z) }), snout.matrix)
  .add(ball(0.024, 0.012, 0.008, 10, 18), { ...CLAW, open: 0.2 }, snout.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.003, 0.125)))
  .build(head, pittedShell);

addHair(
  head,
  scatter(skull, 60, rng, (p) => Math.abs(p.x) < 0.045).map(({ point, normal }) => ({
    root: point,
    dir: normal.add(V3(0, 0, 0.8)),
    length: rr(0.006, 0.013),
    radius: 0.0006,
  })),
  SETA,
);
addHair(
  snout,
  Array.from({ length: 60 }, (): Hair => {
    const a = rnd() * TAU;
    const t = 1 - 0.35 * rnd() ** 2;
    return { root: V3(snoutWidth(t) * Math.cos(a) * 0.95, 0.018 * Math.sin(a), t * SNOUT - 0.006), dir: V3(Math.cos(a), Math.sin(a), 1.2), length: rr(0.01, 0.022), radius: 0.0008 };
  }),
  SETA,
);

const eyeMaterial = shellMaterial({ eye: eyeRelief(), env: 1.4, coat: 1.6 });
const eyeShape = paint(new THREE.SphereGeometry(1, 40, 28), { hue: 0.5, sat: 0.9, light: 0.4, iri: 1, rough: 0.14, metal: 0.7 });
SIDES.forEach((s) => {
  const eye = mesh(eyeShape, eyeMaterial, head);
  eye.position.set(s * EYE.x, EYE.y, EYE.z);
  eye.scale.copy(EYE.r);
});

/* ---------- jaws ---------- */

export const jaws = SIDES.map((side) => {
  const hinge = group(snout, V3(side * 0.013, -0.002, 0.127));
  const hook = new THREE.CatmullRomCurve3([V3(0, 0, -0.008), V3(side * 0.01, 0, 0.007), V3(side * 0.005, 0, 0.019), V3(side * -0.01, 0, 0.026)]);
  const tooth = (t: number, length: number) => {
    const at = hook.getPoint(t);
    return sweep(new THREE.LineCurve3(at, at.clone().add(V3(-side * length, 0, length * 0.4))), (k) => 0.0032 * (1 - k), { rings: 4, sides: 8 });
  };
  const jaw = new Part({ ...CLAW, light: 0.12 });
  jaw.add(sweep(hook, (t) => 0.0062 * (1 - t) ** 0.7, { rings: 18, sides: 12 }));
  [0.45, 0.68].forEach((t, k) => jaw.add(tooth(t, 0.007 - k * 0.002)));
  jaw.build(hinge, shell);
  return { hinge, side };
});

/* ---------- antennae ---------- */

const SCAPE = 0.11;
const BEADS = 7;
const CLUB = 3;

/** Beads strung on a gentle curve, ending in a furry club. */
function lash() {
  const part = new Part({ ...INK_2, relief: 0.4 });
  const fur: Hair[] = [];
  const place = new THREE.Matrix4();
  const turn = new THREE.Matrix4().makeRotationX(0.05);
  for (let k = 0; k < BEADS + CLUB; k++) {
    const club = k >= BEADS;
    const length = club ? 0.022 : 0.016;
    const radius = club ? [0.0105, 0.0125, 0.01][k - BEADS] : 0.0058;
    const bead = capped((t) => radius * (club ? 0.72 + 0.34 * Math.sin(t * 2.6) : 0.5 + 0.55 * t), club ? 0.2 : 0.3, k === BEADS + CLUB - 1 ? 0.75 : 0.25);
    place.multiply(turn);
    part.add(rod(length * 1.08, bead, { rings: 14, sides: 16 }), club ? { ...JOINT, light: 0.36, rough: 0.55 } : { open: 1 }, place);
    for (let i = 0; i < (club ? 60 : 7); i++) {
      const a = rnd() * TAU;
      const t = rr(0.1, 0.95);
      const root = V3(Math.cos(a) * bead(t), Math.sin(a) * bead(t), t * length).applyMatrix4(place);
      const dir = V3(Math.cos(a), Math.sin(a), club ? 1.6 : 0.8).transformDirection(place);
      fur.push({ root, dir, length: club ? rr(0.005, 0.01) : rr(0.008, 0.014), radius: 0.0007 });
    }
    place.multiply(new THREE.Matrix4().makeTranslation(0, 0, length));
  }
  return { part, fur };
}

export const antennae = SIDES.map((side) => {
  const scape = group(snout, V3(side * 0.027, 0.006, 0.066));
  new Part(INK_2)
    .add(ball(0.0085, 0.0085, 0.0085, 10, 14), JOINT)
    .add(rod(SCAPE, capped((t) => lerp(0.0048, 0.0088, t ** 2), 0.05), { rings: 26, sides: 14 }))
    .build(scape, shell);
  const whip = group(scape, V3(0, 0, SCAPE));
  whip.rotation.y = side * 0.2;
  const { part, fur } = lash();
  part.build(whip, shell);
  addHair(whip, fur, SETA);
  return { scape, whip, side };
});
