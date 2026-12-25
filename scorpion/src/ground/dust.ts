/** Dust thrown up by feet, and crumbs that fall while feeding. The graphics chip moves every one from the moment it is thrown. */
import * as THREE from 'three';
import { scene, uPixel, uTime } from '../scene';
import { TAU, makeRng } from '../utils';
import { heightAt } from './clay';

const { rnd, rr } = makeRng(3141);

const CRUMBS = 260;
const PUFFS = 90;
const COUNT = CRUMBS + PUFFS;
const flecks = new THREE.BufferGeometry();
const attribute = (name: string, size: number) => {
  const a = new THREE.BufferAttribute(new Float32Array(COUNT * size), size).setUsage(THREE.DynamicDrawUsage);
  flecks.setAttribute(name, a);
  return a;
};
/** Where and when each started, how it was thrown, and the height it lands at. */
const from = attribute('position', 3);
const thrown = attribute('aThrown', 3);
const born = attribute('aBorn', 1);
const floor = attribute('aFloor', 1);
/** Colour of a crumb: 0 clay, 1 cricket. */
const kind = attribute('aKind', 1);
(born.array as Float32Array).fill(-1e4);
flecks.setAttribute('aPuff', new THREE.BufferAttribute(Float32Array.from({ length: COUNT }, (_, i) => (i < CRUMBS ? 0 : 1)), 1));
flecks.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: COUNT }, rnd), 1));
const cloud = new THREE.Points(
  flecks,
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime, uPixel },
    vertexShader: `
      attribute vec3 aThrown;
      attribute float aBorn, aPuff, aSeed, aFloor, aKind;
      uniform float uTime, uPixel;
      varying vec4 vTint;
      varying float vPuff;
      void main() {
        float age = uTime - aBorn;
        float life = mix(1.6 + 1.6 * aSeed, 0.9 + 0.8 * aSeed, aPuff);
        // Crumbs fly and fall; dust slows, spreads and hangs.
        float slowed = (1.0 - exp(-3.0 * age)) / 3.0;
        vec3 p = position + mix(aThrown * age - vec3(0.0, 2.6 * age * age, 0.0), aThrown * slowed, aPuff);
        p.y = max(p.y, aFloor + 0.005);
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        float t = clamp(age / life, 0.0, 1.0);
        float size = mix(0.005 + 0.008 * aSeed, 0.05 + 0.3 * sqrt(t), aPuff);
        float shown = step(0.0, age) * step(age, life);
        vec3 dirt = mix(vec3(0.42, 0.36, 0.34), vec3(0.3, 0.2, 0.12), aKind);
        vTint = vec4(mix(dirt, vec3(0.46, 0.43, 0.48), aPuff), shown * mix(1.0 - t * t, 0.24 * (1.0 - t) * smoothstep(0.0, 0.08, t), aPuff));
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
scene.add(cloud);

let nextCrumb = 0;
let nextPuff = 0;
function launch(i: number, at: THREE.Vector3, speed: number, up: number, cricket: boolean) {
  const angle = rnd() * TAU;
  from.setXYZ(i, at.x + rr(-0.03, 0.03), at.y, at.z + rr(-0.03, 0.03));
  thrown.setXYZ(i, Math.sin(angle) * speed, up, Math.cos(angle) * speed);
  born.setX(i, uTime.value);
  floor.setX(i, heightAt(at.x, at.z));
  kind.setX(i, cricket ? 1 : 0);
  [from, thrown, born, floor, kind].forEach((a) => (a.needsUpdate = true));
}
function throwCrumb(at: THREE.Vector3, speed: number, up: number, cricket: boolean) {
  launch(nextCrumb, at, speed, up, cricket);
  nextCrumb = (nextCrumb + 1) % CRUMBS;
}
/** Dust and a few grains from the ground at `at`. Strength 1 is a landing cricket or a lunge. */
export function puff(at: THREE.Vector3, strength: number) {
  for (let k = 0; k < Math.ceil(5 * strength); k++) {
    launch(CRUMBS + nextPuff, at, rr(0.05, 0.6) * strength, rr(0.05, 0.4) * strength, false);
    nextPuff = (nextPuff + 1) % PUFFS;
  }
  for (let k = 0; k < Math.round(9 * strength); k++) throwCrumb(at, rr(0.1, 0.9) * strength, rr(0.3, 1.2) * Math.sqrt(strength), false);
}
/** A morsel dropped from the mouth. */
export const crumb = (at: THREE.Vector3) => throwCrumb(at, rr(0, 0.15), rr(-0.05, 0.1), true);
