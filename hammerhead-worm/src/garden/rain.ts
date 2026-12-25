/** Rain and its splashes. The graphics chip moves every drop; here we only decide where the next one lands. */
import * as THREE from 'three';
import { scene, uPixel, uTime } from '../scene';
import { makeRng } from '../utils';
import { heightAt } from './ground';

const { rnd, rr } = makeRng(8086);

const quad = new THREE.PlaneGeometry(1, 1);
/** Copies of one flat square, each with a few numbers of its own that change as drops land. */
function flock(count: number, base: THREE.BufferGeometry, attributes: Record<string, number>, material: THREE.ShaderMaterial) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  Object.entries(base.attributes).forEach(([name, value]) => g.setAttribute(name, value));
  g.instanceCount = count;
  const own = Object.fromEntries(
    Object.entries(attributes).map(([name, size]) => {
      const values = new THREE.InstancedBufferAttribute(new Float32Array(count * size).fill(-99), size);
      values.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, values);
      return [name, values];
    }),
  );
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false;
  scene.add(m);
  return own;
}
const glowing = (uniforms: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string) =>
  new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms, vertexShader, fragmentShader });

/* ---------- streaks ---------- */

const DROPS = 620;
const SPREAD = 8;
const CLOUD = 9;

const streaks = flock(
  DROPS,
  quad,
  /** Where it lands, and when; then speed. */
  { aLands: 4, aSpeed: 1 },
  glowing(
    { uTime, uPixel },
    `
    attribute vec4 aLands;
    attribute float aSpeed;
    uniform float uTime, uPixel;
    varying vec2 vUv;
    varying float vShine;
    void main() {
      vUv = uv;
      float bottom = max(aLands.y, aLands.y + (aLands.w - uTime) * aSpeed);
      vec3 p = vec3(aLands.x, bottom + uv.y * aSpeed * 0.03, aLands.z);
      vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - p));
      float away = distance(cameraPosition, p);
      // Never thinner than a pixel; fainter instead.
      float thick = max(0.0035, away * uPixel * 1.2);
      p += right * (uv.x - 0.5) * thick;
      vShine = 0.26 * min(1.0, 0.0035 / thick * 1.4) * smoothstep(0.5, 1.6, away) * smoothstep(${CLOUD}.0, 6.0, bottom) * step(uTime, aLands.w);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`,
    `
    varying vec2 vUv;
    varying float vShine;
    void main() {
      float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
      gl_FragColor = vec4(vec3(0.7, 0.82, 1.0), vShine * across * smoothstep(1.0, 0.1, vUv.y) * smoothstep(0.0, 0.06, vUv.y));
    }`,
  ),
);

function aimDrop(i: number, centre: THREE.Vector3, wait: number) {
  const [x, z] = [centre.x + rr(-SPREAD, SPREAD), centre.z + rr(-SPREAD, SPREAD)];
  const speed = rr(7, 9);
  streaks.aLands.setXYZW(i, x, heightAt(x, z), z, uTime.value + wait + CLOUD / speed);
  streaks.aSpeed.setX(i, speed);
  streaks.aLands.needsUpdate = streaks.aSpeed.needsUpdate = true;
}

/* ---------- splashes ---------- */

const SPLASHES = 110;
const BEADS = 9;
const LIFE = 0.42;
/** One ring lying flat, then the beads thrown up. `aPart` numbers them. */
const crown = new THREE.BufferGeometry();
{
  const corners = quad.attributes.position;
  const [position, part, index]: [number[], number[], number[]] = [[], [], []];
  for (let k = 0; k <= BEADS; k++) {
    for (let c = 0; c < 4; c++) {
      position.push(corners.getX(c) * 2, corners.getY(c) * 2, 0);
      part.push(k);
    }
    index.push(...[0, 2, 1, 2, 3, 1].map((c) => c + k * 4));
  }
  crown.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  crown.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  crown.setIndex(index);
}
const splashes = flock(
  SPLASHES,
  crown,
  { aHit: 4 },
  glowing(
    { uTime, uPixel },
    `
    attribute vec4 aHit;
    attribute float aPart;
    uniform float uTime, uPixel;
    varying vec3 vSpot;
    varying float vShine;
    void main() {
      float t = uTime - aHit.w;
      float age = t / ${LIFE};
      vec3 p = aHit.xyz;
      vSpot = vec3(position.xy, aPart);
      vShine = step(0.0, t) * max(0.0, 1.0 - age);
      if (aPart < 0.5) {
        float r = 0.015 + 0.075 * sqrt(max(age, 0.0));
        p += vec3(position.x * r, 0.012, position.y * r);
        vShine *= 0.1;
      } else {
        float a = aPart * 2.399 + aHit.w * 17.0;
        float push = 0.12 + 0.16 * fract(aPart * 0.618 + aHit.w);
        p += vec3(cos(a) * push * t, 0.015 + (0.62 + push) * t - 2.7 * t * t, sin(a) * push * t);
        float away = distance(cameraPosition, p);
        float size = max(0.0042, away * uPixel);
        p += (position.x * vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) + position.y * vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])) * size;
        vShine *= 0.7 * 0.0042 / size;
      }
      gl_Position = vShine > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(0.0, 0.0, 2.0, 1.0);
    }`,
    `
    varying vec3 vSpot;
    varying float vShine;
    void main() {
      float r = length(vSpot.xy);
      float shape = vSpot.z < 0.5 ? smoothstep(0.72, 0.9, r) * smoothstep(1.0, 0.92, r) : smoothstep(1.0, 0.3, r);
      gl_FragColor = vec4(vec3(0.75, 0.86, 1.0), vShine * shape);
    }`,
  ),
);
let nextSplash = 0;
const NEAR = 5;

/** Splashes every drop that has landed and sends it round again, falling around `centre`. */
export function rainOn(centre: THREE.Vector3) {
  const { aLands } = streaks;
  for (let i = 0; i < DROPS; i++) {
    const due = aLands.getW(i);
    if (due > uTime.value) continue;
    // Not yet dropped for the first time.
    if (due < 0) {
      aimDrop(i, centre, rnd() * 1.1 - 1);
      continue;
    }
    const [x, y, z] = [aLands.getX(i), aLands.getY(i), aLands.getZ(i)];
    if (Math.hypot(x - centre.x, z - centre.z) < NEAR) {
      splashes.aHit.setXYZW(nextSplash, x, y, z, due);
      splashes.aHit.needsUpdate = true;
      nextSplash = (nextSplash + 1) % SPLASHES;
    }
    aimDrop(i, centre, 0);
  }
}
