/** Head: skull, faceted eyes, elbowed antennae, mandibles and the folding tongue. */
import * as THREE from 'three';
import { Part, aim, ball, blend, capped, ellipsoid, group, mesh, mold, paint, reshape, rod, scatter } from '../geometry';
import { addHair, type Hair, type HairStyle } from '../hair';
import { surface } from '../surface';
import { eyeRelief } from '../textures';
import { SIDES, TAU, V3, bell, lerp, makeRng, ramp, rgb, shade } from '../utils';
import { AMBER, BLACK, CLAW, SHELL, body, shell } from './rig';

const rng = makeRng(8642);
const { rnd, rr } = rng;

export const head = group(body, V3(0, -0.02, 1.26));
head.rotation.x = 0.25;

/* ---------- skull ---------- */

const EYE = { at: V3(0.185, 0.04, 0.02), r: V3(0.08, 0.165, 0.125) };
const skullForm = (() => {
  const cranium = ellipsoid(0, 0.02, 0, 0.235, 0.25, 0.175);
  const face = ellipsoid(0, -0.1, 0.09, 0.125, 0.165, 0.095);
  const cheeks = SIDES.map((s) => ellipsoid(s * 0.1, -0.15, 0.03, 0.085, 0.13, 0.09));
  return mold((p) => blend(0.05, cranium(p), face(p), ...cheeks.map((c) => c(p))), { centre: V3(0, -0.02, 0), reach: 0.45, rings: 64, sides: 72 });
})();
/** The bare, shiny plate above the mouth. */
const clypeus = (p: THREE.Vector3) => ramp(0.12, 0.09, Math.hypot(p.x, (p.y + 0.12) * 0.85)) * ramp(0.05, 0.12, p.z);
const skull = new Part({ colour: SHELL, coat: 1.1, rough: 0.4 });
skull.add(skullForm.clone(), (p) => {
  const plate = clypeus(p);
  const groove = bell(Math.hypot(p.x, (p.y + 0.12) * 0.85) - 0.12, 0.012) * ramp(0.03, 0.1, p.z);
  const socket = bell(Math.hypot(Math.abs(p.x) - 0.06, p.y - 0.08), 0.035) * ramp(0.05, 0.1, p.z);
  return { open: 1 - 0.6 * groove - 0.5 * socket, relief: lerp(0.55, 1, plate), rough: lerp(0.5, 0.3, plate) };
});
// Ocelli: three simple eyes on the crown
[V3(-0.055, 0.225, 0.075), V3(0.055, 0.225, 0.075), V3(0, 0.245, 0.055)].forEach((p) =>
  skull.add(ball(0.021, 0.021, 0.021, 10, 14), { colour: 0x4a2a12, glow: 0.6, rough: 0.08, coat: 2, relief: 0 }, p),
);
skull.build(head, shell);

const eyeMaterial = surface({ ball: eyeRelief(), env: 1.3 });
const eyeShape = paint(new THREE.SphereGeometry(1, 48, 32), ({ y, z }) => ({
  // Faint lengthwise bands, as light catches different rows of facets.
  colour: shade(rgb(0x3a2418), 0.55 + 0.35 * bell(Math.sin(y * 5 + z * 1.4), 0.6)),
  rough: 0.24,
  coat: 1.6,
}));
SIDES.forEach((s) => {
  const eye = mesh(eyeShape, eyeMaterial, head);
  eye.position.set(s * EYE.at.x, EYE.at.y, EYE.at.z);
  eye.scale.copy(EYE.r);
  eye.rotation.y = s * 0.3;
});

/* ---------- facial hair ---------- */

const FACE_HAIR: HairStyle = { curl: 0.22, rootShade: 0.3, coat: 0.7, shine: 0.2, thinFrom: 1.6 };
const clearOfEyes = (p: THREE.Vector3) =>
  SIDES.every((s) => Math.hypot((p.x - s * EYE.at.x) / (EYE.r.x * 1.25), (p.y - EYE.at.y) / (EYE.r.y * 1.08), (p.z - EYE.at.z) / (EYE.r.z * 1.12)) > 1);
const face = scatter(skullForm, 6000, rng, (p) => clearOfEyes(p) && rnd() > clypeus(p) * 0.97);
addHair(
  head,
  face.map(({ point, normal }): Hair => {
    const crown = ramp(0.1, 0.24, point.y);
    // Parted by the antennae: up over the crown, down past the mouth.
    const comb = V3(point.x * 0.8, point.y > 0.02 ? 0.35 : -0.3, 0.12);
    return {
      root: point,
      out: normal,
      dir: normal.clone().multiplyScalar(0.8).add(comb).add(V3(rr(-0.2, 0.2), rr(-0.2, 0.2), rr(-0.2, 0.2))),
      length: lerp(0.075, 0.125, crown) * rr(0.6, 1.2),
      radius: 0.0026,
      colour: rgb(crown > 0.5 && rnd() < 0.55 ? 0xc98a1c : rnd() < 0.2 ? 0x54331a : BLACK),
    };
  }),
  FACE_HAIR,
);

/* ---------- mandibles ---------- */

export const mandibles = SIDES.map((s) => {
  const mg = group(head, V3(s * 0.07, -0.22, 0.08));
  const jaw = rod(0.13, capped((t) => 0.034 * (1 - 0.35 * t), 0.2, 0.25), { rings: 18, sides: 14, section: (a) => 1 - 0.35 * Math.abs(Math.sin(a)) });
  // Sweeps in towards the middle, where the two meet.
  reshape(jaw, (p) => (p.x -= s * 3.6 * p.z ** 2));
  new Part({ colour: SHELL, coat: 1.2, rough: 0.32 })
    .add(jaw, (p) => ({ colour: p.z > 0.085 ? CLAW : SHELL }), aim(V3(s * 0.035, 0.02, -0.01), V3(-s * 0.1, -0.9, 0.35)))
    .build(mg, shell);
  return { mg, s };
});

/* ---------- tongue ---------- */

const TONGUE_LINKS = 6;
const LINK = 0.07;
const tongueRoot = group(head, V3(0, -0.24, 0.06));
/** Folded under the head; straightens to feed. */
export const tongueSegs: THREE.Group[] = [];
Array.from({ length: TONGUE_LINKS }).reduce<THREE.Group>((parent, _, k) => {
  const link = group(parent, V3(0, 0, k ? LINK : 0));
  tongueSegs.push(link);
  const radius = 0.017 * (1 - k * 0.11);
  const part = new Part({ colour: 0x5a3214, coat: 1, rough: 0.35 });
  part.add(rod(LINK * 1.08, capped((u) => radius * (0.86 + 0.14 * Math.sin(u * Math.PI)), 0.12), { rings: 10, sides: 12, section: (_a, t) => 1 + 0.06 * Math.sin(t * 40) }));
  // Two sheaths flank the first half
  if (k < 3) SIDES.forEach((s) => part.add(rod(LINK * 1.05, capped(() => 0.0075, 0.1), { rings: 6, sides: 8 }), { colour: SHELL }, V3(s * radius * 1.05, 0.004, 0)));
  part.build(link, shell);
  if (k > 2) {
    const hairs = Array.from({ length: 90 }, (): Hair => {
      const a = rnd() * TAU;
      const out = V3(Math.cos(a), Math.sin(a), 0);
      return { root: out.clone().multiplyScalar(radius * 0.8).setZ(rnd() * LINK), out, dir: V3(out.x, out.y, 1), length: rr(0.012, 0.02), radius: 0.0012, colour: rgb(AMBER) };
    });
    addHair(link, hairs, { segments: 3, thinFrom: 1.5 });
  }
  return link;
}, tongueRoot);

/* ---------- antennae ---------- */

const FLAGELLUM = { count: 10, length: 0.05 };
const SCAPE = 0.26;
export const antennae = SIDES.map((s) => {
  const r = group(head, V3(s * 0.06, 0.08, 0.15));
  r.rotation.set(-0.9, s * 0.25, 0);
  new Part({ colour: SHELL, coat: 1, rough: 0.35 })
    .add(ball(0.03))
    .add(rod(SCAPE, capped((u) => 0.02 + 0.006 * u - 0.006 * bell(u - 0.08, 0.07), 0.05), { rings: 20, sides: 14 }))
    .build(r, shell);

  const fl = group(r, V3(0, 0, SCAPE));
  fl.rotation.set(1.35, s * 0.35, 0);
  const whip = new Part({ colour: 0x2a1c12, coat: 0.7, rough: 0.5 });
  whip.add(ball(0.022));
  const hairs: Hair[] = [];
  const place = new THREE.Matrix4();
  const bend = new THREE.Matrix4().makeRotationX(-0.04);
  const step = new THREE.Matrix4().makeTranslation(0, 0, FLAGELLUM.length);
  for (let k = 0; k < FLAGELLUM.count; k++) {
    place.multiply(bend);
    const bead = capped((u) => 0.0195 * (0.92 + 0.1 * Math.sin(u * Math.PI)), 0.14, k === FLAGELLUM.count - 1 ? 0.6 : 0.14);
    whip.add(rod(FLAGELLUM.length * 1.04, bead, { rings: 10, sides: 12 }), {}, place);
    for (let i = 0; i < 80; i++) {
      const a = rnd() * TAU;
      const out = V3(Math.cos(a), Math.sin(a), 0);
      const root = out.clone().multiplyScalar(0.018).setZ(rnd() * FLAGELLUM.length).applyMatrix4(place);
      const turned = out.clone().transformDirection(place);
      hairs.push({ root, out: turned, dir: V3(out.x, out.y, 0.9).transformDirection(place), length: rr(0.008, 0.016), radius: 0.0011, colour: rgb(0x8a6236) });
    }
    place.multiply(step);
  }
  whip.build(fl, shell);
  addHair(fl, hairs, { segments: 2, thinFrom: 1.5 });
  return { r, fl, s };
});
