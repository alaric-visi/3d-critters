/** Head: the long upright face, striped eyes, and the jaws that work beneath it. */
import * as THREE from 'three';
import { dim } from '../finish';
import { Part, aim, ball, blend, capped, ellipsoid, group, mesh, mold, paint, reshape, rod, scatter, sweep } from '../geometry';
import { addHair, type Hair } from '../hair';
import { surface } from '../surface';
import { eyeRelief } from '../textures';
import { SIDES, V3, bell, lerp, makeRng, mirrored, mixTint, ramp } from '../utils';
import { BRISTLE, COLOURS, chitin, head } from './rig';

const rng = makeRng(8642);
const { rr } = rng;

/* ---------- skull ---------- */

/** Where an antenna joins the face. */
export const SOCKET = V3(0.082, 0.135, 0.208);
const EYE = { at: V3(0.196, 0.13, 0.058), size: V3(0.082, 0.172, 0.118) };

const skull = mold(
  (p) =>
    blend(
      0.045,
      ellipsoid(0, 0.13, -0.03, 0.232, 0.2, 0.2)(p),
      ellipsoid(0, -0.1, -0.02, 0.21, 0.24, 0.17)(p),
      ellipsoid(0, -0.04, 0.09, 0.145, 0.27, 0.115)(p),
      // The ridge down the middle of the face, and the peak above it.
      ellipsoid(0, 0.06, 0.19, 0.036, 0.23, 0.034)(p),
      ellipsoid(0, 0.285, 0.085, 0.07, 0.036, 0.135)(p),
      ellipsoid(0, -0.285, 0.115, 0.13, 0.05, 0.05)(p),
      ...SIDES.map((s) => ellipsoid(s * SOCKET.x, SOCKET.y, 0.18, 0.05, 0.05, 0.03)(p)),
      ...SIDES.map((s) => ellipsoid(s * 0.14, -0.2, 0.03, 0.075, 0.12, 0.1)(p)),
    ),
  { centre: V3(0, 0, 0), reach: 0.55, rings: 130, sides: 150 },
);

/** Grooves: beside the ridge, above the lip, down the cheeks and over the crown. */
const seams = ({ x, y, z }: THREE.Vector3) => {
  const across = Math.abs(x);
  const front = ramp(0.05, 0.12, z);
  const lip = bell(y + 0.225 - 0.5 * x * x, 0.007) * ramp(0.145, 0.125, across) * front;
  const ridge = bell(across - 0.044 - 0.05 * ramp(0, -0.2, y), 0.008) * ramp(-0.215, -0.17, y) * ramp(0.27, 0.2, y) * front;
  const cheek = bell(across - 0.158 + 0.12 * (y + 0.05) ** 2, 0.007) * ramp(-0.27, -0.24, y) * ramp(-0.02, -0.06, y) * ramp(0, 0.05, z);
  const crown = bell(x, 0.005) * ramp(0.27, 0.3, y) * ramp(0.12, 0.05, z);
  return Math.max(lip, 0.7 * ridge, cheek, 0.8 * crown);
};
const face = new Part({ rough: 0.3, coat: 0.9, relief: 0.75 });
face.add(
  reshape(skull, (p) => p.multiplyScalar(1 - 0.016 * seams(p))),
  (p) => {
    const across = Math.abs(p.x);
    const seam = seams(p);
    // The dark tear-stripe that runs from each eye to the jaw, with a pale one in front of it.
    const down = ramp(0.0, -0.06, p.y) * ramp(-0.29, -0.2, p.y);
    const lean = across - 0.19 - 0.12 * (p.y + 0.05);
    const tear = down * bell(lean, 0.018) * ramp(-0.03, 0.02, p.z);
    const pale = Math.max(down * bell(lean + 0.038, 0.014) * ramp(-0.03, 0.02, p.z), 0.7 * bell(across - 0.034, 0.009) * ramp(0.12, 0.17, p.z));
    // Two dark lines over the crown, behind the eyes.
    const crown = ramp(0.2, 0.25, p.y) * bell(across - 0.085, 0.022) * ramp(0.12, 0.0, p.z);
    const tone = mixTint(mixTint(COLOURS.head, COLOURS.face, ramp(0.08, -0.18, p.y)), COLOURS.trim, pale);
    const dark = Math.max(tear, 0.8 * crown);
    return {
      ...mixTint(tone, COLOURS.stripe, dark),
      glow: COLOURS.head.glow,
      light: lerp(tone.light, COLOURS.stripe.light, dark) * (1 - 0.65 * seam),
      open: 1 - 0.65 * seam,
    };
  },
);
// Upper lip: broad, with a notch in the middle.
face.add(
  mold((p) => Math.max(ellipsoid(0, 0, 0, 0.118, 0.088, 0.03)(p), 0.022 - Math.hypot(p.x, p.y + 0.092)), { centre: V3(), reach: 0.14, rings: 30, sides: 48 }),
  ({ x, y }) => ({ ...dim(COLOURS.lip, lerp(0.7, 1.1, ramp(0.07, 0, y)) * (1 - 0.35 * bell(x, 0.008))), relief: 0.5 }),
  V3(0, -0.36, 0.118),
);
SIDES.forEach((s) => {
  const socket = mirrored(s, SOCKET);
  const outward = V3(s * 0.4, 0.2, 1);
  face.add(new THREE.TorusGeometry(0.042, 0.0105, 14, 36), { ...dim(COLOURS.head, 0.7), relief: 0.3 }, aim(socket.clone().add(V3(0, 0, -0.012)), outward));
  face.add(ball(0.036, 0.036, 0.012, 10, 20), { ...COLOURS.membrane, rough: 0.7, coat: 0.1 }, aim(socket.clone().add(V3(0, 0, -0.014)), outward));
  // A rolled rim where each eye meets the skull.
  face.add(
    reshape(new THREE.TorusGeometry(1, 0.1, 12, 60), (p) => p.set(p.x * EYE.size.z * 0.99, p.y * EYE.size.y * 0.99, p.z * 0.09)),
    { ...dim(COLOURS.trim, 0.85), relief: 0.2 },
    aim(V3(s * 0.19, EYE.at.y, EYE.at.z), V3(s, 0, 0.12)),
  );
});
// Three simple eyes: one low on the ridge and one above each socket.
[V3(0, 0.055, 0.224), V3(-0.062, 0.215, 0.158), V3(0.062, 0.215, 0.158)].forEach((at) => {
  const place = aim(at, V3(at.x * 4, 0.12, 1));
  face.add(ball(0.0165, 0.0165, 0.009, 10, 18), { ...COLOURS.ocellus, rough: 0.12, coat: 1, relief: 0 }, place);
  face.add(new THREE.TorusGeometry(0.0165, 0.004, 8, 22), { ...dim(COLOURS.head, 0.45), relief: 0 }, place);
});
face.build(head, chitin);

/* ---------- eyes ---------- */

const eyeMaterial = surface({ eye: eyeRelief(26), env: 1.7 });
/** Tall ovals with the fine upright stripes of a locust's eye. */
SIDES.forEach((s) => {
  const shape = new THREE.SphereGeometry(1, 96, 48);
  paint(shape, ({ y, z }) => {
    const stripe = 0.5 + 0.5 * Math.sin((z - 0.18 * y * y) * 21);
    return { ...dim(COLOURS.eye, lerp(0.35, 1.5, stripe * stripe) * (1 - 0.35 * ramp(0.4, 0.95, y))), rough: 0.14, coat: 1 };
  });
  const eye = mesh(shape, eyeMaterial, head);
  eye.position.copy(mirrored(s, EYE.at));
  eye.scale.copy(EYE.size);
  eye.rotation.set(0.05, -s * 0.12, -s * 0.08);
});

/* ---------- jaws ---------- */

/** Heavy, toothed and black-tipped. They part sideways. */
export const mandibles = SIDES.map((s) => {
  const hinge = group(head, V3(s * 0.125, -0.3, 0.045));
  const jaw = new Part({ ...COLOURS.jaw, rough: 0.24, coat: 1, relief: 0.4 });
  const curve = new THREE.QuadraticBezierCurve3(V3(s * 0.01, 0.04, -0.01), V3(s * 0.02, -0.08, 0.02), V3(-s * 0.09, -0.125, 0.045));
  jaw.add(sweep(curve, capped((t) => 0.062 * (1 - t) ** 0.6 + 0.008, 0.12, 0.05), { rings: 24, sides: 18 }), ({ y }) => mixTint(COLOURS.face, COLOURS.jaw, ramp(0, -0.06, y)));
  for (let k = 0; k < 4; k++)
    jaw.add(rod(0.03 - 0.003 * k, capped((t) => 0.012 * (1 - t), 0.02, 0.05), { rings: 5, sides: 8 }), {}, aim(curve.getPoint(0.6 + 0.12 * k), V3(-s, -0.5, 0.15)));
  jaw.build(hinge, chitin);
  return { hinge, s };
});

/* ---------- bristles ---------- */

const clearOfEyes = (p: THREE.Vector3) =>
  SIDES.every((s) => Math.hypot((p.x - s * EYE.at.x) / 0.1, (p.y - EYE.at.y) / 0.19, (p.z - EYE.at.z) / 0.135) > 1);
addHair(
  head,
  scatter(skull, 620, rng, (p, n) => n.z > -0.2 && clearOfEyes(p)).map(({ point, normal }): Hair => {
    const low = ramp(-0.12, -0.28, point.y);
    return {
      root: point,
      out: normal,
      dir: normal.clone().add(V3(rr(-0.3, 0.3), rr(-1.1, -0.4), rr(0, 0.3))),
      length: lerp(0.014, 0.05, low) * rr(0.6, 1.3),
      radius: 0.0012,
      colour: dim(COLOURS.face, 0.95),
    };
  }),
  { ...BRISTLE, thinFrom: 2.5 },
);
