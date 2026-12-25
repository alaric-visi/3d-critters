/** Dead twigs, and tufts of dry grass that part around the scorpion. */
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Part, capped, grid, repeat, sweep } from '../geometry';
import { fbm } from '../noise';
import { onQuality } from '../quality';
import { scene, uTime } from '../scene';
import { surface } from '../surface';
import { grainRelief } from '../textures';
import { TAU, V3, bell, lerp, makeRng, ramp, tint } from '../utils';
import { heightAt, uBody } from './clay';

const { rnd, rr, pick } = makeRng(8642);

/* ---------- twigs ---------- */

const WOOD = tint(0x8b7c6d);
const bark = fbm(4, 24, 3, 17);
const twigs = new Part({ ...WOOD, rough: 0.85 });
/** A stick lying on the clay through points given as x, z and height above it. Knots swell where branches left. */
function twig(points: readonly (readonly [x: number, z: number, lift: number])[], thick: number) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z, lift]) => V3(x, heightAt(x, z) + thick * 0.8 + lift, z)));
  const knots = Array.from({ length: 5 }, () => rr(0.1, 0.9));
  const radius = (t: number) => thick * (1 - 0.55 * t) * (1 + 0.35 * knots.reduce((sum, k) => sum + bell(t - k, 0.018), 0));
  // Split lengthways by the sun.
  twigs.add(sweep(curve, capped(radius, 0.006, 0.01), { rings: 110, sides: 18, section: (a, t) => 1 + 0.16 * (bark(a / TAU, t) - 0.5) - 0.12 * bell(Math.cos(a * 2.5 + t * 2), 0.1) }), ({ x, y, z }) => ({
    ...WOOD,
    light: WOOD.light * lerp(0.7, 1.3, bark((x + y * 3) * 0.7, z * 0.7)),
    open: 0.85,
  }));
}
twig([[2.5, -2.3, 0], [3.3, -1.75, 0.02], [4.1, -1.7, 0.03], [4.9, -1.95, 0.02], [6.3, -1.3, 0.02]], 0.062);
twig([[3.55, -1.72, 0.02], [3.75, -1.1, 0.1], [4.1, -0.6, 0.12], [4.6, -0.2, 0.02]], 0.036);
twig([[4.8, -1.9, 0.03], [5.1, -2.5, 0.14], [5.7, -2.9, 0.22]], 0.026);
twig([[-4.3, 2.7, 0], [-3.4, 3.1, 0.03], [-2.7, 3.25, 0.02], [-1.9, 3.95, 0.01]], 0.044);
twig([[-3.2, 3.15, 0.02], [-3.1, 3.6, 0.12], [-3.3, 4.1, 0.16]], 0.022);
twigs.build(scene, surface({ relief: { ...grainRelief, scale: 1.4 } }));

/* ---------- grass ---------- */

/** One blade: folded along its middle, tapering, bent over by its own weight. Its uv holds how high up it each point is. */
function grassBlade(at: THREE.Vector3, height: number, lean: number, turn: number, droop: number, tone: THREE.Color) {
  const width = rr(0.007, 0.0125);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const g = grid(7, 2, (t, v) => {
    const across = (v * 2 - 1) * width * (1 - t ** 1.7);
    const out = lean * t * height + droop * t ** 3 * height;
    const up = height * (t - 0.35 * droop * t ** 3);
    const fold = 0.5 * Math.abs(across);
    return V3(at.x + (out + fold) * cos - across * sin, up, at.z + (out + fold) * sin + across * cos);
  });
  const { uv } = g.attributes;
  const colour = new Float32Array(uv.count * 3);
  for (let i = 0; i < uv.count; i++) tone.clone().multiplyScalar(lerp(0.35, 1.4, ramp(0, 0.6, uv.getX(i)))).toArray(colour, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  return g;
}
const GRASS_TONES = [0xb39a6a, 0x9c8658, 0xc7b184, 0x7f7050, 0x8c8a62];
const tuft = (blades: number, tall: number) =>
  BufferGeometryUtils.mergeBufferGeometries(
    Array.from({ length: blades }, () => {
      const turn = rnd() * TAU;
      const from = 0.06 * Math.sqrt(rnd());
      return grassBlade(V3(from * Math.cos(turn), 0, from * Math.sin(turn)), tall * rr(0.35, 1), rr(0.05, 0.6), turn + rr(-0.6, 0.6), rr(0, 0.65) ** 1.5, new THREE.Color(pick(GRASS_TONES)).convertSRGBToLinear());
    }),
  );

function grassMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.5 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime, uBody });
    shader.vertexShader =
      'uniform float uTime;\nuniform vec4 uBody;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
  vec4 stood = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
  vec4 root = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float gust = 0.5 + 0.5 * sin(uTime * 0.7 + root.x * 0.35);
  stood.xz += uv.x * uv.x * (0.012 + 0.05 * gust) * vec2(sin(uTime * 2.3 + root.x * 1.7 + position.x * 9.0), cos(uTime * 1.9 + root.z * 1.3));
  // Pushed aside by the scorpion as it passes.
  vec2 off = stood.xz - uBody.xy;
  off -= uBody.zw * clamp(dot(off, uBody.zw), -1.6, 1.7);
  float press = (1.0 - smoothstep(0.3, 1.0, length(off))) * uv.x;
  stood.xz += normalize(off + vec2(1e-4, 0.0)) * press * 0.5;
  stood.y = mix(stood.y, root.y, 0.7 * press);
  vec4 mvPosition = viewMatrix * stood;
  gl_Position = projectionMatrix * mvPosition;`,
      );
  };
  m.customProgramCacheKey = () => 'grass';
  return m;
}
/** Grass keeps clear of the open middle, but for a few tufts sheltered by the slab and the twigs. */
const SHELTERED = [[-1.9, -3.7], [-5.5, -1.9], [-3.7, -4.3], [4.5, -2.3], [-3.9, 3.4]] as const;
const rooted = (count: number) => {
  const wild = Array.from({ length: count }, () => {
    const [angle, r] = [rnd() * TAU, rr(5.8, 17)];
    return [Math.cos(angle) * r, Math.sin(angle) * r] as const;
  });
  return [...SHELTERED.map(([x, z]) => [x + rr(-0.3, 0.3), z + rr(-0.3, 0.3)] as const), ...wild].map(([x, z]) =>
    new THREE.Matrix4().compose(V3(x, heightAt(x, z) - 0.02, z), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), rnd() * TAU), V3(1, 1, 1).multiplyScalar(rr(0.7, 1.2))),
  );
};
[tuft(38, 0.8), tuft(26, 0.5)].forEach((shape) => {
  const tufts = repeat(shape, grassMaterial(), rooted(22), scene);
  onQuality((q) => (tufts.castShadow = q.shadow > 1024));
});
