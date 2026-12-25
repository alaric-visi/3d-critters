/**
 * BEHAVIOUR
 * Walk out to the leaf tip, grip it and haul the leaf into a roll with alternating front-leg strokes (the roll
 * only turns while a foot is pulling), raise the neck in display, snip the cradle free, wait for the leaf to
 * regrow, and repeat.
 */
import * as THREE from 'three';
import { orient } from './geometry';
import { LEAF, leafHalf, leafY } from './plant/blade';
import { cradle, drawLeaves, shade, workLeaf } from './plant/leaves';
import { UP, V3, clamp, ease, lerp, makeRng, smooth } from './utils';
import { elytra } from './weevil/elytra';
import { antennae, head, jaws } from './weevil/head';
import { PULL, legs, type Leg } from './weevil/legs';
import { NECK, lowerNeck, upperNeck } from './weevil/neck';
import { BODY_Y, body, weevil } from './weevil/rig';

type Vec3 = THREE.Vector3;
const { rr } = makeRng(8080);

/** How much of the leaf goes into a cradle. */
const FULL_ROLL = 2.45;
/** Speed of the roll while a foot pulls. */
const ROLL_SPEED = 0.17;
/** How far behind the leaf's working edge the body stands. */
const REACH = 0.74;
/** Feet grip just off the roll's surface. */
const GRIP_RADIUS = LEAF.R0 + 0.025;

const frontLegs = legs.filter((leg) => leg.front);

/** Everything that changes from one frame to the next, apart from the legs' own state. */
const now = {
  /** Position of the body along the leaf. */
  z: 0.9,
  length: LEAF.L,
  rolled: 0,
  rollRate: 0,
  /** Fades after a foot lands on the roll; the head dips with it. */
  press: 0,
  /** Fades as the wing cases flick open and shut. */
  flick: 0,
  flicked: false,
};
/** Where the head is heading, and what it is looking at. */
const headTo = V3();
const lookAt = V3();
/** Where the flat leaf meets the roll, or the leaf's tip when nothing is rolled. */
const edge = () => now.length - now.rolled;

/* ---------- what it is doing ---------- */

type Mode = 'walk' | 'roll' | 'display' | 'snip' | 'regrow';
let mode: Mode = 'walk';
let age = 0;
function go(next: Mode) {
  mode = next;
  age = 0;
}
const lookAhead = (x: number, y: number) => lookAt.copy(headTo).add(scratch.set(x, y, 0.6));

const scratch = V3();
const MODES: Record<Mode, (dt: number, t: number) => void> = {
  walk(dt, t) {
    const goal = now.length - REACH;
    now.z += Math.sign(goal - now.z) * Math.min(Math.abs(goal - now.z), dt * 0.32);
    headTo.set(0.12 * Math.sin(t * 0.8), 0.95 + 0.06 * Math.sin(t * 2), now.z + 0.95);
    lookAt.set(0, 0, now.z + 2.2);
    workLeaf.fresh = Math.max(0, workLeaf.fresh - dt / 7);
    if (Math.abs(goal - now.z) >= 0.005) return;
    go('roll');
    // Out of step, so that one foot can pull while the other reaches.
    frontLegs.forEach((leg, i) => {
      leg.angle = i ? PULL.from : (PULL.from + PULL.to) / 2;
      leg.reach = null;
    });
  },

  roll(dt, t) {
    const pulling = frontLegs.filter((leg) => leg.grip >= 0.95 && haul(leg, dt)).length > 0;
    const speed = pulling && now.rolled < FULL_ROLL ? ROLL_SPEED : 0;
    now.rollRate += (speed - now.rollRate) * ease(8, dt);
    now.rolled = Math.min(FULL_ROLL, now.rolled + now.rollRate * dt);
    now.z += (edge() - REACH - now.z) * ease(6, dt);
    now.press *= Math.exp(-dt * 3);
    headTo.set(0.06 * Math.sin(t * 0.9), 2 * LEAF.R0 + 0.3 - 0.1 * now.press, edge() + 0.2 + 0.04 * Math.sin(t * 1.3));
    lookAt.set(0, 2 * LEAF.R0 - 0.05, edge() - 0.02);
    if (now.rolled < FULL_ROLL || now.rollRate >= 0.01) return;
    go('display');
    now.flicked = false;
  },

  display(_dt, t) {
    headTo.set(0.25 * Math.sin(t * 0.6), 1.25 + 0.12 * Math.sin(t * 1.9), now.z + 0.75 + 0.1 * Math.sin(t * 0.8));
    lookAhead(Math.sin(t * 0.5) * 0.6, -0.15);
    if (age > 1.5 && !now.flicked) {
      now.flick = 1;
      now.flicked = true;
    }
    if (age >= 6) go('snip');
  },

  snip(_dt, t) {
    const seam = edge() - LEAF.R0;
    headTo.set(0.06 * Math.sin(t * 6), 0.16, seam - 0.1);
    lookAt.set(0, 0.02, seam + 0.05);
    if (age >= 1.4 && now.rolled > 0) cutFree();
    if (age >= 2.2) go('regrow');
  },

  regrow(dt, t) {
    now.length = Math.min(LEAF.L, now.length + (dt * FULL_ROLL) / 4);
    headTo.set(0.2 * Math.sin(t * 0.7), 1.1 + 0.08 * Math.sin(t * 2.2), now.z + 0.85);
    lookAhead(Math.sin(t * 0.4) * 0.5, -0.2);
    if (age < 4.5) return;
    now.length = LEAF.L;
    go('walk');
  },
};

/** One front foot's cycle: ride the roll as it turns, then reach back over the top. True while pulling. */
function haul(leg: Leg, dt: number) {
  if (leg.reach === null) {
    leg.angle += (now.rollRate / LEAF.R0) * dt;
    if (leg.angle >= PULL.to) {
      leg.reach = 0;
      leg.reachFrom = leg.angle;
    }
    return true;
  }
  leg.reach += dt / 0.45;
  if (leg.reach >= 1) {
    leg.reach = null;
    leg.angle = PULL.from;
    now.press = 1;
  }
  return false;
}

/* ---------- the cut cradle ---------- */

const CRADLE_LIFE = 3.5;
const falling = { life: 0, velocity: V3(), spin: V3(), offset: V3(), pivot: V3() };
/** Beyond this, the working leaf is new growth. */
let cutAt = LEAF.L;

function cutFree() {
  cutAt = edge();
  cradle.shape.become(cutAt, now.length, now.rolled, LEAF.L);
  cradle.fresh = workLeaf.fresh;
  cradle.frame.rotation.set(0, 0, 0);
  falling.life = CRADLE_LIFE;
  falling.velocity.set(rr(-0.3, 0.3), 0.3, 0.4);
  falling.spin.set(rr(-1, 1), 0, rr(-1, 1));
  falling.offset.set(0, 0, 0);
  falling.pivot.set(0, LEAF.R0, cutAt);
  now.length = cutAt;
  now.rolled = 0;
  workLeaf.fresh = 1;
}

/** Tumbles about its own middle and fades away. */
function dropCradle(dt: number) {
  const { frame } = cradle;
  frame.visible = falling.life > 0;
  if (!frame.visible) return;
  falling.life -= dt;
  falling.velocity.y -= 3 * dt;
  falling.offset.addScaledVector(falling.velocity, dt);
  frame.rotation.x += falling.spin.x * dt;
  frame.rotation.z += falling.spin.z * dt;
  frame.position.copy(falling.pivot).applyEuler(frame.rotation).negate().add(falling.pivot).add(falling.offset);
  cradle.solid = clamp(falling.life / 1.5, 0, 1);
}

/* ---------- feet ---------- */

/** Where a foot would rest if the body stood still. */
function restingPlace(leg: Leg, out: Vec3) {
  body.localToWorld(out.copy(leg.home));
  out.y = leafY(out.x);
  return out;
}
const rest = V3();

/** Ground feet stay planted, and step when they drift too far from home. */
function stepFoot(leg: Leg, dt: number) {
  if (leg.front) {
    leg.grip += ((mode === 'roll' ? 1 : 0) - leg.grip) * ease(5, dt);
    if (leg.grip > 0.01) {
      restingPlace(leg, leg.toe);
      leg.step = null;
      return;
    }
  }
  if (leg.step === null) {
    restingPlace(leg, rest);
    const othersStepping = legs.some((other) => other.step !== null && other.tripod !== leg.tripod && !other.front);
    if (othersStepping || leg.toe.distanceTo(rest) <= 0.08) return;
    leg.step = 0;
    leg.lift.copy(leg.toe);
    leg.target.copy(rest);
    leg.target.z += Math.sign(rest.z - leg.toe.z) * 0.03;
    return;
  }
  leg.step += dt / 0.22;
  const s = smooth(leg.step);
  leg.toe.lerpVectors(leg.lift, leg.target, s);
  const ground = leafY(leg.toe.x);
  leg.toe.y = lerp(leg.lift.y, ground, s) + Math.sin(Math.PI * Math.min(1, leg.step)) * 0.07;
  if (leg.step < 1) return;
  leg.step = null;
  leg.toe.y = ground;
}

const onRoll = V3();
/** Where the foot is in the world, blending from the leaf to its grip on the roll. */
function footAt(leg: Leg, out: Vec3) {
  out.copy(leg.toe);
  if (!leg.front || leg.grip <= 0.01) return out;
  const s = smooth(leg.reach ?? 0);
  const reaching = leg.reach !== null;
  const angle = reaching ? lerp(leg.reachFrom, PULL.from, s) : leg.angle;
  const radius = GRIP_RADIUS + (reaching ? 0.14 * Math.sin(Math.PI * s) : 0);
  const apart = clamp(leafHalf(Math.min(LEAF.L - 0.05, edge() + 0.25)) * 0.75, 0.12, 0.26);
  onRoll.set(leg.side * apart, LEAF.R0 + radius * Math.cos(angle), edge() - radius * Math.sin(angle));
  const hold = smooth(leg.grip);
  out.lerp(onRoll, hold);
  if (leg.grip < 0.98) out.y += Math.sin(Math.PI * hold) * 0.12;
  return out;
}

/* ---------- posing ---------- */

const reachDir = V3();
const bendDir = V3();
/** Two rods from `root` towards `target`, bending towards `bend`. Fills in the joint and the end; returns the bend's direction. */
function twoBones(root: Vec3, target: Vec3, first: number, second: number, bend: Vec3, joint: Vec3, end: Vec3) {
  reachDir.subVectors(target, root);
  const reach = clamp(reachDir.length(), Math.abs(first - second) + 0.01, (first + second) * 0.995);
  reachDir.normalize();
  bendDir.copy(bend).addScaledVector(reachDir, -bend.dot(reachDir)).normalize();
  const angle = Math.acos(clamp((first * first + reach * reach - second * second) / (2 * first * reach), -1, 1));
  joint.copy(root).addScaledVector(reachDir, first * Math.cos(angle)).addScaledVector(bendDir, first * Math.sin(angle));
  end.copy(root).addScaledVector(reachDir, reach);
  return bendDir;
}

const toe = V3();
const ankle = V3();
const knee = V3();
const outward = V3();
const KNEES = { [-1]: V3(-0.5, 1, 0), [1]: V3(0.5, 1, 0) };
function poseLeg(leg: Leg, i: number) {
  const { thigh, shin, foot } = leg.plan;
  footAt(leg, toe);
  shade.uFeet.value[i].copy(toe);
  body.worldToLocal(toe);
  outward.set(toe.x - leg.socket.x, 0, toe.z - leg.socket.z).normalize();
  const heel = scratch.copy(toe).addScaledVector(outward, -foot * 0.85);
  heel.y += foot * 0.45;
  // If the leg cannot reach, the whole foot moves with the ankle.
  toe.sub(heel);
  const bend = twoBones(leg.socket, heel, thigh, shin, KNEES[leg.side as -1 | 1], knee, ankle);
  orient(leg.femur, leg.socket, knee, bend);
  orient(leg.tibia, knee, ankle, bend);
  orient(leg.tarsus, ankle, toe.add(ankle), UP);
}

const goal = V3();
const throat = V3();
const nape = V3();
const NECK_BEND = V3(0, 1, -0.15);
const facing = { x: V3(), y: V3(), z: V3(), basis: new THREE.Matrix4(), turn: new THREE.Quaternion() };
/** Reaches the head towards its goal, and turns it to what it is working on. */
function poseNeck(dt: number) {
  const bend = twoBones(NECK.root, body.worldToLocal(goal.copy(headTo)), NECK.lower, NECK.upper, NECK_BEND, throat, nape);
  orient(lowerNeck, NECK.root, throat, bend);
  orient(upperNeck, throat, nape, bend);
  const { x, y, z, basis, turn } = facing;
  z.subVectors(body.worldToLocal(goal.copy(lookAt)), nape).normalize();
  x.crossVectors(UP, z).normalize();
  y.crossVectors(z, x);
  head.position.copy(nape);
  head.quaternion.slerp(turn.setFromRotationMatrix(basis.makeBasis(x, y, z)), ease(6, dt));
}

/** Leans back into each pull, and sways and bobs otherwise. */
function poseBody(dt: number, t: number, moving: boolean) {
  now.flick = Math.max(0, now.flick - dt * 1.2);
  const pop = now.flick > 0 ? Math.sin((1 - now.flick) * Math.PI) : 0;
  elytra.forEach(({ hinge, side }) => hinge.rotation.set(-pop * 0.18, 0, side * pop * 0.12));
  const pull = mode === 'roll' ? now.rollRate / ROLL_SPEED : 0;
  body.position.y = BODY_Y + (moving ? 0.01 * Math.sin(t * 9) : 0) + 0.006 * Math.sin(t * 1.1) - 0.02 * pull;
  body.rotation.z = (moving ? 0.02 * Math.sin(t * 5) : 0) + 0.01 * Math.sin(t * 0.7) + 0.02 * pull * Math.sin(t * 1.6);
  body.rotation.x = -0.06 * pull + (mode === 'snip' ? 0.06 : -0.02);
}

function poseMouthAndAntennae(t: number) {
  const chewing = mode === 'snip' || (mode === 'roll' && now.press > 0.3);
  const chew = chewing ? Math.max(0, Math.sin(t * 9)) : 0;
  jaws.forEach(({ hinge, side }) => (hinge.rotation.y = side * 0.4 * chew));
  antennae.forEach(({ scape, whip, side }, i) => {
    scape.rotation.x = -0.5 + 0.2 * Math.sin(t * 3.1 + i);
    scape.rotation.y = side * (0.7 + 0.15 * Math.sin(t * 2.3 + i * 2));
    whip.rotation.x = 0.9 + 0.25 * Math.sin(t * 2.7 + i);
  });
}

/* ---------- each frame ---------- */

weevil.position.z = now.z;
weevil.updateMatrixWorld(true);
legs.forEach((leg) => restingPlace(leg, leg.toe));

export function update(dt: number, t: number) {
  age += dt;
  MODES[mode](dt, t);
  workLeaf.shape.become(0, now.length, now.rolled, cutAt);
  dropCradle(dt);
  drawLeaves();

  const moving = Math.abs(now.z - weevil.position.z) > dt * 0.02;
  weevil.position.z = now.z;
  weevil.updateMatrixWorld(true);
  shade.uBody.value.set(0, 0.14, now.z - 0.22);
  legs.forEach((leg) => stepFoot(leg, dt));
  legs.forEach(poseLeg);
  poseNeck(dt);
  poseBody(dt, t, moving);
  poseMouthAndAntennae(t);
}

const animal = V3();
const face = V3();
/** What the camera should follow, from afar and close up. */
export const focus = () => ({ animal: animal.set(0, 0.45, now.z + 0.7), face: head.getWorldPosition(face) });
