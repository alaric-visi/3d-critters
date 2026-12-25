/** Working out joint angles: limbs that bend at a knee, and a tail that curls until its sting is where it should be. */
import * as THREE from 'three';
import { STING_TIP, TAIL } from '../scorpion';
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

/* ---------- tail ---------- */

/** The tail curls in a plane: `z` forwards and `y` up from its root. Lengths of its links, and the sting in the last one's frame. */
const LINKS = [...TAIL.map((length) => ({ z: -length, y: 0 })), { z: STING_TIP.z, y: STING_TIP.y }];
const JOINTS = LINKS.length;
const LIMITS = { least: -0.45, most: 1.4 };

const at = LINKS.map(() => ({ z: 0, y: 0 }));
/** Follows the chain, noting each joint, to where the sting ends up. */
function trace(angles: readonly number[]) {
  let [z, y, turn] = [0, 0, 0];
  LINKS.forEach((link, i) => {
    Object.assign(at[i], { z, y });
    turn += angles[i];
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    z += link.y * sin + link.z * cos;
    y += link.y * cos - link.z * sin;
  });
  return { z, y };
}
/** Curls a tail from a rough pose until the sting is at `z`, `y`. Every joint gives a little, so the curve stays smooth. */
export function curlTo(z: number, y: number, rough: readonly number[]) {
  const angles = [...rough];
  for (let round = 0; round < 14; round++)
    for (let i = JOINTS - 1; i >= 0; i--) {
      const tip = trace(angles);
      const has = Math.atan2(tip.y - at[i].y, tip.z - at[i].z);
      const wants = Math.atan2(y - at[i].y, z - at[i].z);
      // Turning forwards over the back takes `z` towards `-y`, against the usual sense.
      const by = Math.atan2(Math.sin(has - wants), Math.cos(has - wants));
      angles[i] = clamp(angles[i] + 0.6 * by, LIMITS.least, LIMITS.most);
    }
  return angles;
}
