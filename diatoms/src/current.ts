/** The slow, swirling water that carries every drifting body, and what keeps them near the large diatom. */
import type * as THREE from 'three';
import { V3, around } from './utils';

/** Speed of the water at a point, written to `out`. */
export function currentAt({ x, y, z }: THREE.Vector3, t: number, out: THREE.Vector3) {
  return out.set(
    0.22 * Math.sin(0.32 * y + t * 0.13) + 0.14 * Math.sin(0.21 * z - t * 0.07) + 0.05 * Math.sin(0.9 * z + t * 0.4),
    0.1 * Math.sin(0.3 * x + t * 0.11) + 0.07 * Math.cos(0.27 * z + t * 0.05) - 0.02,
    0.22 * Math.sin(0.33 * x - t * 0.09) + 0.14 * Math.cos(0.24 * y + t * 0.1) + 0.05 * Math.cos(0.8 * x - t * 0.35),
  );
}

/** A point circling the middle of the scene, which draws a drifting body along with it. */
export interface Orbit {
  radius: number;
  y: number;
  angle: number;
  speed: number;
  /** How far the point rises and falls, and how quickly. */
  bob: readonly [height: number, rate: number];
}
export const anchorOf = ({ radius, y, angle, speed, bob: [height, rate] }: Orbit, t: number) =>
  around(angle + t * speed, radius, y + height * Math.sin(t * rate + angle));

const outward = V3();
/** Pushes a body away from the large diatom once it comes closer than `clearance`. */
export function keepClear(p: THREE.Vector3, v: THREE.Vector3, clearance: number, dt: number) {
  const d = p.length();
  if (d < clearance) v.addScaledVector(outward.copy(p).normalize(), dt * (clearance - d) * 1.5);
}
