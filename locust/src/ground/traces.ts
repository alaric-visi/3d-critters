/** What the locust leaves behind: footprints, and sand thrown up when it jumps and lands. */
import * as THREE from 'three';
import { uPixel, uTime } from '../scene';
import { TAU, makeRng } from '../utils';
import { trail, uHeading, uPlace } from './place';

const { rnd, rr } = makeRng(3141);

/** Turns a point beside the locust into one in the desert. */
function inDesert(x: number, z: number) {
  const [cos, sin] = [Math.cos(uHeading.value), Math.sin(uHeading.value)];
  return { x: x * cos + z * sin + uPlace.value.x, z: z * cos - x * sin + uPlace.value.y };
}

/* ---------- footprints ---------- */

const PRINTS = 150;
/** Seconds before the wind has filled one in. */
const PRINT_LIFE = 38;
const prints = new THREE.InstancedBufferGeometry();
prints.setAttribute('position', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).attributes.position);
prints.setIndex([0, 2, 1, 2, 3, 1]);
/** Position, heading and time made. */
const printAt = new THREE.InstancedBufferAttribute(new Float32Array(PRINTS * 4).fill(-1e4), 4).setUsage(THREE.DynamicDrawUsage);
const printSize = new THREE.InstancedBufferAttribute(new Float32Array(PRINTS), 1).setUsage(THREE.DynamicDrawUsage);
prints.setAttribute('aPrint', printAt);
prints.setAttribute('aSize', printSize);
const printMesh = new THREE.Mesh(
  prints,
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: { uTime },
    vertexShader: `
      attribute vec4 aPrint;
      attribute float aSize;
      uniform float uTime;
      varying vec2 vAt;
      varying float vFade;
      void main() {
        vAt = position.xz * 2.0;
        float age = uTime - aPrint.w;
        float c = cos(aPrint.z), s = sin(aPrint.z);
        vec2 spread = position.xz * vec2(0.13, 0.27) * aSize;
        vec4 view = modelViewMatrix * vec4(aPrint.x + spread.x * c + spread.y * s, 0.003, aPrint.y + spread.y * c - spread.x * s, 1.0);
        vFade = smoothstep(1.0, 0.35, age / ${PRINT_LIFE}.0) * smoothstep(13.0, 7.0, -view.z);
        gl_Position = projectionMatrix * view;
      }`,
    // A dent: dark inside, with a pale lip of pushed-up sand.
    fragmentShader: `
      varying vec2 vAt;
      varying float vFade;
      void main() {
        float r = length(vAt);
        float dent = smoothstep(0.62, 0.2, r);
        float lip = exp(-pow((r - 0.74) / 0.13, 2.0));
        gl_FragColor = vec4(mix(vec3(0.62, 0.45, 0.33), vec3(0.1, 0.06, 0.06), step(lip, dent)), vFade * max(0.42 * dent, 0.07 * lip));
      }`,
  }),
);
printMesh.frustumCulled = false;
printMesh.renderOrder = 55;
trail.add(printMesh);

let nextPrint = 0;
/** Marks where a foot came down, in the locust's own frame. */
export function leavePrint(foot: THREE.Vector3, size: number) {
  const { x, z } = inDesert(foot.x, foot.z);
  printAt.setXYZW(nextPrint, x, z, uHeading.value + Math.atan2(foot.x, 1.6) * 0.5, uTime.value);
  printSize.setX(nextPrint, size);
  nextPrint = (nextPrint + 1) % PRINTS;
  printAt.needsUpdate = printSize.needsUpdate = true;
}

/* ---------- kicked sand ---------- */

const GRAINS = 420;
const PUFFS = 26;
const FLECKS = GRAINS + PUFFS;
const flecks = new THREE.BufferGeometry();
const attribute = (name: string, size: number) => {
  const a = new THREE.BufferAttribute(new Float32Array(FLECKS * size), size).setUsage(THREE.DynamicDrawUsage);
  flecks.setAttribute(name, a);
  return a;
};
/** Where and when each started, and how it was thrown. */
const from = attribute('position', 3);
const thrown = attribute('aThrown', 3);
const born = attribute('aBorn', 1);
(born.array as Float32Array).fill(-1e4);
flecks.setAttribute('aPuff', new THREE.BufferAttribute(Float32Array.from({ length: FLECKS }, (_, i) => (i < GRAINS ? 0 : 1)), 1));
flecks.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: FLECKS }, rnd), 1));
const cloud = new THREE.Points(
  flecks,
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime, uPixel },
    vertexShader: `
      attribute vec3 aThrown;
      attribute float aBorn, aPuff, aSeed;
      uniform float uTime, uPixel;
      varying vec4 vTint;
      varying float vPuff;
      void main() {
        float age = uTime - aBorn;
        float life = mix(0.55 + 0.5 * aSeed, 1.1 + 0.7 * aSeed, aPuff);
        // Grains fly and fall; dust slows, spreads and hangs.
        float slowed = (1.0 - exp(-3.5 * age)) / 3.5;
        vec3 p = position + mix(aThrown * age - vec3(0.0, 4.9 * age * age, 0.0), aThrown * slowed, aPuff);
        p.y = max(p.y, 0.006);
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        float t = clamp(age / life, 0.0, 1.0);
        float size = mix(0.006 + 0.011 * aSeed, 0.09 + 0.5 * sqrt(t), aPuff);
        float shown = step(0.0, age) * step(age, life);
        vTint = vec4(mix(vec3(0.8, 0.58, 0.4), vec3(0.66, 0.47, 0.4), aPuff), shown * mix(1.0 - t * t, 0.2 * (1.0 - t) * smoothstep(0.0, 0.08, t), aPuff));
        vPuff = aPuff;
        gl_PointSize = shown * min(2.0 * size / (-view.z * uPixel), 260.0);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      varying vec4 vTint;
      varying float vPuff;
      void main() {
        if (vTint.a <= 0.0) discard;
        float r = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vTint.rgb, vTint.a * mix(smoothstep(1.0, 0.7, r), exp(-3.5 * r * r) * smoothstep(1.0, 0.7, r), vPuff));
      }`,
  }),
);
cloud.frustumCulled = false;
cloud.renderOrder = 105;
trail.add(cloud);

let nextGrain = 0;
let nextPuff = 0;
function throwFleck(i: number, x: number, z: number, speed: number, up: number, heading: number, now: number) {
  const spot = inDesert(x, z);
  const angle = heading + uHeading.value;
  from.setXYZ(i, spot.x, 0.01, spot.z);
  thrown.setXYZ(i, Math.sin(angle) * speed, up, Math.cos(angle) * speed);
  born.setX(i, now);
}
/** Throws sand from under a foot, mostly towards `heading` in the locust's own frame. */
export function kickSand(foot: THREE.Vector3, heading: number, strength: number) {
  const now = uTime.value;
  const near = () => rr(-0.07, 0.07);
  for (let k = 0; k < Math.round(100 * strength); k++) {
    throwFleck(nextGrain, foot.x + near(), foot.z + near(), rr(0.3, 3.2) * strength, rr(0.6, 3.4) * Math.sqrt(strength), heading + rr(-0.9, 0.9), now + rr(0, 0.05));
    nextGrain = (nextGrain + 1) % GRAINS;
  }
  for (let k = 0; k < Math.round(6 * strength); k++) {
    throwFleck(GRAINS + nextPuff, foot.x + near(), foot.z + near(), rr(0.2, 1.6), rr(0.1, 0.6), heading + rr(-TAU / 5, TAU / 5), now);
    nextPuff = (nextPuff + 1) % PUFFS;
  }
  [from, thrown, born].forEach((a) => (a.needsUpdate = true));
}
