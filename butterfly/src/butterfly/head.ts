/** Head: skull, faceted eyes, furry palps, clubbed antennae and the coiled proboscis. */
import * as THREE from 'three';
import { Part, ball, blend, capped, ellipsoid, group, mesh, mold, paint, rod, scatter, sweep } from '../geometry';
import { addHair, type Hair } from '../hair';
import { surface } from '../surface';
import { eyeRelief } from '../textures';
import { SIDES, TAU, V3, bell, lerp, makeRng, ramp, smooth } from '../utils';
import { PILE, head, horn, scaly } from './rig';

const rng = makeRng(8642);
const { rnd, rr } = rng;

/* ---------- skull ---------- */

const EYE = { at: V3(0.094, 0.018, 0.038), r: V3(0.082, 0.114, 0.11) };
const skullForm = (() => {
  const cranium = ellipsoid(0, 0, -0.005, 0.128, 0.13, 0.115);
  const face = ellipsoid(0, -0.03, 0.075, 0.062, 0.085, 0.062);
  return mold((p) => blend(0.03, cranium(p), face(p)), { centre: V3(), reach: 0.25, rings: 36, sides: 40 });
})();
new Part({ hue: 0.94, sat: 0.7, light: 0.18, glow: 0.4, rough: 0.6, open: 0.7 }).add(skullForm.clone()).build(head, scaly);

const eyeMaterial = surface({ ball: eyeRelief(26), drift: true, pupil: true, env: 1.6 });
const eyeShape = paint(new THREE.SphereGeometry(1, 40, 28), ({ y, z }) => ({
  // Faint bands, as light catches different rows of facets.
  hue: 0.62 + 0.07 * Math.sin(y * 7 + z * 1.5),
  sat: 0.8,
  light: 0.15 + 0.1 * bell(Math.sin(y * 5 + z * 1.4), 0.6),
  glow: 1,
  rough: 0.16,
  coat: 0.9,
}));
SIDES.forEach((s) => {
  const eye = mesh(eyeShape, eyeMaterial, head);
  eye.position.set(s * EYE.at.x, EYE.at.y, EYE.at.z);
  eye.scale.copy(EYE.r);
  eye.rotation.y = s * 0.3;
});

const clearOfEyes = (p: THREE.Vector3) =>
  SIDES.every((s) => Math.hypot((p.x - s * EYE.at.x) / (EYE.r.x * 1.1), (p.y - EYE.at.y) / (EYE.r.y * 1.03), (p.z - EYE.at.z) / (EYE.r.z * 1.06)) > 1);
addHair(
  head,
  scatter(skullForm, 3600, rng, clearOfEyes).map(({ point, normal }): Hair => {
    const crown = ramp(0.03, 0.11, point.y);
    return {
      root: point,
      out: normal,
      dir: normal.clone().add(V3(rr(-0.2, 0.2), lerp(-0.1, 0.45, crown) + rr(-0.2, 0.2), lerp(0.3, -0.1, crown))),
      length: lerp(0.042, 0.075, crown) * rr(0.6, 1.2),
      radius: 0.0021,
      colour: { hue: 0.87 + rr(-0.04, 0.04) + 0.08 * (1 - crown), sat: 0.62, light: rnd() < 0.3 ? 0.6 : 0.36 },
    };
  }),
  { ...PILE, thinFrom: 1.4 },
);

/* ---------- palps ---------- */

/** Brush-like feelers that curve up in front of the face. */
SIDES.forEach((s) => {
  const curve = new THREE.CatmullRomCurve3([V3(s * 0.035, -0.09, 0.09), V3(s * 0.045, -0.08, 0.17), V3(s * 0.045, -0.01, 0.215), V3(s * 0.036, 0.085, 0.225)]);
  const radius = capped((t) => 0.021 * (1 - 0.35 * t), 0.08, 0.16);
  new Part({ hue: 0.88, sat: 0.8, light: 0.28, glow: 0.6, rough: 0.55 }).add(sweep(curve, radius, { rings: 22, sides: 12 })).build(head, scaly);
  const hairs = Array.from({ length: 900 }, (): Hair => {
    const t = rnd();
    const along = curve.getTangentAt(t);
    const out = rng.dir().projectOnPlane(along).normalize();
    return {
      root: curve.getPointAt(t).addScaledVector(out, radius(t) * 0.9),
      out,
      dir: out.clone().multiplyScalar(0.8).addScaledVector(along, 1),
      length: rr(0.022, 0.05) * (1.2 - 0.5 * t),
      radius: 0.0019,
      colour: { hue: 0.88 + rr(-0.03, 0.05), sat: 0.65, light: rnd() < 0.4 ? 0.62 : 0.36 },
    };
  });
  addHair(head, hairs, { ...PILE, segments: 3, thinFrom: 1.4 });
});

/* ---------- proboscis ---------- */

const TONGUE = { length: 0.9, rings: 120, sides: 10, radius: 0.0105 };
/** Two half-tubes zipped together: grooved along the join and ringed all the way down. */
const tongueRadius = (t: number, angle: number) =>
  TONGUE.radius * (1 - 0.4 * t) * (1 - 0.28 * bell(Math.sin(angle), 0.3)) * (1 + 0.05 * Math.sin(t * 380)) * Math.sqrt(1 - ramp(0.985, 1, t));
const tongueShape = paint(
  rod(1, () => 1, { rings: TONGUE.rings, sides: TONGUE.sides }).deleteAttribute('uv'),
  ({ z }) => ({ hue: 0.02 + 0.1 * z, light: 0.42 - 0.14 * z, sat: 0.85, glow: 0.8, rough: 0.3, coat: 0.7, relief: 0.4 }),
);
const tongue = mesh(tongueShape, horn, head);
tongue.position.set(0, -0.1, 0.12);
tongue.frustumCulled = false;

let uncoiled = -1;
/** 0 is a tight coil under the chin, 1 is reaching down into the flower. Curls in one plane, so it needs no frames. */
export function setProboscis(u: number) {
  if (Math.abs(u - uncoiled) < 0.0005) return;
  uncoiled = u;
  const { position, normal } = tongueShape.attributes;
  const { rings, sides, length } = TONGUE;
  const step = length / rings;
  const open = smooth(u);
  // Straightened, it bends once at the "knee", then drops into a floret.
  let heading = lerp(-0.25, 0.8, u);
  let y = 0;
  let z = 0;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    for (let j = 0; j < sides; j++) {
      const angle = (j / sides) * TAU;
      const r = tongueRadius(t, angle);
      const side = Math.cos(angle);
      const front = -Math.sin(angle);
      const k = i * sides + j;
      position.setXYZ(k, side * r, y + front * sin * r, z + front * cos * r);
      normal.setXYZ(k, side, front * sin, front * cos);
    }
    const coil = 1 / (0.085 * (1 - 0.88 * t) + 0.008);
    const knee = -7.4 * bell(t - 0.27, 0.13) + 0.2;
    heading += lerp(coil, knee, open) * step;
    y -= cos * step;
    z += sin * step;
  }
  position.needsUpdate = normal.needsUpdate = true;
}
setProboscis(0);

/* ---------- antennae ---------- */

const jointed = surface({ drift: true, skinning: true, env: 1.1 });
const LINKS = 40;
const LINK = 0.042;
/** Swells into a club near the end, then tapers to a hooked tip. */
const shaft = (t: number) => {
  const club = smooth((t - 0.72) / 0.2);
  return (0.0098 + club * 0.02) * (1 - 0.65 * ramp(0.95, 1, t));
};

interface Antenna {
  joints: THREE.Bone[];
  /** Resting bend of each joint. */
  rest: { x: number; y: number }[];
  side: number;
}

/** One skin over a chain of bones, so forty links cost a single draw call. */
function buildAntenna(side: number): Antenna {
  const root = group(head, V3(side * 0.04, 0.12, 0.08));
  root.quaternion.setFromUnitVectors(V3(0, 0, 1), V3(side * 0.32, 0.55, 1).normalize());
  new Part({ hue: 0.88, sat: 0.8, light: 0.3, glow: 0.6, rough: 0.4, coat: 0.5 }).add(ball(0.019, 0.019, 0.016, 10, 14)).build(root, scaly);

  const joints = Array.from({ length: LINKS }, () => new THREE.Bone());
  joints.slice(1).forEach((joint, i) => {
    joint.position.z = LINK;
    joints[i].add(joint);
  });
  const rest = joints.map((_, i) => ({ x: -0.008 + (i / (LINKS - 1) > 0.9 ? 0.06 : 0), y: side * 0.006 }));

  const RINGS_PER_LINK = 5;
  const length = LINKS * LINK;
  const skin = rod(
    length,
    capped((t) => shaft(t) * (0.86 + 0.16 * Math.sin(Math.PI * ((t * LINKS) % 1)) ** 0.7), 0.004, 0.012),
    { rings: LINKS * RINGS_PER_LINK, sides: 10 },
  );
  paint(skin, ({ z }) => {
    const t = z / length;
    const link = Math.floor(t * LINKS);
    const club = ramp(0.72, 0.86, t);
    const pale = link % 2 === 0;
    return {
      hue: lerp(pale ? 0.88 : 0.9, 0.95, club),
      sat: 0.85,
      light: lerp(pale ? 0.5 : 0.14, 0.5 - 0.3 * ramp(0.93, 1, t), club) * (0.7 + 0.3 * Math.sin(Math.PI * ((t * LINKS) % 1))),
      glow: lerp(0.6, 1, club),
      rough: 0.38,
      coat: 0.5,
      relief: 0.5,
    };
  });
  const { position } = skin.attributes;
  const bones = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    // Blended across each joint, so the shaft curves instead of kinking.
    const at = position.getZ(i) / LINK - 0.5;
    const first = Math.min(LINKS - 1, Math.max(0, Math.floor(at)));
    const next = Math.min(LINKS - 1, first + 1);
    const share = Math.min(1, Math.max(0, at - first));
    bones.set([first, next, 0, 0], i * 4);
    weights.set([1 - share, share, 0, 0], i * 4);
  }
  skin.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
  skin.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));

  const m = new THREE.SkinnedMesh(skin, jointed);
  m.castShadow = true;
  m.frustumCulled = false;
  root.add(m);
  m.add(joints[0]);
  m.bind(new THREE.Skeleton(joints));
  return { joints, rest, side };
}
export const antennae = SIDES.map(buildAntenna);
