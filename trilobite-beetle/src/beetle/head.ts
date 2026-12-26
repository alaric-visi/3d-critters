/** HEAD: comes out on its neck to look, feel and eat, and slips back under the hood when she hides. */
import * as THREE from 'three';
import { heightAt } from '../log/shape';
import { TAU, V3, clamp, ease, lerp, makeRng, ramp } from '../utils';
import { uScroll } from '../world';
import { FEELER, HEAD_Z, NECK_REACH, SEGMENTS, SIDES } from './anatomy';
import { MOUTH, SOCKET } from './limbs';
import { intent } from './motion';
import { BONE, boneAt } from './rig';

const { rr } = makeRng(997);

/** Where the mouth is now. */
export const mouth = V3();
const head = { out: 0.3, yaw: 0, pitch: 0.1 };
export const lookYaw = () => head.yaw;
/** Where she is looking, and how long until she looks elsewhere. */
const glance = { yaw: 0, pitch: 0, left: 0 };

const step = new THREE.Matrix4();
const turn = new THREE.Euler(0, 0, 0, 'YXZ');
/** Places a bone relative to another: moved, then turned. */
function hinge(bone: number, parent: number, at: THREE.Vector3, pitch: number, yaw: number) {
  step.makeRotationFromEuler(turn.set(pitch, yaw, 0)).setPosition(at);
  boneAt(bone).multiplyMatrices(boneAt(parent), step);
}

const socket = V3();
export function poseHead(dt: number, t: number) {
  const { graze } = intent;
  glance.left -= dt;
  if (glance.left < 0) Object.assign(glance, { yaw: rr(-0.55, 0.55), pitch: rr(-0.18, 0.22), left: rr(0.7, 2.6) });

  head.out += (intent.peek - head.out) * ease(intent.clamp ? 11 : 2, dt);
  const free = ramp(0.2, 0.7, head.out);
  const wantYaw = graze ? 0.42 * Math.sin(t * 0.95) + 0.1 * Math.sin(t * 2.3) : glance.yaw * free;
  head.yaw += (wantYaw - head.yaw) * ease(graze ? 5 : 4, dt);
  if (graze) {
    // Bends until the mouth meets the bark, wherever that is.
    const gap = mouth.y - heightAt(mouth.x, mouth.z + uScroll.value) - 0.034 - 0.014 * Math.sin(t * TAU * 1.1);
    head.pitch = clamp(head.pitch + clamp(gap * 6, -0.5, 0.5) * ease(6, dt), -0.2, 1.25);
  } else head.pitch += (glance.pitch * free + 0.08 - head.pitch) * ease(4, dt);

  const bob = 0.012 * Math.sin(t * 2.1) * free;
  hinge(BONE.head, 0, socket.set(0, 0.02 - 0.035 * head.out, HEAD_Z - SEGMENTS[0].z + NECK_REACH * head.out + bob), head.pitch, head.yaw);
  mouth.copy(MOUTH).applyMatrix4(boneAt(BONE.head));
  SIDES.forEach((side, i) => poseSide(side, i, t));
}

/** Feelers sweep about and dip in turn to tap the bark. */
function poseSide(side: number, i: number, t: number) {
  const { graze } = intent;
  const at = (v: THREE.Vector3) => socket.set(v.x * side, v.y, v.z);
  const chew = graze ? 0.5 + 0.5 * Math.sin(t * TAU * 1.7) : 0.12 + 0.08 * Math.sin(t * 0.9);
  hinge(BONE.jaw(i), BONE.head, at(SOCKET.jaw), 0.15, side * 0.55 * chew);
  const fidget = graze ? 1 : 0.35;
  hinge(BONE.palp(i), BONE.head, at(SOCKET.palp), 0.25 * fidget * Math.sin(t * 7.3 + i * 2.4), side * 0.2 * fidget * Math.sin(t * 5.1 + i));

  const beat = t * 0.62 + i * 0.5;
  const tap = ramp(0.55, 0.75, beat % 1) * ramp(1, 0.85, beat % 1);
  const hidden = ramp(0.25, 0.02, head.out);
  const yaw = lerp(0.55 + 0.28 * Math.sin(t * 1.7 + i * 2.2) + 0.12 * Math.sin(t * 4.1 + i), 1.5, hidden);
  const droop = graze ? -0.25 : 0.5 * tap - 0.12;
  hinge(BONE.feeler(i, 0), BONE.head, at(SOCKET.feeler), droop - head.pitch * 0.5, side * yaw);
  for (let j = 1; j < FEELER.length; j++) {
    const quiver = 0.09 * Math.sin(t * 9 + j + i * 3) * tap;
    hinge(BONE.feeler(i, j), BONE.feeler(i, j - 1), socket.set(0, 0, FEELER[j - 1]), 0.1 + 0.28 * tap + quiver, side * (-0.12 + 0.14 * Math.sin(t * 2.3 + j + i * 1.6)));
  }
}
