/** Head, jaws, palps and feelers. */
import * as THREE from 'three';
import { ball, hair, outward, sweep, taper, wrapped } from '../geometry';
import { TAU, V3, bell, blend, lerp, ramp } from '../utils';
import { FEELER, SIDES, SKULL, eyeAt, eyeShare, facing, type Side } from './anatomy';
import { TONE, fuzz, part, type Look } from './look';
import { BONE, rigid } from './rig';

const onHead = rigid(BONE.head);

/* ---------- skull ---------- */

/** The face plate: a shield with a sunken outline. Distance inside its edge. */
const shield = (x: number, y: number) => (1 - (Math.abs(x / 0.082) ** 3 + Math.abs((y + 0.088) / 0.07) ** 3) ** (1 / 3)) * 0.07;
/** The black anchor on it. */
const anchor = (x: number, y: number) =>
  Math.max(
    Math.min(0.0065 + 0.012 * ramp(-0.075, -0.11, y) - Math.abs(x), -0.032 - y, y + 0.122),
    0.0095 - Math.hypot(Math.abs(x) - 0.032, y + 0.108),
    Math.min(0.005 - Math.abs(y + 0.108), 0.032 - Math.abs(x)),
  );

/** The surface of the head in a direction from its middle, before the eyes are set into it. */
function bare(n: THREE.Vector3) {
  const p = V3(n.x * SKULL.x, n.y * SKULL.y, n.z * SKULL.z);
  // Narrows towards the jaws, and is hollowed out behind to sit against the thorax.
  p.x *= 1 - 0.3 * ramp(0, -1, n.y);
  if (n.z < 0) p.z *= 0.72;
  if (n.z > 0.1) {
    p.z += 0.017 * ramp(-0.004, 0.02, shield(p.x, p.y)) - 0.007 * bell(shield(p.x, p.y), 0.006);
    // Hollows that the feelers rise from, with a ridge between.
    p.z -= 0.014 * bell(Math.hypot(Math.abs(p.x) - 0.042, p.y - 0.035), 0.032);
  }
  p.y += 0.008 * bell(n.x, 0.45) * ramp(0.7, 1, n.y);
  return p;
}

/** Where the notch in her left eye's inner edge is deepest. */
const NOTCH = bare(eyeAt(0.42, 1.02, 1));

function skull() {
  const normals: THREE.Vector3[] = [];
  const shape = wrapped(136, 96, (u, v) => {
    const n = outward(u, v);
    normals.push(n);
    const share = eyeShare(n);
    return bare(n).multiplyScalar(1 - 0.05 * ramp(1.02, 0.96, share) - 0.03 * bell(share - 1.05, 0.04));
  });
  const look = (p: THREE.Vector3, vertex: number): Look => {
    const n = normals[vertex];
    const [out, share] = [Math.abs(p.x), eyeShare(n)];
    const turn = Math.atan2(Math.abs(n.x), n.z);
    const front = n.z > 0.1;
    const plate = front ? shield(p.x, p.y) : -1;
    const inside = Math.max(
      Math.min(plate - 0.007, -anchor(p.x, p.y)),
      // A crown between the feelers, spreading upwards.
      front ? Math.min(0.018 + 0.4 * (p.y - 0.02) - out, 0.082 - p.y, p.y - 0.008) : -1,
      // The notch of each eye, and a bar behind it.
      front ? Math.min(0.043 - Math.hypot(out - NOTCH.x, (p.y - NOTCH.y) * 0.75), (share - 1.08) * 0.1) : -1,
      Math.min((0.15 - Math.abs(turn - 1.82)) * 0.12, (0.62 - Math.abs(n.y + 0.02)) * 0.2),
      // The cheeks above the jaws.
      Math.min(0.026 - Math.hypot(out - 0.1, p.y + 0.128), (share - 1.06) * 0.1),
    );
    const rim = bell(share - 1.05, 0.05);
    const seam = front ? bell(plate, 0.006) : 0;
    return { tint: TONE.black, mark: { tint: TONE.yellow, inside }, open: 1 - 0.6 * Math.max(rim, seam), gloss: 0.62, sheen: 0.8, grain: 0.75 };
  };
  const g = part(shape, onHead, look);
  return [g, ...fuzz(g, onHead, { count: 900, long: [0.015, 0.042], comb: V3(0, -0.1, 0.3), where: (p) => eyeShare(p.clone().divide(SKULL).normalize()) > 1.1 })];
}

/** Three small eyes on the crown, each in a dark ring. */
const beads = () =>
  [[0, 1.02], [0.95, 1.2], [-0.95, 1.2]].flatMap(([turn, rise]) => {
    const at = bare(facing(turn, rise));
    return [
      part(ball(V3(0.0155, 0.013, 0.0155), 12, 16).translate(at.x, at.y + 0.003, at.z), onHead, { tint: TONE.bead, gloss: 1, grain: 0 }),
      part(ball(V3(0.021, 0.011, 0.021), 8, 14).translate(at.x, at.y - 0.002, at.z), onHead, { tint: TONE.black, gloss: 0.4, open: 0.6 }),
    ];
  });

/** One eye's surface, domed out from the skull. `skin.ts` gives it its facets. */
export function eyeShape(side: Side) {
  const [angles, rings] = [64, 22];
  const facets: number[] = [];
  const shape = wrapped(angles, rings, (u, v) => {
    // Starts at the rim, so that it faces outwards on her left; the other side is turned over below.
    const out = 1.03 * (1 - v);
    const n = eyeAt(u * TAU, out, side);
    facets.push(Math.asin(n.y) * 0.2, Math.atan2(n.x, n.z) * 0.17);
    return bare(n).multiplyScalar(0.96 + 0.11 * Math.sqrt(Math.max(0, 1 - Math.min(1, out) ** 2.4)));
  });
  shape.setAttribute('aFacet', new THREE.Float32BufferAttribute(facets, 2));
  if (side > 0) {
    const corners = shape.index!;
    for (let i = 0; i < corners.count; i += 3) {
      const swap = corners.getX(i);
      corners.setX(i, corners.getX(i + 1));
      corners.setX(i + 1, swap);
    }
    shape.computeVertexNormals();
  }
  return part(shape, onHead, { tint: TONE.black });
}

/* ---------- mouth ---------- */

/** Modelled around the hinge, closed: a broad blade that crosses the face, with four teeth. */
function jaw(index: number, side: Side) {
  const bone = rigid(BONE.jaw(index));
  const spine = [V3(side * 0.004, 0.012, -0.012), V3(side * 0.008, -0.03, 0.012), V3(-side * 0.012, -0.066, 0.026), V3(-side * 0.052, -0.09, 0.032), V3(-side * 0.086, -0.098, 0.03)];
  const blade = sweep(spine, (t) => lerp(0.031, 0.021, t) * Math.sqrt(Math.max(0, 1 - ramp(0.86, 1, t) ** 2 * 0.98)), 30, 18);
  const teeth = [0.02, 0.042, 0.063, 0.083].map((x, k) =>
    sweep([V3(-side * x, -0.088 - 0.03 * x, 0.03), V3(-side * (x + 0.004), -0.106 - 0.05 * x, 0.031), V3(-side * (x + 0.013), -0.121 - 0.07 * x, 0.03)], taper(0.0125 - k * 0.001, 0.0015), 8, 8),
  );
  return [
    part(blade, bone, (p) => ({ tint: TONE.jaw, mark: { tint: TONE.yellow, inside: Math.min(p.y + 0.082, 0.01 - p.y) }, gloss: 0.8, grain: 0.35 })),
    ...teeth.map((g) => part(g, bone, { tint: TONE.jaw, gloss: 1, grain: 0.1 })),
  ];
}

function palp(index: number, side: Side) {
  const bone = rigid(BONE.palp(index));
  const at = [V3(), V3(side * 0.012, -0.03, 0.01), V3(side * 0.018, -0.055, 0.026), V3(side * 0.012, -0.08, 0.036)];
  return at.slice(1).map((to, i) => part(sweep([at[i], at[i].clone().lerp(to, 0.5), to], (t) => 0.0062 * Math.sin(Math.PI * lerp(0.12, 0.9, t)) ** 0.5, 8, 8), bone, { tint: TONE.orange, gloss: 0.5 }));
}

/** Modelled along +z from each joint. The whip has ten short beads, two to a bone. */
function feeler(index: number) {
  return FEELER.flatMap((length, joint) => {
    const bone = rigid(BONE.feeler(index, joint));
    const beadsHere = joint === 0 ? 1 : 2;
    const tip = joint === FEELER.length - 1;
    const radius = joint === 0 ? 0.0145 : 0.0128 - 0.0006 * Math.abs(joint - 3);
    const rod = wrapped(16, joint === 0 ? 20 : 26, (u, v) => {
      const t = 0.5 - 0.5 * Math.cos(Math.PI * v);
      const within = (t * beadsHere) % 1;
      const cap = Math.sqrt(Math.max(0, 1 - Math.abs(2 * t - 1) ** 10));
      const waist = joint === 0 ? 0.72 + 0.28 * t : 1 - 0.2 * bell(Math.min(within, 1 - within), 0.12);
      const r = radius * cap * waist * (tip ? 1 - 0.45 * t ** 3 : 1);
      // Faces outwards: anticlockwise when seen from the tip.
      return V3(Math.cos(u * TAU) * r, -Math.sin(u * TAU) * r, t * length * 1.03);
    });
    const look = (p: THREE.Vector3): Look => ({
      tint: TONE.black,
      // Only the underside of the first part is yellow.
      mark: { tint: TONE.yellow, inside: joint === 0 ? Math.min(-p.y - 0.004, length - 0.012 - p.z) : -1 },
      gloss: 0.38,
      sheen: 0.4,
      grain: 0.6,
    });
    const g = part(rod, bone, look);
    return [g, ...fuzz(g, bone, { count: joint === 0 ? 34 : 40, long: joint === 0 ? [0.012, 0.026] : [0.002, 0.005], radius: 0.0008, comb: V3(0, 0, 0.8), tint: blend(TONE.hair, TONE.dark, 0.4) })];
  });
}

const whiskers = () =>
  Array.from({ length: 16 }, (_, i) => {
    const x = lerp(-0.06, 0.06, i / 15);
    return part(hair(V3(x, -0.152, 0.088), V3(x * 2, -0.8, 0.5).normalize(), 0.045, 0.0018), onHead, { tint: TONE.hair, grain: 0 });
  });

export const face = () => [...skull(), ...beads(), ...whiskers(), ...SIDES.flatMap((side, i) => [...jaw(i, side), ...palp(i, side), ...feeler(i)])];
