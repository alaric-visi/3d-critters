/** Head: skull, faceted eyes, and the jaws that work beneath it. */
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

export const SOCKET = V3(0.12, 0.09, 0.18);
const EYE = { at: V3(0.196, 0.055, 0.045), size: V3(0.07, 0.165, 0.105) };

/** Pear-shaped: broad crown, narrowing to the mouth, with swellings for the sockets and cheeks. */
const skull = mold(
  (p) =>
    blend(
      0.055,
      ellipsoid(0, 0.045, -0.01, 0.225, 0.2, 0.15)(p),
      ellipsoid(0, -0.09, 0.02, 0.17, 0.19, 0.125)(p),
      ellipsoid(0, 0.02, 0.09, 0.13, 0.15, 0.085)(p),
      ellipsoid(0, -0.19, 0.09, 0.095, 0.06, 0.05)(p),
      ...SIDES.map((s) => ellipsoid(s * 0.12, 0.085, 0.145, 0.05, 0.05, 0.028)(p)),
      ...SIDES.map((s) => ellipsoid(s * 0.12, -0.16, 0.04, 0.06, 0.085, 0.07)(p)),
    ),
  { centre: V3(0, -0.02, 0.01), reach: 0.45, rings: 90, sides: 120 },
);
/** The Y-shaped seam where the skull splits at a moult, and the crease above the mouth. */
const seams = ({ x, y, z }: THREE.Vector3) => {
  if (z < 0.02) return 0;
  const stem = bell(x, 0.0045) * ramp(0.1, 0.13, y);
  const arms = bell(Math.abs(x) - (0.115 - y) * 0.85, 0.0055) * ramp(0.118, 0.1, y) * ramp(0.015, 0.04, y);
  const mouth = bell(y + 0.135 + 0.6 * x * x, 0.006) * ramp(0.12, 0.09, Math.abs(x));
  return Math.max(stem, arms, mouth);
};
const face = new Part({ rough: 0.28, coat: 0.95, relief: 0.6 });
face.add(
  reshape(skull, (p) => p.multiplyScalar(1 - 0.012 * seams(p))),
  (p) => {
    const lower = ramp(-0.02, -0.17, p.y);
    const tone = mixTint(COLOURS.head, COLOURS.face, lower);
    // A darker band between the eyes.
    const band = 1 - 0.35 * bell(p.y - 0.12, 0.06) * ramp(0.0, 0.1, p.z);
    return { ...tone, glow: COLOURS.head.glow, light: tone.light * band * (1 - 0.6 * seams(p)), open: 1 - 0.6 * seams(p) };
  },
);
// Upper lip, hinged below the face, with a notch in the middle.
face.add(
  mold((p) => Math.max(ellipsoid(0, 0, 0, 0.085, 0.062, 0.022)(p), 0.018 - Math.hypot(p.x, p.y + 0.066)), { centre: V3(), reach: 0.1, rings: 26, sides: 40 }),
  ({ y }) => ({ ...dim(COLOURS.lip, lerp(0.7, 1.1, ramp(0.05, 0, y))), relief: 0.4 }),
  V3(0, -0.262, 0.112),
);
SIDES.forEach((s) => {
  const socket = mirrored(s, SOCKET);
  const outward = V3(s * 0.45, 0.12, 1);
  face.add(new THREE.TorusGeometry(0.047, 0.012, 14, 36), { ...dim(COLOURS.head, 0.7), relief: 0.3 }, aim(socket.clone().add(V3(0, 0, -0.012)), outward));
  face.add(ball(0.038, 0.038, 0.014, 10, 20), { ...COLOURS.membrane, rough: 0.7, coat: 0.1 }, aim(socket.clone().add(V3(0, 0, -0.014)), outward));
  // Pale window beside each socket, a remnant of a simple eye.
  face.add(ball(0.019, 0.014, 0.006, 8, 16), { ...COLOURS.ocellus, rough: 0.25, coat: 1, relief: 0 }, aim(V3(s * 0.078, 0.135, 0.144), V3(s * 0.2, 0.45, 1)));
});
face.build(head, chitin);

/* ---------- eyes ---------- */

const eyeMaterial = surface({ eye: eyeRelief(26), env: 1.7 });
/** Kidney-shaped, curving round the base of the antenna. */
SIDES.forEach((s) => {
  const shape = reshape(new THREE.SphereGeometry(1, 56, 40), (p) => (p.x -= s * 0.55 * p.y * p.y));
  paint(shape, ({ y, z }) => ({ ...dim(COLOURS.spine, 0.5 + 0.35 * bell(Math.sin(y * 4 + z * 1.4), 0.6)), hue: 0.02, sat: 0.55, rough: 0.14, coat: 1 }));
  const eye = mesh(shape, eyeMaterial, head);
  eye.position.copy(mirrored(s, EYE.at));
  eye.scale.copy(EYE.size);
  eye.rotation.set(0, s * 0.55, -s * 0.12);
});

/* ---------- jaws ---------- */

/** Curved, toothed and black-tipped. They part sideways. */
export const mandibles = SIDES.map((s) => {
  const mg = group(head, V3(s * 0.065, -0.27, 0.06));
  const jaw = new Part({ ...COLOURS.jaw, rough: 0.24, coat: 1, relief: 0.4 });
  const curve = new THREE.QuadraticBezierCurve3(V3(s * 0.012, 0.03, -0.01), V3(s * 0.022, -0.06, 0.02), V3(-s * 0.05, -0.115, 0.03));
  jaw.add(sweep(curve, capped((t) => 0.044 * (1 - t) ** 0.7 + 0.006, 0.12, 0.05), { rings: 22, sides: 16 }), ({ y }) => mixTint(COLOURS.face, COLOURS.jaw, ramp(-0.02, -0.06, y)));
  for (let k = 0; k < 4; k++) {
    const at = curve.getPoint(0.55 + 0.12 * k);
    jaw.add(rod(0.026 - 0.003 * k, capped((t) => 0.0095 * (1 - t), 0.02, 0.05), { rings: 5, sides: 7 }), {}, aim(at, V3(-s, -0.45, 0.1)));
  }
  jaw.build(mg, chitin);
  return { mg, s };
});

/* ---------- bristles ---------- */

const clearOfEyes = (p: THREE.Vector3) => SIDES.every((s) => Math.hypot((p.x - s * EYE.at.x) / 0.085, (p.y - EYE.at.y) / 0.17, (p.z - EYE.at.z) / 0.115) > 1);
addHair(
  head,
  scatter(skull, 420, rng, (p, n) => n.z > 0.1 && clearOfEyes(p)).map(({ point, normal }): Hair => {
    const low = ramp(-0.08, -0.2, point.y);
    return {
      root: point,
      out: normal,
      dir: normal.clone().add(V3(rr(-0.3, 0.3), rr(-1.1, -0.4), rr(0, 0.3))),
      length: lerp(0.018, 0.045, low) * rr(0.6, 1.3),
      radius: 0.0012,
      colour: dim(COLOURS.face, 0.9),
    };
  }),
  { ...BRISTLE, thinFrom: 2.5 },
);
