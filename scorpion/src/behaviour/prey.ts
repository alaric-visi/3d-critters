/** The cricket's part in the story: it hops in, sings, is caught, eaten and dropped. */
import * as THREE from 'three';
import { CRICKET_Y, abdomen, cricket, poseCricket, showCricket } from '../cricket';
import { crumb, groundNormal, heightAt, nudgeFlakes, puff } from '../ground';
import { body } from '../scorpion';
import { V3, clamp, ease, lerp, makeRng, ramp, smooth } from '../utils';

const { rnd, rr } = makeRng(2468);

type PreyMode = 'gone' | 'crouch' | 'hop' | 'singing' | 'held' | 'falling' | 'husk';
export const prey = {
  mode: 'gone' as PreyMode,
  /** Seconds in this mode. */
  clock: 0,
  /** Where it is in the world. */
  at: V3(),
  heading: 0,
  /** 1 unhurt, 0 dead. */
  life: 1,
  /** 0 whole, 1 finished. */
  eaten: 0,
  /** Held at this place in the scorpion's body, and turned from how it was caught (0) to lying across the jaws (1). */
  grip: V3(),
  turned: 0,
};
const HOPS = 4;
const CROUCH = 0.35;
const FLIGHT = 0.48;
let path: THREE.Vector3[] = [];
let hop = 0;

function go(mode: PreyMode) {
  prey.mode = mode;
  prey.clock = 0;
}

/** Arrives in front of the scorpion, to one side. */
export function spawnPrey(near: { x: number; z: number; heading: number }, clear: (x: number, z: number) => boolean) {
  const side = rnd() < 0.5 ? 1 : -1;
  const angle = near.heading + side * rr(0.5, 1.1);
  const end = V3(near.x + Math.sin(angle) * 2.7, 0, near.z + Math.cos(angle) * 2.7);
  if (!clear(end.x, end.z) || Math.hypot(end.x, end.z) > 6.5) return;
  const from = angle + side * rr(0.6, 1.2);
  const start = V3(end.x + Math.sin(from) * 4.6, 0, end.z + Math.cos(from) * 4.6);
  path = Array.from({ length: HOPS + 1 }, (_, k) => {
    const p = V3().lerpVectors(start, end, k / HOPS);
    return p.setY(heightAt(p.x, p.z));
  });
  hop = 0;
  Object.assign(prey, { life: 1, eaten: 0 });
  showCricket(true);
  shrinkMeal();
  go('crouch');
}

const [normal, tilt, turn] = [V3(), new THREE.Quaternion(), new THREE.Quaternion()];
const UP = V3(0, 1, 0);
/** Stands or lies on the clay, `up` above it. */
function rest(up: number) {
  const { at } = prey;
  at.y = heightAt(at.x, at.z) + up;
  cricket.position.copy(at);
  tilt.setFromUnitVectors(UP, groundNormal(at.x, at.z, 0.14, normal));
  cricket.quaternion.copy(tilt.multiply(turn.setFromAxisAngle(UP, prey.heading)));
}

const land = (strength: number) => {
  puff(prey.at.clone().setY(heightAt(prey.at.x, prey.at.z)), strength);
  nudgeFlakes(prey.at.x, prey.at.z, 0.35, 0.8 * strength);
};

/* ---------- caught ---------- */

/** In front of the jaws, where the tail can reach over the head. */
const HOLD = V3(0, 0.34, 1.72);
const MOUTH = V3(0, 0.02, 1.52);
const LIFT_TIME = 0.8;
const caughtAt = V3();
const caughtTurn = new THREE.Quaternion();
const across = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2);
const [held, twist, wriggle] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Euler()];

export function seizePrey() {
  body.updateWorldMatrix(true, false);
  body.worldToLocal(prey.grip.copy(prey.at));
  caughtAt.copy(prey.grip);
  body.getWorldQuaternion(held).invert();
  caughtTurn.copy(held.multiply(cricket.quaternion));
  prey.turned = 0;
  land(0.9);
  go('held');
}
/** Follows the pincers. Call once the body has been posed. */
export function carryPrey(dt: number, t: number) {
  if (prey.mode !== 'held') return;
  const lifted = smooth(prey.clock / LIFT_TIME);
  prey.turned = lifted;
  if (prey.eaten > 0) prey.grip.lerp(MOUTH, ease(2.6, dt));
  else prey.grip.lerpVectors(caughtAt, HOLD, lifted);
  body.localToWorld(prey.at.copy(prey.grip));
  cricket.position.copy(prey.at);
  body.getWorldQuaternion(held);
  const wild = prey.life * 0.2;
  wriggle.set(wild * Math.sin(t * 11) + 0.3 * ramp(0, 0.2, prey.eaten), wild * 0.5 * Math.sin(t * 7), wild * Math.sin(t * 9));
  cricket.quaternion.copy(held).multiply(tilt.copy(caughtTurn).slerp(across, lifted)).multiply(twist.setFromEuler(wriggle));
  poseCricket(t, { kick: prey.life * (0.6 + 0.4 * Math.sin(t * 3)), jump: 0.3 });
}
const spot = V3();
export function eatPrey(share: number) {
  prey.eaten = Math.min(1, prey.eaten + share * 1.1);
  shrinkMeal();
  if (rnd() < share * 90) crumb(body.localToWorld(spot.set(rr(-0.1, 0.1), -0.02, 1.42)));
}
function shrinkMeal() {
  const { eaten } = prey;
  abdomen.scale.set(1 - 0.5 * eaten, 1 - 0.6 * eaten, 1 - 0.5 * eaten);
}
export const hurtPrey = (by: number) => (prey.life = Math.max(0, prey.life - by));
export const dropPrey = () => go('falling');

/* ---------- on its own ---------- */

const HUSK_Y = 0.055;
let fall = 0;
const MODES: Partial<Record<PreyMode, (dt: number, t: number) => void>> = {
  crouch(_dt, t) {
    prey.at.copy(path[hop]);
    prey.heading = Math.atan2(path[hop + 1].x - path[hop].x, path[hop + 1].z - path[hop].z);
    poseCricket(t, { jump: -0.12 * smooth(prey.clock / 0.3) });
    rest(CRICKET_Y - 0.025 * smooth(prey.clock / 0.3));
    if (prey.clock < CROUCH) return;
    land(0.5);
    go('hop');
  },
  hop(_dt, t) {
    const s = Math.min(1, prey.clock / FLIGHT);
    prey.at.lerpVectors(path[hop], path[hop + 1], s);
    prey.at.y += CRICKET_Y + 0.75 * Math.sin(Math.PI * s);
    cricket.position.copy(prey.at);
    cricket.rotation.set(-0.5 * Math.cos(Math.PI * s), prey.heading, 0, 'YXZ');
    // Legs flung back at take-off, then drawn in to land.
    poseCricket(t, { jump: ramp(0, 0.12, s) * (1 - ramp(0.5, 1, s)), flying: true });
    if (s < 1) return;
    land(0.6);
    hop++;
    if (hop < HOPS) return go('crouch');
    prey.heading += rr(-1.4, 1.4);
    go('singing');
  },
  singing(_dt, t) {
    poseCricket(t, { chirping: Math.sin(t * 1.3) > -0.2 });
    rest(CRICKET_Y);
  },
  falling(dt) {
    fall = prey.clock <= dt ? 0 : fall + 9 * dt;
    prey.at.y -= fall * dt;
    const floor = heightAt(prey.at.x, prey.at.z) + HUSK_Y;
    prey.at.y = Math.max(floor, prey.at.y);
    cricket.position.copy(prey.at);
    if (prey.at.y > floor) return;
    land(0.3);
    go('husk');
  },
  husk() {
    // Crumbles away before the next one comes.
    const gone = ramp(4, 6, prey.clock);
    cricket.position.y = prey.at.y - 0.12 * gone;
    abdomen.scale.setScalar(lerp(0.5, 0.2, gone));
    showCricket(gone < 1);
  },
};
export function tickPrey(dt: number, t: number) {
  prey.clock += clamp(dt, 0, 1);
  MODES[prey.mode]?.(dt, t);
}
