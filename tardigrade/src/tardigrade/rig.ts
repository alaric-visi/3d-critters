/**
 * SKELETON
 * A row of nodes from tail to mouth, three joints and a claw hinge in each leg, and a slide for the stylets. The
 * animal is modelled at rest: straight along z, middle at the origin, nose towards +z. `pose.ts` and `gait.ts` move
 * the bones, and the graphics chip bends skin and organs to follow.
 */
import * as THREE from 'three';
import { V3, clamp } from '../utils';

type Vec3 = THREE.Vector3;

export const LENGTH = 2.9;
export const NODES = 12;
export const SPACING = LENGTH / (NODES - 1);
export const nodeZ = (i: number) => i * SPACING - LENGTH / 2;

/** Middle of the muscular bulb that does the sucking. */
export const THROAT_Z = 0.83;

export interface LegPlan {
  /** 1 for the animal's left, -1 for its right. */
  side: 1 | -1;
  /** 0 at the head to 3 at the tail. */
  pair: number;
  hip: Vec3;
  /** Middle of the rounded tip. */
  foot: Vec3;
  /** Roughly square to the leg, so that it never twists as it swings. */
  square: Vec3;
}
/** The left legs. The right ones mirror them. */
const PAIRS = [
  { hip: V3(0.28, -0.14, 0.64), foot: V3(0.62, -0.5, 0.72) },
  { hip: V3(0.32, -0.14, 0.08), foot: V3(0.7, -0.5, 0.1) },
  { hip: V3(0.32, -0.14, -0.48), foot: V3(0.68, -0.5, -0.52) },
  { hip: V3(0.17, -0.1, -1.1), foot: V3(0.38, -0.47, -1.5) },
];
const HIND = PAIRS.length - 1;
const mirror = (v: Vec3, side: number) => V3(v.x * side, v.y, v.z);
export const LEG_PLANS: readonly LegPlan[] = PAIRS.flatMap(({ hip, foot }, pair) =>
  ([1, -1] as const).map((side) => ({
    side,
    pair,
    hip: mirror(hip, side),
    foot: mirror(foot, side),
    square: pair === HIND ? V3(1, 0, 0) : V3(0, 0, 1),
  })),
);
export const isHind = ({ pair }: LegPlan) => pair === HIND;
/** The way a foot points: out and forwards, or back for the hind pair. */
export const footHeading = (plan: LegPlan) => (isHind(plan) ? Math.atan2(plan.side * 0.35, -1) : Math.atan2(plan.side * 0.8, 0.75));

/** Where the joints sit along a leg. */
export const JOINTS = [0.25, 0.62, 1] as const;
const PER_LEG = JOINTS.length + 1;
export const jointBone = (leg: number, joint: number) => NODES + leg * PER_LEG + joint;
export const clawBone = (leg: number) => jointBone(leg, JOINTS.length);
export const STYLET_BONE = NODES + LEG_PLANS.length * PER_LEG;

export const bones = Array.from({ length: STYLET_BONE + 1 }, () => new THREE.Bone());
/** A leg's joints, from its ends, how far its middle is pushed aside, and how thick it is. The same sums set the rest pose. */
export const placeLeg = (() => {
  const [centre, along, side, across] = [V3(), V3(), V3(), V3()];
  return (out: THREE.Matrix4[], hip: Vec3, foot: Vec3, bulge: Vec3, square: Vec3, stretch: number, girth: number) =>
    JOINTS.forEach((t, j) => {
      // A curve from hip to foot whose control point is the middle plus twice the bulge.
      centre.lerpVectors(hip, foot, t).addScaledVector(bulge, 4 * t * (1 - t));
      along.subVectors(foot, hip).addScaledVector(bulge, 4 * (1 - 2 * t)).normalize();
      side.crossVectors(along, square).normalize();
      across.crossVectors(side, along);
      out[j].makeBasis(side.multiplyScalar(girth), along.multiplyScalar(stretch), across.multiplyScalar(girth)).setPosition(centre);
    });
})();

function restPose() {
  const rest = bones.map(() => new THREE.Matrix4());
  for (let i = 0; i < NODES; i++) rest[i].makeTranslation(0, 0, nodeZ(i));
  LEG_PLANS.forEach(({ hip, foot, square }, leg) => {
    placeLeg(rest.slice(jointBone(leg, 0), clawBone(leg)), hip, foot, V3(), square, 1, 1);
    rest[clawBone(leg)].setPosition(foot);
  });
  rest[STYLET_BONE].copy(rest[NODES - 1]);
  return rest;
}
const skeleton = new THREE.Skeleton(
  bones,
  restPose().map((m) => m.invert()),
);

/* ---------- attaching ---------- */

/** Up to four bones and how much each one pulls. */
export type Pull = readonly (readonly [bone: number, weight: number])[];

export function bodyPull(z: number): Pull {
  const at = clamp(z / SPACING + (NODES - 1) / 2, 0, NODES - 1);
  const i = Math.min(NODES - 2, Math.floor(at));
  return [
    [i, 1 - (at - i)],
    [i + 1, at - i],
  ];
}
/** Where a point of the resting body is now, bent the same way as the skin. */
export const carried = (() => {
  const p = V3();
  return ({ x, y, z }: Vec3, out: Vec3) => {
    out.set(0, 0, 0);
    for (const [bone, w] of bodyPull(z)) out.addScaledVector(p.set(x, y, z - nodeZ(bone)).applyMatrix4(bones[bone].matrixWorld), w);
    return out;
  };
})();
function jointPull(leg: number, t: number): Pull {
  const j = t < JOINTS[1] ? 0 : 1;
  const f = clamp((t - JOINTS[j]) / (JOINTS[j + 1] - JOINTS[j]), 0, 1);
  return [
    [jointBone(leg, j), 1 - f],
    [jointBone(leg, j + 1), f],
  ];
}
/** `share` is how much of the pull belongs to the leg, at `t` of the way down it; the rest is the body's. */
export const legPull = (z: number, leg: number, t: number, share: number): Pull => [
  ...bodyPull(z).map(([b, w]) => [b, w * (1 - share)] as const),
  ...jointPull(leg, t).map(([b, w]) => [b, w * share] as const),
];

export function attach(g: THREE.BufferGeometry, pullOn: (p: Vec3, vertex: number) => Pull) {
  const { position } = g.attributes;
  const index = new Float32Array(position.count * 4);
  const weight = new Float32Array(position.count * 4);
  const p = V3();
  for (let i = 0; i < position.count; i++)
    pullOn(p.fromBufferAttribute(position as THREE.BufferAttribute, i), i).forEach(([bone, w], k) => {
      index[i * 4 + k] = bone;
      weight[i * 4 + k] = w;
    });
  g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  return g;
}

export function skinned(g: THREE.BufferGeometry, material: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial) {
  material.skinning = true;
  const m = new THREE.SkinnedMesh(g, material);
  m.bind(skeleton, new THREE.Matrix4());
  m.frustumCulled = false;
  return m;
}
