/** Trunk and head: how the row of nodes bends, breathes, reaches for the leaf and shrivels. */
import * as THREE from 'three';
import { heightAt, pitchBetween } from '../leaf/shape';
import { TAU, UP, V3, bell, clamp, ease, lerp, ramp } from '../utils';
import { uScroll, uShade } from '../world';
import { intent, uPump, uSlosh, uTone, uTun } from './motion';
import { LENGTH, NODES, SPACING, STYLET_BONE, THROAT_Z, bones, carried, nodeZ } from './rig';

type Vec3 = THREE.Vector3;

const STAND = 0.57;
/** A tun rests on its folded belly. */
const SIT = 0.42;
const MOST_DIP = 1.25;

/** Eased from frame to frame. */
const body = { pitch: 0, dip: 0, lookYaw: 0, lookPitch: 0, thrust: 0 };
const fluid = { at: V3(), speed: V3(), lastMiddle: V3(0, STAND, 0) };

/** What each leg is doing to the trunk: `lift` is 1 at the top of a step. */
export interface Load {
  z: number;
  side: number;
  lift: number;
}

const LIPS = V3(0, 0, LENGTH / 2);
const THROAT = V3(0, 0, THROAT_Z);
const MIDDLE = V3();
const [middle, moved] = [V3(), V3()];
export const mouth = V3();
export const throat = V3();

/** Slow, never-repeating wander between -1 and 1. */
const wander = (t: number, seed: number) => 0.5 * Math.sin(t * 0.53 + seed) + 0.3 * Math.sin(t * 1.17 + seed * 2.3) + 0.2 * Math.sin(t * 2.3 + seed * 4.1);

function easeBody(dt: number, t: number) {
  const { tun, graze } = intent;
  const s = uScroll.value;
  const awake = 1 - tun;
  body.pitch += (-pitchBetween(0, s - 0.8, s + 0.7) * awake - body.pitch) * ease(3, dt);
  // Lower the head until the mouth meets the leaf, rather than by a fixed amount.
  const gap = mouth.y - heightAt(mouth.x, mouth.z + s) - 0.012;
  body.dip = graze ? clamp(body.dip + clamp(gap, -0.2, 0.35) * 5 * dt, 0, MOST_DIP) : body.dip * (1 - ease(2.4, dt));
  const curious = awake * (graze ? 0.12 : 1);
  body.lookYaw += (0.5 * wander(t * 0.8, 1) * curious - body.lookYaw) * ease(3.5, dt);
  body.lookPitch += ((0.13 + 0.24 * wander(t * 0.9, 5)) * curious - body.lookPitch) * ease(3.5, dt);
  body.thrust += ((intent.pierce ? 0.085 + 0.02 * Math.sin(t * 12) : 0) - body.thrust) * ease(10, dt);
  uPump.value += ((intent.suck ? Math.max(0, Math.sin(t * 13)) : 0.25 * Math.max(0, Math.sin(t * 1.3)) ** 8) - uPump.value) * ease(25, dt);
  uTone.value = Math.sin(t * 1.1) * awake;
  uTun.value = tun;
  uShade.value.set(lerp(0.6, 0.66, tun), lerp(1.45, 0.8, tun), lerp(0.55, 0.8, tun));
}

interface Node {
  at: Vec3;
  /** Downwards, to the left, and leaning towards the left. */
  pitch: number;
  yaw: number;
  roll: number;
  sag: number;
  /** Length of the stretch of body around this node, and its thickness. */
  reach: number;
  girth: number;
}
const nodes: Node[] = Array.from({ length: NODES }, () => ({ at: V3(), pitch: 0, yaw: 0, roll: 0, sag: 0, reach: 0, girth: 1 }));

function bend(t: number, phase: number, loads: readonly Load[]) {
  const { tun } = intent;
  nodes.forEach((n, i) => {
    const u = i / (NODES - 1);
    const z = nodeZ(i);
    const front = ramp(0.52, 0.95, u);
    const ends = Math.max(ramp(0.8, 1, u), ramp(0.14, 0, u));
    const gait = clamp(intent.speed / 0.3, 0, 1) * (1 - tun);
    // Weight moves off a leg as it lifts, and that side sinks.
    let lean = 0;
    let sag = 0;
    for (const { z: at, side, lift } of loads) {
      const near = lift * bell(z - at, 0.42);
      lean += side * near;
      sag += near;
    }
    n.roll = -0.1 * lean;
    n.sag = 0.026 * sag;
    n.yaw = 0.07 * gait * Math.sin(phase * TAU + u * 5) + body.lookYaw * front + 0.03 * lean;
    n.pitch = body.pitch + (body.dip + body.lookPitch) * front + tun * 1.5 * (u - 0.5);
    // A squeeze runs forwards along the body; it thickens where it shortens.
    const wave = 0.055 * gait * Math.sin(phase * TAU * 2 - u * 7) + 0.03 * front * wander(t * 1.3, 9) * (1 - tun);
    n.reach = SPACING * (1 + wave) * lerp(1, 0.56, tun) * lerp(1, 0.5, tun * ends);
    n.girth = (1 - 0.6 * wave) * lerp(1, 1.04, tun) * lerp(1, 0.62, tun * ends);
  });
}

const forward = V3();
const side = V3();
const up = V3();
const heading = ({ pitch, yaw }: Node, out: Vec3) => out.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

/** Lays the nodes end to end, outwards from the middle. */
function layOut() {
  const middle = V3(0, heightAt(0, uScroll.value) + lerp(STAND, SIT, intent.tun), 0);
  const lay = (from: number, to: number, way: number) => {
    let last: Node | null = null;
    for (let i = from; i !== to; i += way) {
      const n = nodes[i];
      const step = ((last?.reach ?? 0) + n.reach) / 2;
      n.at.copy(last?.at ?? middle).addScaledVector(heading(n, forward), way * step);
      last = n;
    }
  };
  lay(NODES / 2, NODES, 1);
  lay(NODES / 2 - 1, -1, -1);
  nodes.forEach((n, i) => {
    heading(n, forward);
    side.crossVectors(UP, forward).normalize().applyAxisAngle(forward, n.roll);
    up.crossVectors(forward, side);
    bones[i].matrixWorld.makeBasis(side.multiplyScalar(n.girth), up.multiplyScalar(n.girth), forward).setPosition(n.at.x, n.at.y - n.sag, n.at.z);
  });
}

function slosh(dt: number) {
  carried(MIDDLE, middle);
  fluid.speed.addScaledVector(fluid.at, -60 * dt).multiplyScalar(Math.exp(-5 * dt)).addScaledVector(moved.subVectors(fluid.lastMiddle, middle), 3);
  fluid.lastMiddle.copy(middle);
  fluid.at.addScaledVector(fluid.speed, dt).clampLength(0, 0.05);
  fluid.at.toArray(uSlosh.value);
}

export function poseBody(dt: number, t: number, phase: number, loads: readonly Load[]) {
  easeBody(dt, t);
  bend(t, phase, loads);
  layOut();
  carried(LIPS, mouth);
  carried(THROAT, throat);
  const slide = bones[STYLET_BONE].matrixWorld.copy(bones[NODES - 1].matrixWorld);
  slide.multiply(new THREE.Matrix4().makeTranslation(0, 0, body.thrust));
  slosh(dt);
}
