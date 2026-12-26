/** Feeding: a leaf cell empties, and its chloroplasts stream up into the throat. Emptied cells refill once out of sight. */
import * as THREE from 'three';
import { cellAt, setContents, type CellId } from './leaf/cells';
import { REACH, heightAt } from './leaf/shape';
import { scene, uPixel } from './scene';
import { V3, makeRng } from './utils';
import { uScroll } from './world';

const { rnd, rr } = makeRng(9091);
const SECONDS_TO_EMPTY = 3.4;

interface Bite {
  cell: CellId;
  x: number;
  s: number;
  left: number;
}
const bites: Bite[] = [];
let current: Bite | null = null;

function bite({ x, z }: THREE.Vector3) {
  const s = z + uScroll.value;
  const made = { cell: cellAt(x, s), x, s, left: 1 };
  bites.push(made);
  return made;
}
/** Empties the cell under the mouth, piercing it first if need be. Carries on with that cell until `finish`. */
export function drain(dt: number, mouth: THREE.Vector3) {
  current ??= bite(mouth);
  current.left = Math.max(0, current.left - dt / SECONDS_TO_EMPTY);
  setContents(current.cell, current.left);
  if (current.left > 0.05 && rnd() < dt * 22) launch(current);
}
export const finish = () => (current = null);

function refill() {
  while (bites.length && uScroll.value - bites[0].s > REACH + 1) setContents(bites.shift()!.cell, 1);
}

/* ---------- chloroplasts on the move ---------- */

const COUNT = 48;
/** Stages a second: up to the lips is one, on to the throat is the second. */
const SPEED = 1.8;
const ARRIVED = 2;
const from = Array.from({ length: COUNT }, () => V3());
const progress = new Float32Array(COUNT).fill(ARRIVED);
const place = new THREE.BufferAttribute(new Float32Array(COUNT * 3).fill(-99), 3);
place.setUsage(THREE.DynamicDrawUsage);
let next = 0;

function launch({ x, s }: Bite) {
  const [px, ps] = [x + rr(-0.11, 0.11), s + rr(-0.2, 0.2)];
  from[next].set(px, heightAt(px, ps) + 0.02, ps);
  progress[next] = 0;
  next = (next + 1) % COUNT;
}

const stream = new THREE.Points(
  new THREE.BufferGeometry().setAttribute('position', place),
  new THREE.ShaderMaterial({
    uniforms: { uPixel },
    vertexShader: `
      uniform float uPixel;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = 0.05 / (uPixel * -view.z);
      }`,
    fragmentShader: `
      void main() {
        vec2 d = gl_PointCoord * 2.0 - 1.0;
        float r = dot(d, d);
        if (r > 1.0) discard;
        gl_FragColor = vec4(mix(vec3(0.5, 0.86, 0.32), vec3(0.12, 0.42, 0.1), r) * (0.75 + 0.35 * d.x * -d.y), 1.0);
      }`,
  }),
);
stream.frustumCulled = false;
scene.add(stream);

const point = V3();
/** First to the lips, then on up the gullet to the throat. */
export function moveMeal(dt: number, mouth: THREE.Vector3, throat: THREE.Vector3) {
  refill();
  for (let i = 0; i < COUNT; i++) {
    if (progress[i] >= ARRIVED) continue;
    progress[i] += dt * SPEED;
    const t = progress[i];
    if (t < 1) point.copy(from[i]).setZ(from[i].z - uScroll.value).lerp(mouth, t * t);
    else point.lerpVectors(mouth, throat, t - 1);
    if (t >= ARRIVED) point.setY(-99);
    place.setXYZ(i, point.x, point.y, point.z);
  }
  place.needsUpdate = true;
}
