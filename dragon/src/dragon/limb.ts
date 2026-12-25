/** Limbs: a chain of frames laid along jointed bones, with the bends rounded off. */
import * as THREE from 'three';
import { clamp, V3 } from '../utils';
import { type Chain, setFrame } from './rig';

export interface Bones {
  /** Joints in order, both ends included. */
  points: THREE.Vector3[];
  /** Where each joint falls along the limb, 0..1. */
  knots: readonly number[];
  /** How much of the limb each bend is spread over, either side. */
  round: number;
}

function straight({ points, knots }: Bones, s: number, out: THREE.Vector3) {
  let i = 0;
  while (i < knots.length - 2 && s > knots[i + 1]) i++;
  return out.lerpVectors(points[i], points[i + 1], (s - knots[i]) / (knots[i + 1] - knots[i]));
}
const [before, after] = [V3(), V3()];
/** The point a fraction `s` of the way along. */
export function alongLimb(bones: Bones, s: number, out: THREE.Vector3) {
  const { points, knots, round } = bones;
  for (let i = 1; i < knots.length - 1; i++) {
    const q = (s - knots[i] + round) / (2 * round);
    if (q <= 0 || q >= 1) continue;
    straight(bones, knots[i] - round, before);
    straight(bones, knots[i] + round, after);
    return out
      .copy(before)
      .multiplyScalar((1 - q) ** 2)
      .addScaledVector(points[i], 2 * q * (1 - q))
      .addScaledVector(after, q * q);
  }
  return straight(bones, s, out);
}

const [at, back, fore, side, up] = [V3(), V3(), V3(), V3(), V3()];
export function poseLimb(chain: Chain, bones: Bones, upwards: THREE.Vector3) {
  const REACH = 0.01;
  for (let i = 0; i < chain.count; i++) {
    const s = i / (chain.count - 1);
    alongLimb(bones, s, at);
    alongLimb(bones, clamp(s - REACH, 0, 1), back);
    back.sub(alongLimb(bones, clamp(s + REACH, 0, 1), fore)).normalize();
    side.crossVectors(upwards, back).normalize();
    setFrame(chain.first + i, at, side, up.crossVectors(back, side));
  }
}
