/** Wings: a scaled arm and four long fingers, with skin stretched between them and the flank. */
import * as THREE from 'three';
import { bell, lerp, profile, TAU, V3 } from '../utils';
import { alongLimb, type Bones, poseLimb } from './limb';
import { membraneMaterial } from './membrane';
import { BONE, CLAW, CREASE, SCALE } from './paints';
import { type Wing, wings } from './pose';
import { addChain, setFrame } from './rig';
import { capped, type Sculpture, shade, tube } from './sculpt';
import { stationAt } from './spine';

const UPPER = 1.35;
const FORE = 1.75;
const FINGERS = [2.7, 3.0, 2.7, 2.2];
/** Where the knuckle falls along a finger. */
const KNUCKLE = 0.42;
const SPAN = UPPER + FORE + FINGERS[1];
const ELBOW = 0.45;
/** Bearing of each finger, spread and folded. */
const FAN = [0.2, -0.22, -0.72, -1.22];
const FURLED = [-1.48, -1.56, -1.64, -1.72];

const rigs = wings.map((wing) => ({
  wing,
  arm: addChain(22),
  fingers: FINGERS.map(() => addChain(12)),
  thumb: addChain(1),
}));
type Rig = (typeof rigs)[number];

/* ---------- form ---------- */

const armGirth = profile([0, 0.17], [0.12, 0.185], [0.3, 0.115], [0.42, 0.098], [0.47, 0.112], [0.58, 0.108], [0.8, 0.068], [0.93, 0.066], [1, 0.082]);

function buildWing(sculpture: Sculpture, { arm, fingers, thumb }: Rig) {
  const length = UPPER + FORE;
  const skin = tube(arm, length, (t, a) => armGirth(t) * (1 + 0.18 * bell(t - 0.17, 0.09) * Math.abs(Math.sin(a))) * capped(t));
  const hue = BONE.hue;
  sculpture.skin(skin, 44, 16, [length, 0.6], () => ({ ...CREASE, hue: hue - 0.2 }), 0.006);
  sculpture.scales(skin, {
    around: 15,
    pitch: (t) => Math.max(0.009, (0.76 * TAU * armGirth(t)) / 15 / length),
    long: 1.9,
    wide: 1.12,
    lift: (t) => 0.007 + 0.05 * armGirth(t),
    keel: 0.7,
    paint: (t, a) => ({ ...SCALE, hue: lerp(0.12, hue, t), light: 0.44 * (1 - 0.22 * Math.max(0, Math.sin(a))) }),
  });
  fingers.forEach((chain, k) => {
    const thick = 0.062 - 0.007 * k;
    const bone = tube(chain, FINGERS[k], (t) => thick * (1.05 - 0.86 * Math.pow(t, 0.8)) + 0.016 * bell(t - KNUCKLE, 0.022) + 0.018 * bell(t, 0.03));
    sculpture.skin(bone, 48, 10, [FINGERS[k], 0.3], (t) => shade({ ...BONE, hue: hue + 0.12 * t }, 1, 1 - 0.25 * bell(t - KNUCKLE, 0.03)));
  });
  sculpture.spike(thumb.first, [V3(0, 0, 0), V3(0, 0.03, 0.14), V3(0, 0, 0.28), V3(0, -0.12, 0.36)], (t) => 0.052 * Math.pow(1 - t, 0.75) + 0.002, (t) => shade(CLAW, 1, 1.5 - 0.6 * t), { nt: 14, na: 10, flatten: 0.75 });
}
export const buildWings = (sculpture: Sculpture) => rigs.forEach((rig) => buildWing(sculpture, rig));

/* ---------- skeleton ---------- */

/** Places every joint. The wing is laid out flat, `out` from the body and `ahead`, then raised, bent and pitched. */
function skeleton(wing: Wing) {
  const { fold } = wing;
  const root = stationAt(0.24);
  const outwards = root.side.multiplyScalar(wing.side);
  const { up, ahead } = root;
  const shoulder = root.at.addScaledVector(outwards, root.radius * 0.55).addScaledVector(up, root.radius * 0.6);

  const lift = (out: number, fore: number) => {
    const d = Math.hypot(out, fore) / SPAN;
    const e = wing.raise + wing.lag * d * d + lerp(0, -1.05, fold) * d * 0.9;
    return shoulder
      .clone()
      .addScaledVector(outwards, out * Math.cos(e))
      .addScaledVector(up, out * Math.sin(e) + wing.pitch * fore)
      .addScaledVector(ahead, fore);
  };
  const step = ([out, fore]: number[], length: number, bearing: number) => [out + length * Math.cos(bearing), fore + length * Math.sin(bearing)];
  const flat = (p: number[]) => lift(p[0], p[1]);

  const upperBearing = lerp(-0.35, -1.45, fold);
  const foreBearing = lerp(0.4, 1.42, fold);
  const elbowAt = step([0, 0], UPPER, upperBearing);
  const wristAt = step(elbowAt, FORE, foreBearing);
  const wrist = flat(wristAt);
  const fingers = FINGERS.map((length, k) => {
    const bearing = lerp(FAN[k], FURLED[k], fold);
    const knuckle = step(wristAt, length * KNUCKLE, bearing);
    const tip = step(knuckle, length * (1 - KNUCKLE), bearing - (0.12 + 0.05 * k) * (1 - fold));
    return { knuckle: flat(knuckle), tip: flat(tip) };
  });
  const hip = stationAt(0.44);
  return {
    shoulder,
    elbow: flat(elbowAt),
    wrist,
    fingers,
    thumb: flat(step(wristAt, 0.25, foreBearing + 0.6)),
    flank: hip.at.addScaledVector(hip.side, wing.side * hip.radius * 0.62).addScaledVector(hip.up, hip.radius * 0.4),
    up,
  };
}
type Skeleton = ReturnType<typeof skeleton>;

function bonesOf({ shoulder, elbow, wrist, fingers }: Skeleton) {
  const arm: Bones = { points: [shoulder, elbow, wrist], knots: [0, ELBOW, 1], round: 0.07 };
  return { arm, fingers: fingers.map(({ knuckle, tip }): Bones => ({ points: [wrist, knuckle, tip], knots: [0, KNUCKLE, 1], round: 0.12 })) };
}

const [thumbAhead, thumbSide] = [V3(), V3()];
function poseBones({ arm, fingers, thumb }: Rig, joints: Skeleton, bones: ReturnType<typeof bonesOf>) {
  poseLimb(arm, bones.arm, joints.up);
  fingers.forEach((chain, k) => poseLimb(chain, bones.fingers[k], joints.up));
  thumbAhead.subVectors(joints.thumb, joints.wrist).normalize();
  thumbSide.crossVectors(joints.up, thumbAhead).normalize();
  setFrame(thumb.first, joints.wrist, thumbSide, V3().crossVectors(thumbAhead, thumbSide));
}

/* ---------- membrane ---------- */

type Edge = (s: number, out: THREE.Vector3) => THREE.Vector3;
/** Skin between two edges running outwards from the arm. */
interface Panel {
  a: Edge;
  b: Edge;
  /** How deeply the trailing edge is cut back between its supports. */
  scallop: number;
  /** How much it fills like a sail. */
  slack: number;
  /** Added near the arm, to meet it along its bend. */
  hem?: Edge;
}

/** Skin in front of the arm, between each pair of fingers, and from the last finger to the flank. */
function panelsOf({ shoulder, wrist, flank }: Skeleton, { arm, fingers }: ReturnType<typeof bonesOf>): Panel[] {
  const finger = (k: number): Edge => (s, out) => alongLimb(fingers[k], s, out);
  const chord = V3();
  return [
    { a: (s, out) => alongLimb(arm, s, out), b: (s, out) => out.lerpVectors(shoulder, wrist, s), scallop: 0, slack: 0 },
    ...[0, 1, 2].map((k) => ({ a: finger(k), b: finger(k + 1), scallop: 0.16, slack: 1 })),
    {
      a: finger(3),
      b: (s, out) => out.lerpVectors(shoulder, flank, s),
      scallop: 0.24,
      slack: 1,
      hem: (w, out) => alongLimb(arm, 1 - w, out).sub(chord.lerpVectors(wrist, shoulder, w)),
    },
  ];
}
const GRIDS = [
  [18, 4],
  [30, 14],
  [30, 14],
  [30, 14],
  [34, 28],
] as const;

function makeMembrane() {
  const uv: number[] = [];
  const index: number[] = [];
  for (const [nu, nv] of GRIDS)
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const c = uv.length / 2;
        uv.push(i / nu, j / nv);
        if (i && j) index.push(c - nv - 2, c - 1, c - nv - 1, c - nv - 1, c - 1, c);
      }
  const g = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array((uv.length / 2) * 3), 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', position);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const m = new THREE.Mesh(g, membraneMaterial());
  m.castShadow = true;
  m.frustumCulled = false;
  return m;
}
export const membranes = rigs.map(makeMembrane);

const [pa, pb, hemAt] = [V3(), V3(), V3()];
function stretchMembrane(mesh: THREE.Mesh, wing: Wing, joints: Skeleton, panels: Panel[], time: number) {
  const position = mesh.geometry.attributes.position as THREE.BufferAttribute;
  let k = 0;
  panels.forEach(({ a, b, scallop, slack, hem }, n) => {
    const [nu, nv] = GRIDS[n];
    for (let i = 0; i <= nu; i++) {
      const s = i / nu;
      for (let j = 0; j <= nv; j++) {
        const w = j / nv;
        const arch = Math.sin(Math.PI * w);
        const reach = s * (1 - scallop * arch * s * s);
        a(reach, pa).lerp(b(reach, pb), w);
        if (hem) pa.addScaledVector(hem(w, hemAt), 1 - s);
        // It fills with air, shivers at the trailing edge, and gathers into pleats when folded.
        const fill = wing.billow * arch * s * 0.9;
        const shiver = 0.018 * s * s * arch * Math.sin(time * 17 + w * 9 + n * 2 - s * 7) * (1 - wing.fold);
        const pleat = 0.045 * wing.fold * arch * s * Math.sin(w * TAU * 2);
        pa.addScaledVector(joints.up, -slack * (fill + shiver + pleat));
        position.setXYZ(k++, pa.x, pa.y, pa.z);
      }
    }
  });
  position.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

export function poseWings(time: number) {
  rigs.forEach((rig, i) => {
    const joints = skeleton(rig.wing);
    const bones = bonesOf(joints);
    poseBones(rig, joints, bones);
    stretchMembrane(membranes[i], rig.wing, joints, panelsOf(joints, bones), time);
  });
}
