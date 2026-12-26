/**
 * SKELETON
 * One bone for each plate, the head and its moving parts, and each part of each leg. Plates and the soft body are modelled
 * in place, at rest; everything else is modelled around its own joint. `pose.ts`, `head.ts` and `gait.ts` move the bones.
 */
import * as THREE from 'three';
import { clamp } from '../utils';
import { FEELER, HEAD_Z, LEGS, SEGMENTS, SIDES } from './anatomy';

const LEG_PARTS = ['coxa', 'femur', 'tibia', 'tarsus'] as const;
export type LegPart = (typeof LEG_PARTS)[number];

const HEAD = SEGMENTS.length;
const FIRST_LEG = HEAD + 1;
const FIRST_JAW = FIRST_LEG + LEGS.length * LEG_PARTS.length;
const FIRST_PALP = FIRST_JAW + SIDES.length;
const FIRST_FEELER = FIRST_PALP + SIDES.length;
const COUNT = FIRST_FEELER + SIDES.length * FEELER.length;

/** Bone numbers. `side` is 0 for the beetle's left and 1 for her right. */
export const BONE = {
  segment: (i: number) => i,
  head: HEAD,
  leg: (leg: number, part: LegPart) => FIRST_LEG + leg * LEG_PARTS.length + LEG_PARTS.indexOf(part),
  jaw: (side: number) => FIRST_JAW + side,
  palp: (side: number) => FIRST_PALP + side,
  feeler: (side: number, joint: number) => FIRST_FEELER + side * FEELER.length + joint,
};

const bones = Array.from({ length: COUNT }, () => new THREE.Bone());
/** Where a bone is now. Changing this moves everything attached to it. */
export const boneAt = (i: number) => bones[i].matrixWorld;

/** Where the modelled-in-place bones rest; the others rest at the origin. */
const restZ = (i: number) => (i < HEAD ? SEGMENTS[i].z : i === HEAD ? HEAD_Z : 0);
const skeleton = new THREE.Skeleton(
  bones,
  bones.map((_, i) => new THREE.Matrix4().makeTranslation(0, 0, -restZ(i))),
);

/** Up to two bones, and how much the second one pulls. */
export interface Pull {
  bones: readonly [number, number];
  share: number;
}
export const rigid = (bone: number): Pull => ({ bones: [bone, bone], share: 0 });
/** The soft body bends between one plate and the next. */
export function bodyPull(z: number): Pull {
  const next = SEGMENTS.findIndex((s) => s.z < z);
  if (next === 0) return rigid(0);
  if (next < 0) return rigid(SEGMENTS.length - 1);
  const [ahead, behind] = [SEGMENTS[next - 1].z, SEGMENTS[next].z];
  return { bones: [next - 1, next], share: clamp((ahead - z) / (ahead - behind), 0, 1) };
}

export function skinned(g: THREE.BufferGeometry, material: THREE.MeshStandardMaterial) {
  material.skinning = true;
  const m = new THREE.SkinnedMesh(g, material);
  m.bind(skeleton, new THREE.Matrix4());
  m.frustumCulled = false;
  return m;
}
