/** The dragon: one mesh for everything solid, two eyes and two wing membranes, all posed each frame. */
import * as THREE from 'three';
import { onQuality } from '../quality';
import { scene } from '../scene';
import { makeRng } from '../utils';
import { buildBody } from './body';
import { eyeMaterial } from './eyes';
import { aimHead, buildEyes, buildHead } from './head';
import { hideMaterial } from './hide';
import { buildLegs, poseLegs } from './legs';
import { root } from './pose';
import { riggedShadow, sendRig } from './rig';
import { Sculpture } from './sculpt';
import { poseSpine } from './spine';
import { buildWings, membranes, poseWings } from './wings';

function sculpt(...parts: ((s: Sculpture) => void)[]) {
  const sculpture = new Sculpture(makeRng(7177));
  parts.forEach((build) => build(sculpture));
  return sculpture.geometry();
}
function add(geometry: THREE.BufferGeometry, material: THREE.Material) {
  const m = new THREE.Mesh(geometry, material);
  // Its vertices are placed by the rig, so its own bounds mean nothing.
  m.frustumCulled = false;
  root.add(m);
  return m;
}

/** Another geometry over the same points and triangles, without copying them. */
function shared(geometry: THREE.BufferGeometry) {
  const g = new THREE.BufferGeometry();
  Object.assign(g.attributes, geometry.attributes);
  return g.setIndex(geometry.index);
}
const { fine, coarse } = sculpt(buildBody, buildHead, buildLegs, buildWings);
const body = add(fine, hideMaterial());
body.receiveShadow = true;
onQuality((q) => (body.geometry = q.fine ? fine : coarse));

/** Casts the shadow in the body's place: it needs only the outline. Three.js calls these for the picture, not for shadows. */
const caster = add(shared(coarse), new THREE.MeshBasicMaterial());
caster.castShadow = true;
caster.customDepthMaterial = riggedShadow();
caster.onBeforeRender = () => caster.geometry.setDrawRange(0, 0);
caster.onAfterRender = () => caster.geometry.setDrawRange(0, Infinity);

add(sculpt(buildEyes).fine, eyeMaterial());
root.add(...membranes);
scene.add(root);

/** Call once a frame, after `behaviour` has decided the pose. */
export function poseDragon(time: number) {
  poseSpine(time);
  aimHead();
  poseWings(time);
  poseLegs();
  sendRig();
}

export { FIRE_DIR, gaze, head, MOUTH_AT, NOSTRILS } from './head';
export { legs, pose, root, wings } from './pose';
