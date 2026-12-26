/**
 * SKELETON
 * The thorax and abdomen are modelled in place; everything else is modelled around its own joint.
 * `pose.ts`, `head.ts` and `gait.ts` move the bones.
 */
import * as THREE from 'three';
import { clamp } from '../utils';
import { ABDOMEN_Z, FEELER, LEGS, RINGS, RING_COUNT, SIDES, WAIST } from './anatomy';

const LEG_PARTS = ['coxa', 'femur', 'tibia', 'heel', 'toes'] as const;
export type LegPart = (typeof LEG_PARTS)[number];

const FIRST_RING = 1;
const HEAD = FIRST_RING + RING_COUNT;
const PULP = HEAD + 1;
const FIRST_JAW = PULP + 1;
const FIRST_PALP = FIRST_JAW + SIDES.length;
const FIRST_FEELER = FIRST_PALP + SIDES.length;
const FIRST_LEG = FIRST_FEELER + SIDES.length * FEELER.length;
const COUNT = FIRST_LEG + LEGS.length * LEG_PARTS.length;

/** Bone numbers. `side` is 0 for the wasp's left and 1 for her right. */
export const BONE = {
  thorax: 0,
  ring: (i: number) => FIRST_RING + i,
  head: HEAD,
  pulp: PULP,
  jaw: (side: number) => FIRST_JAW + side,
  palp: (side: number) => FIRST_PALP + side,
  feeler: (side: number, joint: number) => FIRST_FEELER + side * FEELER.length + joint,
  leg: (leg: number, part: LegPart) => FIRST_LEG + leg * LEG_PARTS.length + LEG_PARTS.indexOf(part),
};

const bones = Array.from({ length: COUNT }, () => new THREE.Bone());
/** Where a bone is now. Changing this moves everything attached to it. */
export const boneAt = (i: number) => bones[i].matrixWorld;

/** Where an abdominal ring hinges on the one before. */
export const ringPivot = (i: number) => (i === 0 ? WAIST.z : ABDOMEN_Z - RINGS[i]);
const inverses = bones.map((_, i) => {
  const ring = i - FIRST_RING;
  return ring >= 0 && ring < RING_COUNT ? new THREE.Matrix4().makeTranslation(0, -WAIST.y, -ringPivot(ring)) : new THREE.Matrix4();
});
const skeleton = new THREE.Skeleton(bones, inverses);

/** Up to two bones, and how much the second one pulls. */
export interface Pull {
  bones: readonly [number, number];
  share: number;
}
export const rigid = (bone: number): Pull => ({ bones: [bone, bone], share: 0 });
export const between = (from: number, to: number, share: number): Pull => ({ bones: [from, to], share: clamp(share, 0, 1) });

export function skinned(g: THREE.BufferGeometry, material: THREE.MeshStandardMaterial) {
  material.skinning = true;
  const m = new THREE.SkinnedMesh(g, material);
  m.bind(skeleton, new THREE.Matrix4());
  m.frustumCulled = false;
  return m;
}
