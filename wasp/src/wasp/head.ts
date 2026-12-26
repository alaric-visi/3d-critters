/** HEAD: looks about, bends down to scrape, works its jaws, and keeps its feelers busy. */
import * as THREE from 'three';
import { heightAt } from '../fence/shape';
import { V3, bell, clamp, ease, lerp, makeRng, ramp } from '../utils';
import { FEELER, HEAD_AT, MOUTH, NECK, SIDES, SOCKET } from './anatomy';
import { body, intent, stroke } from './motion';
import { BONE, boneAt } from './rig';

const { rr } = makeRng(997);

/** Between the jaws, now. */
export const mouth = V3();
const head = { yaw: 0, pitch: 0, roll: 0, busy: 0 };
/** Where she is looking, and how long until she looks elsewhere. */
const glance = { yaw: 0, pitch: 0, roll: 0, left: 0 };
/** The neck's own small part in keeping her mouth on uneven wood. */
let nod = 0;
/** Strokes a second while scraping. */
const PACE = 1.55;

const step = new THREE.Matrix4();
const turn = new THREE.Euler(0, 0, 0, 'YXZ');
const at = V3();
/** Places a bone relative to another: moved, then turned. */
function hinge(bone: number, parent: number, socket: THREE.Vector3, pitch: number, yaw: number, roll = 0) {
  step.makeRotationFromEuler(turn.set(pitch, yaw, roll)).setPosition(socket);
  boneAt(bone).multiplyMatrices(boneAt(parent), step);
}

/** Advances the scraping stroke: a quick reach forward with the jaws open, then a slow bite and pull. */
export function moveStroke(dt: number) {
  const scraping = intent.work === 'scrape' && head.busy > 0.6;
  if (scraping || stroke.phase > 0.02) stroke.phase = (stroke.phase + dt * PACE) % 1;
  if (!scraping && stroke.phase < 0.05) stroke.phase = 0;
  const { phase } = stroke;
  stroke.pull = phase < 0.72 ? ramp(0.08, 0.72, phase) : 1 - ramp(0.72, 1, phase);
  stroke.biting = scraping && phase > 0.12 && phase < 0.7;
}

export function moveHead(dt: number, t: number) {
  const { work } = intent;
  const { weight } = body;
  const scraping = work === 'scrape';
  head.busy += ((work === 'none' ? 0 : weight) - head.busy) * ease(3.5, dt);
  glance.left -= dt;
  if (glance.left < 0) Object.assign(glance, { yaw: rr(-0.6, 0.6), pitch: rr(-0.12, 0.25), roll: rr(-0.2, 0.2), left: rr(0.5, 2) });

  const calm = 1 - head.busy;
  const wipe = work === 'groom' ? Math.sin(t * 3.4) : 0;
  const quick = ease(scraping ? 6 : 8, dt);
  head.yaw += (glance.yaw * calm * 0.8 + (scraping ? 0.13 * Math.sin(t * 0.9) : 0.12 * wipe) - head.yaw) * quick;
  head.roll += (glance.roll * calm + 0.24 * wipe * head.busy - head.roll) * quick;
  if (scraping) {
    // Her jaws lift a little for each reach forward, and wait above the wood until her head is down.
    const lifted = 0.05 * (1 - head.busy) + 0.012 * (1 - stroke.pull);
    stroke.gap = mouth.y - heightAt(mouth.x, mouth.z) - lifted;
    head.pitch += (0.12 - head.pitch) * ease(5, dt);
  } else {
    stroke.gap = 0;
    // In the air she holds her head level while her body tips.
    const level = (1 - weight) * 0.35;
    const wanted = { none: glance.pitch * calm + level, scrape: 0, knead: 0.34 + 0.05 * Math.sin(t * 7), groom: 0.42 + 0.06 * wipe }[work];
    head.pitch += (wanted - head.pitch) * ease(5, dt);
  }
  // Turns about her neck, not the middle of her head.
  step.makeRotationFromEuler(turn.set(head.pitch + 0.05 * stroke.pull, head.yaw, head.roll));
  at.copy(NECK).negate().applyMatrix4(step).add(HEAD_AT).add(NECK);
  // The neck stretches forward for each new bite.
  if (scraping) {
    at.z += 0.018 * head.busy * (1 - stroke.pull);
    nod += (clamp(nod - stroke.gap, -0.03, 0.03) - nod) * ease(14, dt);
  } else nod -= nod * ease(5, dt);
  at.y += nod;
  boneAt(BONE.head).multiplyMatrices(boneAt(BONE.thorax), step.setPosition(at));
  mouth.copy(MOUTH).applyMatrix4(boneAt(BONE.head));

  // The ball sits just behind the jaws, held by the forelegs when she turns it.
  const size = 0.001 + 0.062 * Math.sqrt(intent.pulp);
  hinge(BONE.pulp, BONE.head, at.set(0, -0.2 - 0.45 * size, 0.045 - 0.25 * size), work === 'knead' ? t * 2.6 : intent.pulp * 9, work === 'knead' ? Math.sin(t * 1.7) : 0.4);
  boneAt(BONE.pulp).scale(at.setScalar(size));
  SIDES.forEach((side, i) => moveSide(side, i, dt, t));
}

const TIPS = FEELER.length - 1;
const tip = V3();
/** How far each feeler is lifted to keep its tip out of the wood. */
const raised = [0, 0];
function moveSide(side: number, i: number, dt: number, t: number) {
  const { work } = intent;
  const place = (v: THREE.Vector3) => at.set(v.x * side, v.y, v.z);
  const { busy } = head;
  const resting = 0.05 + 0.03 * Math.sin(t * 0.9) + 0.1 * Math.sqrt(intent.pulp);
  const gape = work === 'scrape' ? lerp(resting, 0.62 * (1 - ramp(0.02, 0.3, stroke.phase)) + 0.62 * ramp(0.74, 0.96, stroke.phase) + 0.03, busy) : work === 'knead' ? 0.24 + 0.16 * Math.sin(t * 8.5) : resting;
  hinge(BONE.jaw(i), BONE.head, place(SOCKET.jaw), 0, 0, side * gape);
  const fidget = work === 'none' ? 0.25 : 1;
  hinge(BONE.palp(i), BONE.head, place(SOCKET.palp), 0.2 + 0.25 * fidget * Math.sin(t * 7.3 + i * 2.4), side * 0.2 * fidget * Math.sin(t * 5.1 + i), side * 0.2);

  // Feelers point ahead in flight, and tap the wood in turn when she stands. Cleaning draws one down at a time.
  const air = 1 - body.weight;
  const beat = (t * (work === 'scrape' ? 1.9 : 0.8) + i * 0.5) % 1;
  const tap = ramp(0.5, 0.72, beat) * ramp(1, 0.84, beat) * body.weight;
  const drawn = work === 'groom' ? busy * ramp(-0.1, 0.5, Math.sin(t * 1.7) * side) : 0;
  const search = 0.13 * Math.sin(t * 1.7 + i * 2.2) + 0.06 * Math.sin(t * 4.3 + i);
  const lift = lerp(-0.62 + 0.4 * busy + 0.1 * search, -0.5 - 0.05 * Math.sin(t * 11 + i), air);
  hinge(BONE.feeler(i, 0), BONE.head, place(SOCKET.feeler), lift + 0.75 * drawn - raised[i], side * (lerp(0.52, 0.42, air) + search * (1 - 0.5 * air) - 0.3 * drawn));
  for (let j = 1; j <= TIPS; j++) {
    // The elbow, then a curve that tightens towards the tip.
    const elbow = j === 1 ? lerp(0.95, 0.62, air) + 0.22 * tap : 0;
    const curl = 0.075 + 0.035 * j + 0.05 * tap - 0.05 * air + 0.12 * drawn;
    const quiver = 0.05 * Math.sin(t * 13 + j * 0.8 + i * 3) * bell(tap - 0.6, 0.5);
    const sway = 0.05 * Math.sin(t * 2.3 + j * 0.7 + i * 1.6);
    hinge(BONE.feeler(i, j), BONE.feeler(i, j - 1), at.set(0, 0, FEELER[j - 1]), elbow + curl + quiver, side * (0.05 + sway + (j === 1 ? 0.12 : 0)));
  }
  tip.set(0, 0, FEELER[TIPS]).applyMatrix4(boneAt(BONE.feeler(i, TIPS)));
  const sunk = heightAt(tip.x, tip.z) + 0.012 - tip.y;
  raised[i] = clamp(raised[i] + (sunk > 0 ? 18 * sunk : Math.max(9 * sunk, -raised[i]) * 0.3) * ease(25, dt), 0, 2);
}

/** Where a foreleg's foot goes when it is not walking: under the ball, or up to a feeler and down its length. */
export function handAt(side: number, t: number, out: THREE.Vector3) {
  if (intent.work === 'knead') {
    const spin = t * 5.2 + (side > 0 ? 0 : Math.PI);
    out.set(side * (0.055 + 0.012 * Math.cos(spin)), -0.27 + 0.03 * Math.sin(spin), 0.05 + 0.035 * Math.cos(spin));
  } else {
    const down = (t * 1.1 + (side > 0 ? 0 : 0.5)) % 1;
    out.set(side * lerp(0.15, 0.035, down), lerp(0.08, -0.26, down), lerp(0.2, 0.13, down));
  }
  return out.applyMatrix4(boneAt(BONE.head));
}
