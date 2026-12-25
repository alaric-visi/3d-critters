/** Where the locust is in the desert. It stays at the middle of the scene and the desert moves beneath it. */
import * as THREE from 'three';
import { group } from '../geometry';
import { scene } from '../scene';

/** For shaders that need to know: position and heading in the desert, and height above the sand. */
export const uPlace = { value: new THREE.Vector2() };
export const uHeading = { value: 0 };
export const uHeight = { value: 0 };

/** Side of the square of scattered things, which then repeats. */
export const PATCH = 24;
/** How far beyond it there is anything to see. */
const SIGHT = 15;

/** Holds things that repeat. */
export const patch = group(scene);
/** Holds things that happen once, such as footprints. */
export const trail = group(scene);

/** Copies of a point in the patch, near enough to be seen from somewhere inside it. */
export function echoes(x: number, z: number) {
  const outside = (p: number) => Math.max(0, -p, p - PATCH);
  return [-PATCH, 0, PATCH]
    .flatMap((dx) => [-PATCH, 0, PATCH].map((dz) => ({ x: x + dx, z: z + dz })))
    .filter((p) => Math.hypot(outside(p.x), outside(p.z)) < SIGHT);
}

const wrap = (x: number) => ((x % PATCH) + PATCH) % PATCH;

/** Slides a group so that `x`, `z` in it is under the locust. */
function slide(held: THREE.Object3D, x: number, z: number, heading: number) {
  const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
  held.rotation.y = -heading;
  held.position.set(z * sin - x * cos, 0, -x * sin - z * cos);
}

export function movePlace(x: number, z: number, heading: number, height: number) {
  uPlace.value.set(x, z);
  uHeading.value = heading;
  uHeight.value = height;
  slide(patch, wrap(x), wrap(z), heading);
  slide(trail, x, z, heading);
}
