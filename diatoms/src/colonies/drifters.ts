/** DRIFTERS: single cells and rigid colonies that tumble around the large diatom. */
import * as THREE from 'three';
import { addBody, embody, type Anatomy } from '../bodies';
import { anchorOf, currentAt, keepClear, type Orbit } from '../current';
import { TAU, V3, around, makeRng, times } from '../utils';
import { boatCell, joined, roundCell, star, triangleCell, zigzag } from './species';

const { rnd, rr } = makeRng(77);
const CLEARANCE = 3.2;

interface Drifter {
  body: THREE.Group;
  v: THREE.Vector3;
  spin: THREE.Vector3;
  orbit: Orbit;
}
export const drifters: Drifter[] = [];

interface Spread {
  /** Nearest and farthest orbit. */
  radius: readonly [number, number];
  /** Farthest above or below the middle. */
  height: number;
}

function addDrifter(anatomy: Anatomy, { radius: [near, far], height }: Spread) {
  const [radius, y, angle] = [rr(near, far), rr(-height, height), rnd() * TAU];
  const body = addBody(around(angle, radius, y));
  embody(anatomy, body);
  drifters.push({
    body,
    v: V3(),
    spin: V3(rr(-0.3, 0.3), rr(-0.3, 0.3), rr(-0.3, 0.3)),
    orbit: { radius, y, angle, speed: rr(0.015, 0.04) * (rnd() < 0.5 ? 1 : -1), bob: [0.8, 0.1] },
  });
}

/** One anatomy given a hue and a starting tilt. */
const tilted = (part: Anatomy, hue: number) =>
  joined([{ part, hue, at: new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rr(0, 3), 0, rr(0, 3))) }]);

const COLONIES: Spread = { radius: [6, 9], height: 3 };
const CELLS: Spread = { radius: [4, 10], height: 4 };
const BOATS: Spread = { radius: [4, 11], height: 4 };
times(3, () => addDrifter(star(8, rnd()), COLONIES));
times(2, () => addDrifter(zigzag(7, rnd()), COLONIES));
times(7, () => addDrifter(tilted(roundCell(rr(0.35, 0.6), rr(0.2, 0.32)), rnd()), CELLS));
times(5, () => addDrifter(triangleCell(rr(0.34, 0.55), rnd()), CELLS));
times(8, () => addDrifter(tilted(boatCell(rr(0.6, 1.1), rr(0.16, 0.25)), rnd()), BOATS));

const flow = V3();
const pull = V3();

export function updateDrifters(dt: number, t: number) {
  drifters.forEach(({ body: { position: p, rotation }, v, spin, orbit }) => {
    v.addScaledVector(currentAt(p, t, flow).sub(v), dt * 1.2).addScaledVector(pull.subVectors(anchorOf(orbit, t), p), dt * 0.1);
    keepClear(p, v, CLEARANCE, dt);
    p.addScaledVector(v, dt);
    rotation.x += spin.x * dt;
    rotation.y += spin.y * dt;
    rotation.z += spin.z * dt;
  });
}
