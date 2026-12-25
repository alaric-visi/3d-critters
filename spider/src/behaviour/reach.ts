/** Bending limbs so that they end where they should. */
import * as THREE from 'three';
import { V3, clamp } from '../utils';

const [along, side] = [V3(), V3()];
/**
 * Puts a knee between `root` and `end`, on the side `bend` points to. If they are too far apart, `end` is brought closer.
 */
export function bendKnee(root: THREE.Vector3, end: THREE.Vector3, upper: number, lower: number, bend: THREE.Vector3, knee: THREE.Vector3) {
  along.subVectors(end, root);
  const far = clamp(along.length(), Math.abs(upper - lower) + 0.01, (upper + lower) * 0.998);
  along.normalize();
  side.copy(bend).addScaledVector(along, -bend.dot(along)).normalize();
  const cos = clamp((upper * upper + far * far - lower * lower) / (2 * upper * far), -1, 1);
  knee.copy(root).addScaledVector(along, upper * cos).addScaledVector(side, upper * Math.sqrt(1 - cos * cos));
  end.copy(root).addScaledVector(along, far);
}
