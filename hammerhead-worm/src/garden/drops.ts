/** Beads of water. Only their reflections are drawn, added to whatever lies beneath. */
import * as THREE from 'three';
import { attribute, merge, repeat } from '../geometry';
import { scene } from '../scene';
import type { Spine } from '../spine';
import { UP, V3, makeRng } from '../utils';
import { wet } from '../wet';
import { leafPoint } from './leaves';

const { rr } = makeRng(733);

const beadMaterial = (name: string, spine?: Spine, flex?: string) =>
  wet(
    {
      name,
      spine,
      flex,
      // Light gathers on the side of a bead away from the moon.
      paint: `
        rough = 0.06;
        film = 1.6;
        own = vec3(0.012);
        glow = vec3(0.05, 0.06, 0.075) * pow(saturate(0.5 - 0.5 * dot(normal, directionalLights[0].direction)), 2.0);`,
    },
    { color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, envMapIntensity: 1.5 },
  );
const dome = () => new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);

const DROPS = 420;
const drops = repeat(
  dome(),
  beadMaterial('drop'),
  Array.from({ length: DROPS }, () => {
    const size = 0.006 + 0.022 * rr(0, 1) ** 3;
    return { at: new THREE.Matrix4().compose(leafPoint(), new THREE.Quaternion(), V3(size, size * 0.62, size)), colour: new THREE.Color(1, 1, 1) };
  }),
  scene,
);
drops.castShadow = false;
drops.renderOrder = 60;

/** Beads riding on an animal. `spots` are places on its skin, modelled straight, with the way out from each. */
export function wearBeads(spine: Spine, flex: string, spots: { at: THREE.Vector3; out: THREE.Vector3; across: number }[]) {
  const pieces = spots.map(({ at, out, across }) => {
    const size = 0.0035 + 0.012 * rr(0, 1) ** 2.5;
    const bead = dome().applyMatrix4(
      new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(UP, out), V3(size, size * 0.6, size * rr(1, 1.5))),
    );
    return attribute(bead, 'aAcross', 1, () => [across]);
  });
  const beads = spine.dress(merge(pieces), beadMaterial('bead', spine, flex), scene, flex);
  beads.castShadow = false;
  beads.renderOrder = 61;
}
