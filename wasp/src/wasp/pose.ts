/**
 * POSE
 * Moves the thorax and abdomen. In the air she steers towards her goal, and leans the way she speeds up; on the wood the
 * same springs, much stiffer, hold her at standing height. The abdomen hangs from the waist and swings behind.
 */
import * as THREE from 'three';
import { heightAt } from '../fence/shape';
import { TAU, UP, V3, clamp, ease, lerp, ramp, reduceMotion } from '../utils';
import { uNose, uTail } from '../world';
import { ABDOMEN_Z, HEAD_AT, RINGS, RING_COUNT, WAIST, girth } from './anatomy';
import { body, intent, stroke } from './motion';
import { BONE, boneAt, ringPivot } from './rig';

/** Height of the middle of the thorax above the wood. */
const STAND = 0.41;
const [AIR, WOOD] = [{ pull: 10, drag: 5.4 }, { pull: 95, drag: 19 }];
const HARDEST = 13;

const [goal, way, forward, right, up, lean] = Array.from({ length: 6 }, () => V3());
const basis = new THREE.Matrix4();
const wanted = new THREE.Quaternion();
const tilt = new THREE.Quaternion();
const ONE = V3(1, 1, 1);
/** Eased, so that she does not rattle over the grain. */
let ground = 0;
let groundTilt = 0;
/** How much further her legs bend to bring her mouth to the wood. */
let dip = 0;

/** Turns the short way round. */
const towards = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function moveBody(dt: number, t: number) {
  const { at, velocity, acceleration } = body;
  const wood = heightAt(at.x, at.z);
  const touching = intent.perch && at.y - wood < STAND + 0.12;
  body.weight += ((touching ? 1 : 0) - body.weight) * ease(touching ? 7 : 16, dt);
  const { weight } = body;

  // Working, she lowers her front to bring her mouth to the wood.
  const bowed = weight * { none: 0, scrape: 1, knead: -0.15, groom: -0.3 }[intent.work];
  ground += (wood - ground) * ease(9, dt);
  dip = intent.work === 'scrape' ? clamp(dip + stroke.gap * ease(6, dt), -0.09, 0.1) : dip - dip * ease(4, dt);
  goal.copy(intent.goal);
  if (intent.perch) goal.y = ground + STAND - 0.075 * Math.max(0, bowed) - dip - 0.13 * intent.crouch + 0.004 * Math.sin(t * 2.1);
  else if (!reduceMotion) goal.add(way.set(Math.sin(t * 2.3) + 0.5 * Math.sin(t * 5.1), 0.7 * Math.sin(t * 3.1 + 1), Math.cos(t * 1.9)).multiplyScalar(0.035));

  const pull = lerp(AIR.pull, WOOD.pull, weight);
  const drag = lerp(AIR.drag, WOOD.drag, weight);
  way.subVectors(goal, at).multiplyScalar(pull).addScaledVector(velocity, -drag);
  if (weight < 0.5) way.clampLength(0, HARDEST);
  acceleration.lerp(way, ease(lerp(12, 60, weight), dt));
  velocity.addScaledVector(acceleration, dt);
  at.addScaledVector(velocity, dt);
  // Never through the wood.
  const floor = heightAt(at.x, at.z) + 0.24;
  if (Math.abs(at.x) < 1.5 && at.y < floor && at.y > floor - 0.5) {
    at.y = floor;
    velocity.y = Math.max(0, velocity.y);
  }

  const speed = Math.hypot(velocity.x, velocity.z);
  const heading = intent.heading ?? (speed > 0.35 ? Math.atan2(velocity.x, velocity.z) : body.yaw);
  const turning = towards(body.yaw, heading);
  const fastest = lerp(5, 1.1, weight) * dt;
  body.yaw += clamp(turning * ease(lerp(4.2, 3, weight), dt), -fastest, fastest);
  const [sin, cos] = [Math.sin(body.yaw), Math.cos(body.yaw)];

  // Lift points along her back, so to speed up she must lean.
  lean.copy(acceleration).multiplyScalar(0.05 * (1 - weight)).setY(0).clampLength(0, 0.6);
  up.copy(UP).add(lean);
  /** Height of the wood `out` to her left. */
  const beside = (out: number) => heightAt(at.x + cos * out, at.z - sin * out);
  const roll = Math.atan2(beside(0.7) - beside(-0.7), 1.4);
  groundTilt += (roll * weight - groundTilt) * ease(5, dt);
  forward.set(sin, 0, cos);
  right.crossVectors(up.normalize(), forward).normalize();
  forward.crossVectors(right, up);
  wanted.setFromRotationMatrix(basis.makeBasis(right, up, forward));
  // Hangs by her wings, nose up, and levels out with speed.
  const hover = -lerp(0.42, 0.12, ramp(0.4, 2.6, speed));
  const pitch = lerp(hover, -0.05 + 0.27 * bowed - 0.1 * intent.crouch + 0.03 * bowed * stroke.pull, weight);
  wanted.multiply(tilt.setFromAxisAngle(way.set(1, 0, 0), pitch));
  wanted.multiply(tilt.setFromAxisAngle(way.set(0, 0, 1), groundTilt - 0.35 * clamp(turning, -1, 1) * (1 - weight)));
  body.turn.slerp(wanted, ease(lerp(6.5, 8, weight), dt));

  // The whole body rocks back with each bite.
  const rock = bowed * 0.022 * stroke.pull;
  way.copy(at).addScaledVector(forward, -rock);
  // Beating wings make the thorax tremble.
  if (intent.buzz) way.y += 0.0022 * Math.sin(t * 97);
  boneAt(BONE.thorax).compose(way, body.turn, ONE);
  moveAbdomen(dt, t, bowed);
}

/* ---------- abdomen ---------- */

const swing = { droop: 0.4, speed: 0, side: 0, sideSpeed: 0, push: 0 };
const step = new THREE.Matrix4();
const bend = new THREE.Euler(0, 0, 0, 'YXZ');

function moveAbdomen(dt: number, t: number, bowed: number) {
  const { acceleration, velocity, weight } = body;
  const speed = Math.hypot(velocity.x, velocity.z);
  // Wasps pump air through the abdomen in bouts, harder after flying.
  const bout = 0.35 + 0.65 * ramp(-0.2, 0.5, Math.sin(t * 0.8));
  swing.push = bout * Math.sin(t * TAU * lerp(1.9, 1.25, weight));

  const rest = lerp(lerp(0.62, 0.28, ramp(0.4, 2.6, speed)), 0.02 + 0.2 * Math.max(0, bowed) - 0.12 * intent.crouch, weight);
  const pull = lerp(60, 110, weight);
  const drag = lerp(6, 16, weight);
  forward.set(Math.sin(body.yaw), 0, Math.cos(body.yaw));
  right.set(forward.z, 0, -forward.x);
  const [along, across] = [acceleration.dot(forward), acceleration.dot(right)];
  swing.speed += ((rest - swing.droop) * pull - swing.speed * drag + (1 - weight) * (0.9 * acceleration.y - 0.6 * along)) * dt;
  swing.droop = clamp(swing.droop + swing.speed * dt, -0.2, 1.05);
  swing.sideSpeed += (-swing.side * pull - swing.sideSpeed * drag + (1 - weight) * 1.4 * across) * dt;
  swing.side = clamp(swing.side + swing.sideSpeed * dt, -0.4, 0.4);

  // The waist takes much of the bend and the rings share the rest.
  let previous = BONE.thorax as number;
  for (let i = 0; i < RING_COUNT; i++) {
    const share = i === 0 ? 0.5 : 0.1;
    const breath = i === 0 ? 0 : swing.push;
    bend.set(-swing.droop * share - 0.008 * breath, swing.side * share + 0.01 * Math.sin(t * 1.3 - i * 0.6), 0);
    const from = i === 0 ? 0 : ringPivot(i - 1);
    // Rings slide in and out of one another as she breathes.
    way.set(0, i === 0 ? WAIST.y : 0, ringPivot(i) - from + 0.0065 * breath - 0.004);
    step.makeRotationFromEuler(bend).setPosition(way);
    boneAt(BONE.ring(i)).multiplyMatrices(boneAt(previous), step);
    previous = BONE.ring(i);
  }
  keepClear(dt);
  // For shading the wood below her.
  uNose.value.copy(HEAD_AT).applyMatrix4(boneAt(BONE.thorax));
  uTail.value.set(0, 0, ABDOMEN_Z - 0.8 - ringPivot(RING_COUNT - 1)).applyMatrix4(boneAt(BONE.ring(RING_COUNT - 1)));
}

/** Lifts the abdomen wherever it would sink into the wood. */
function keepClear(dt: number) {
  let sunk = 0;
  for (const i of [1, 3, RING_COUNT - 1]) {
    const { elements } = boneAt(BONE.ring(i));
    const [x, y, z] = [elements[12], elements[13], elements[14]];
    if (Math.abs(x) < 1.25 && y > -0.5) sunk = Math.max(sunk, heightAt(x, z) + 0.95 * girth(RINGS[i]) + 0.02 - y);
  }
  if (sunk <= 0) return;
  swing.droop -= sunk * 1.5 * ease(30, dt);
  swing.speed = Math.min(0, swing.speed);
}
