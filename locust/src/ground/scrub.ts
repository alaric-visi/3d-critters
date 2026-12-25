/** What lies and grows on the sand: stones, gravel, and tufts of dry grass that part around the locust. */
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm } from '../noise';
import { grid, mold, paint, repeat, reshape } from '../geometry';
import { onQuality } from '../quality';
import { uTime } from '../scene';
import { surface } from '../surface';
import { shellRelief } from '../textures';
import { TAU, V3, lerp, makeRng, ramp } from '../utils';
import { PATCH, echoes, patch, uHeight } from './place';

const { rnd, rr, pick, dir } = makeRng(9753);

/** Stones gather in drifts rather than spreading evenly. */
const DRIFTS = Array.from({ length: 22 }, () => ({ x: rnd() * PATCH, z: rnd() * PATCH, spread: rr(0.4, 2.4) }));
function drifted() {
  if (rnd() < 0.35) return { x: rnd() * PATCH, z: rnd() * PATCH };
  const { x, z, spread } = pick(DRIFTS);
  return { x: (x + spread * dir().x + PATCH) % PATCH, z: (z + spread * dir().z + PATCH) % PATCH };
}

/* ---------- stones ---------- */

const lumps = fbm(5, 5, 3, 81);
/** A worn stone: a few flat faces, softened. */
function stone(seed: number, rings: number, sides: number) {
  const { dir: facing, rr: between } = makeRng(seed);
  const faces = Array.from({ length: 9 }, () => ({ n: facing(), d: between(0.62, 0.95) }));
  const g = mold(
    (p) => {
      const cut = Math.log(faces.reduce((sum, { n, d }) => sum + Math.exp(9 * (n.dot(p) - d)), Math.exp(9 * (p.length() - 1)))) / 9;
      return cut * 0.8;
    },
    { centre: V3(), reach: 1.2, rings, sides },
  );
  reshape(g, (p) => p.multiplyScalar(0.94 + 0.16 * lumps(p.x * 0.4 + 0.5, p.y * 0.3 + p.z * 0.4 + 0.5)));
  return paint(g, ({ x, y, z }) => ({
    light: lerp(0.62, 1, lumps(x * 0.7 + 0.2, z * 0.7 + y * 0.5)),
    rough: 0.85,
    coat: 0,
    // Sand is banked round the foot.
    open: ramp(-0.55, 0.35, y),
    relief: 1,
  }));
}
const STONE_TONES = [0x8a6f5c, 0x6d5a50, 0xa58a70, 0x7c5a4a, 0x5c5254, 0xb59c84];
interface Stones {
  count: number;
  size: readonly [number, number];
  shape: THREE.BufferGeometry;
}
const STONES: Stones[] = [
  { count: 46, size: [0.045, 0.17], shape: stone(5, 22, 32) },
  { count: 46, size: [0.045, 0.15], shape: stone(8, 22, 32) },
  // Gravel.
  { count: 620, size: [0.009, 0.034], shape: stone(12, 5, 7) },
];
STONES.forEach(({ count, size: [least, most], shape }) => {
  shape.deleteAttribute('uv');
  const places: THREE.Matrix4[] = [];
  const tones: THREE.Color[] = [];
  for (let i = 0; i < count; i++) {
    const { x, z } = drifted();
    const size = lerp(least, most, rnd() ** 2.2);
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-0.3, 0.3), rnd() * TAU, rr(-0.3, 0.3)));
    const scale = V3(size * rr(0.95, 1.4), size * rr(0.55, 0.85), size);
    const tone = new THREE.Color(pick(STONE_TONES)).convertSRGBToLinear().multiplyScalar(rr(0.75, 1.1));
    echoes(x, z).forEach((spot) => {
      places.push(new THREE.Matrix4().compose(V3(spot.x, scale.y * 0.36, spot.z), turn, scale));
      tones.push(tone);
    });
  }
  // Its own material: Three.js drops instance colours when a material is shared with uncoloured things.
  repeat(shape, surface({ relief: { texture: shellRelief(), scale: 0.5, strength: 0.7 } }), places, patch, tones);
});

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
  for (let i = 0; i < uv.count; i++) {
    const t = uv.getX(i);
    tone.clone().multiplyScalar(lerp(0.42, 1.5, ramp(0, 0.6, t))).toArray(colour, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  return g;
}
const GRASS_TONES = [0xb3935a, 0x9c7c48, 0xc7ab72, 0x7f6a42, 0x8c8a50];
const tuft = (blades: number, tall: number) =>
  BufferGeometryUtils.mergeBufferGeometries(
    Array.from({ length: blades }, () => {
      const turn = rnd() * TAU;
      const from = 0.055 * Math.sqrt(rnd());
      return grassBlade(V3(from * Math.cos(turn), 0, from * Math.sin(turn)), tall * rr(0.35, 1), rr(0.05, 0.6), turn + rr(-0.6, 0.6), rr(0, 0.65) ** 1.5, new THREE.Color(pick(GRASS_TONES)).convertSRGBToLinear());
    }),
  );

const grassMaterial = () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.55 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime, uHeight });
    shader.vertexShader =
      'uniform float uTime, uHeight;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
  vec4 stood = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
  vec2 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
  float gust = 0.5 + 0.5 * sin(uTime * 0.7 + root.x * 0.35);
  stood.xz += uv.x * uv.x * (0.012 + 0.05 * gust) * vec2(sin(uTime * 2.3 + root.x * 1.7 + position.x * 9.0), cos(uTime * 1.9 + root.y * 1.3));
  // Pushed aside by the locust as it passes.
  vec2 off = stood.xz - vec2(0.0, clamp(stood.z, -2.1, 1.6));
  float near = 1.0 - smoothstep(0.25, 0.95, length(off));
  float press = near * uv.x * exp(-2.5 * uHeight);
  stood.xz += normalize(off + vec2(1e-4, 0.0)) * press * 0.55;
  stood.y *= 1.0 - 0.75 * press;
  vec4 mvPosition = viewMatrix * stood;
  gl_Position = projectionMatrix * mvPosition;`,
      );
  };
  m.customProgramCacheKey = () => 'grass';
  return m;
};
[
  { shape: tuft(34, 0.85), count: 20 },
  { shape: tuft(22, 0.55), count: 26 },
].forEach(({ shape, count }) => {
  const places = Array.from({ length: count }).flatMap(() => {
    const [x, z, size] = [rnd() * PATCH, rnd() * PATCH, rr(0.7, 1.2)];
    const turn = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), rnd() * TAU);
    return echoes(x, z).map((spot) => new THREE.Matrix4().compose(V3(spot.x, -0.01, spot.z), turn, V3(size, size, size)));
  });
  const tufts = repeat(shape, grassMaterial(), places, patch);
  onQuality((q) => (tufts.castShadow = q.shadow > 1024));
});
