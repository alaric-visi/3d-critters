/** Everything that is not armour: the soft body, legs, head, jaws and feelers. */
import * as THREE from 'three';
import { ball, hair, merge, pointed, sweep, taper, wrapped } from '../geometry';
import { TAU, V3, bell, blend, lerp, makeRng, ramp } from '../utils';
import { COXA, FEELER, FEMUR, HEAD_Z, LEGS, SEGMENTS, SIDES, TARSUS, TIBIA, TIP, type Side } from './anatomy';
import { TONE, part, type Look } from './look';
import { BONE, bodyPull, rigid, type LegPart, type Pull } from './rig';

const { rnd, rr } = makeRng(1759);

/* ---------- body ---------- */

const NOSE = SEGMENTS[0].z + 0.16;
const REAR = SEGMENTS[TIP].z - 0.1;
/** 0 in the fold between two segments, 1 in the middle of one. */
function plump(z: number) {
  const gaps = SEGMENTS.slice(1).map((s, i) => Math.abs(z - (s.z + SEGMENTS[i].z) / 2));
  return 1 - bell(Math.min(...gaps), 0.03);
}
/** A soft, folded sack with a lobe swelling out on each side of every segment. */
function body() {
  const shape = wrapped(44, 150, (u, v) => {
    const z = lerp(NOSE, REAR, v);
    const angle = u * TAU;
    const [out, up] = [Math.sin(angle), Math.cos(angle)];
    const taperEnds = Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 6));
    const wide = lerp(0.3, 0.13, ramp(0.35, 1, v)) * taperEnds;
    const full = 0.8 + 0.2 * plump(z);
    const lobe = 1 + 0.4 * Math.abs(out) ** 6 * plump(z);
    return V3(out * wide * full * lobe, 0.025 + up * 0.075 * full * taperEnds, z);
  });
  return part(shape, (p) => bodyPull(p.z), (p) => {
    const p1 = plump(p.z);
    return { tint: blend(TONE.fold, TONE.belly, p1), open: 0.25 + 0.45 * p1, gloss: 0.5, sheen: 0, grain: 0.7 };
  });
}

/** Skin that stretches as the head comes out. */
function neck() {
  const from = SEGMENTS[0].z + 0.08;
  const share = (z: number) => ramp(from, HEAD_Z - 0.02, z);
  const shape = sweep([V3(0, 0.03, from), V3(0, 0.025, (from + HEAD_Z) / 2), V3(0, 0.02, HEAD_Z)], (t) => lerp(0.086, 0.042, ramp(0.6, 0.95, t)) + 0.007 * Math.cos(t * TAU * 5), 40, 24);
  return part(shape, (p) => ({ bones: [0, BONE.head], share: share(p.z) }), (p) => ({ tint: TONE.fold, open: 0.5 + 0.3 * Math.cos(share(p.z) * TAU * 5), gloss: 0.5, grain: 0.6 }));
}

/* ---------- legs ---------- */

/** A part of a leg along +x, with rounded ends. */
const limb = (length: number, radius: (t: number) => number, deep = 1) =>
  wrapped(14, 18, (u, v) => {
    // Closed at both ends, with rings gathered there.
    const t = 0.5 - 0.5 * Math.cos(Math.PI * v);
    const cap = Math.sqrt(Math.max(0, 1 - Math.abs(2 * t - 1) ** 12));
    const r = radius(t) * cap;
    return V3(t * length, Math.cos(u * TAU) * r * deep, -Math.sin(u * TAU) * r);
  });
/** Pale at the joints, dark along the shaft. */
const shaft = (length: number): ((p: THREE.Vector3) => Look) => (p) => {
  const end = Math.max(bell(p.x, 0.022), bell(length - p.x, 0.02));
  return { tint: blend(TONE.limb, TONE.joint, 0.85 * end), gloss: 0.42, sheen: 0.12, grain: 0.5, open: 0.8 };
};
/** Spines along the underside, and a scatter of hairs. */
const bristles = (length: number, radius: number, spines: number, hairs: number) => [
  ...Array.from({ length: spines }, (_, i) => {
    const x = length * lerp(0.2, 0.96, i / Math.max(1, spines - 1));
    return hair(V3(x, -radius * 0.8, (i % 2 ? 1 : -1) * radius * 0.5), V3(0.5, -0.8, (i % 2 ? 1 : -1) * 0.4).normalize(), rr(0.03, 0.045), 0.0045);
  }),
  ...Array.from({ length: hairs }, () => {
    const a = rnd() * TAU;
    return hair(V3(length * rr(0.1, 0.95), Math.cos(a) * radius * 0.85, Math.sin(a) * radius * 0.85), V3(0.8, Math.cos(a), Math.sin(a)).normalize(), rr(0.02, 0.045), 0.0022);
  }),
];

function leg(index: number, side: Side) {
  const on = (name: LegPart) => rigid(BONE.leg(index, name));
  const bristle: Look = { tint: TONE.bristle, gloss: 0.5, grain: 0 };
  const claw = (across: number) =>
    sweep([V3(TARSUS - 0.01, 0, across * 0.008), V3(TARSUS + 0.022, 0.006, across * 0.02), V3(TARSUS + 0.042, -0.012, across * 0.024), V3(TARSUS + 0.044, -0.034, across * 0.018)], taper(0.0075, 0.0015), 10, 6);
  return [
    part(limb(COXA + 0.03, (t) => 0.062 - 0.018 * t, 0.9), on('coxa'), shaft(COXA + 0.03)),
    part(limb(FEMUR, (t) => 0.027 + 0.02 * Math.sin(Math.PI * Math.min(1, t * 1.25)) ** 0.8, 1.25), on('femur'), shaft(FEMUR)),
    part(limb(TIBIA, (t) => 0.02 + 0.012 * t * t, 1.1), on('tibia'), shaft(TIBIA)),
    part(limb(TARSUS, (t) => 0.018 - 0.005 * t + 0.0025 * Math.cos(t * TAU * 4)), on('tarsus'), shaft(TARSUS)),
    ...[1, -1].map((across) => part(claw(across), on('tarsus'), { tint: TONE.jaw, gloss: 0.9, grain: 0 })),
    ...bristles(FEMUR, 0.04, 4, 12).map((g) => part(g, on('femur'), bristle)),
    ...bristles(TIBIA, 0.026, 7, 16).map((g) => part(g, on('tibia'), bristle)),
    ...bristles(TARSUS, 0.014, 4, 4).map((g) => part(g, on('tarsus'), bristle)),
    // Two spurs where the shin ends.
    ...[1, -1].map((across) => part(hair(V3(TIBIA - 0.01, -0.02, across * 0.018), V3(0.8, -0.5, across * 0.5 * side).normalize(), 0.06, 0.006), on('tibia'), { tint: TONE.joint, gloss: 0.7, grain: 0 })),
  ];
}

/* ---------- head ---------- */

const HALF = V3(0.118, 0.07, 0.125);
const EYE = V3(0.098, 0.03, 0.055);
/** Where the jaws, palps and feelers hinge, from the middle of the head. */
export const SOCKET = { jaw: V3(0.042, -0.028, 0.1), palp: V3(0.03, -0.05, 0.085), feeler: V3(0.062, 0.018, 0.098) };
/** The mouth, from the middle of the head. */
export const MOUTH = V3(0, -0.045, 0.15);

function head() {
  const onHead = rigid(BONE.head);
  const swell = (n: THREE.Vector3) => 1 + 0.1 * bell(n.z - 0.75, 0.3) * bell(Math.abs(n.x) - 0.55, 0.3) - 0.07 * bell(n.x, 0.09) * Math.max(0, n.y) - 0.1 * Math.max(0, -n.z);
  const skull = ball(HALF, 48, 64, swell).translate(0, 0, HEAD_Z);
  return [
    part(skull, onHead, (p) => {
      const brow = ramp(0.02, 0.1, p.z - HEAD_Z);
      const seam = bell(p.x, 0.006) * ramp(0.02, 0.05, p.y);
      return { tint: blend(blend(TONE.limb, TONE.joint, 0.75 * brow), TONE.trough, seam), open: 0.9 - 0.4 * seam, gloss: 0.7, sheen: 0.45, grain: 0.7 };
    }),
    // One simple lens on each side, as larvae have, in a raised socket.
    ...SIDES.flatMap((side) => {
      const at = V3(EYE.x * side, EYE.y, EYE.z + HEAD_Z);
      return [
        part(ball(V3(0.026, 0.026, 0.026), 14, 18).translate(at.x, at.y, at.z), onHead, { tint: TONE.eye, gloss: 1, grain: 0 }),
        part(ball(V3(0.018, 0.032, 0.034), 12, 18).translate(at.x - side * 0.007, at.y, at.z), onHead, { tint: TONE.joint, gloss: 0.5, grain: 0.5, open: 0.7 }),
      ];
    }),
    ...Array.from({ length: 26 }, () => {
      const [a, b] = [rr(-1.1, 1.1), rr(0.1, 1.2)];
      const n = V3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b));
      return part(hair(n.clone().multiply(HALF).add(V3(0, 0, HEAD_Z)), n.clone().add(V3(0, 0.1, 0.6)).normalize(), rr(0.02, 0.05), 0.002), onHead, { tint: TONE.bristle, grain: 0 });
    }),
  ];
}

/** Modelled around their hinges, pointing along +z. */
function mouthparts(index: number, side: Side) {
  const jaw = sweep([V3(0, 0, -0.01), V3(side * 0.03, -0.004, 0.03), V3(side * 0.022, -0.008, 0.07), V3(-side * 0.018, -0.012, 0.092)], taper(0.021, 0.003), 18, 10);
  const palp = merge([
    sweep([V3(), V3(side * 0.014, -0.012, 0.02), V3(side * 0.02, -0.02, 0.036)], pointed(0.011, 0.25), 10, 10),
    sweep([V3(side * 0.02, -0.02, 0.034), V3(side * 0.02, -0.032, 0.052), V3(side * 0.014, -0.042, 0.066)], pointed(0.009, 0.25), 10, 10),
  ]);
  return [
    part(jaw, rigid(BONE.jaw(index)), (p) => ({ tint: blend(TONE.joint, TONE.jaw, ramp(0, 0.04, p.z)), gloss: 0.95, grain: 0.1 })),
    part(palp, rigid(BONE.palp(index)), (p) => ({ tint: blend(TONE.joint, TONE.amber, ramp(0.03, 0.07, p.z)), gloss: 0.5, grain: 0.3 })),
  ];
}

function feeler(index: number) {
  return FEELER.flatMap((length, joint) => {
    const bone: Pull = rigid(BONE.feeler(index, joint));
    const r = 0.017 - joint * 0.0035;
    const tip = joint === FEELER.length - 1;
    const rod = limb(length, (t) => r * (0.8 + 0.35 * t) * (tip ? 1 - 0.55 * t * t : 1)).rotateY(-Math.PI / 2);
    const hairs = Array.from({ length: 9 }, () => {
      const a = rnd() * TAU;
      return hair(V3(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, length * rr(0.2, 0.98)), V3(Math.cos(a), Math.sin(a), 0.9).normalize(), rr(0.012, 0.028), 0.0015);
    });
    return [
      part(rod, bone, (p) => ({ tint: blend(TONE.limb, joint === 1 ? TONE.ember : TONE.joint, Math.max(joint === 1 ? 0.5 : 0, bell(length - p.z, 0.018))), gloss: 0.55, sheen: 0.2, grain: 0.4 })),
      ...hairs.map((g) => part(g, bone, { tint: TONE.bristle, grain: 0 })),
    ];
  });
}

export const limbs = () => [
  body(),
  neck(),
  ...LEGS.flatMap(({ side }, i) => leg(i, side)),
  ...head(),
  ...SIDES.flatMap((side, i) => [...mouthparts(i, side), ...feeler(i)]),
];
