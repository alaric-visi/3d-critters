/** Everything around the locust: a low sun, the desert sky at dusk, reflections, and dust in the air. */
import * as THREE from 'three';
import { iridescent } from './finish';
import { onQuality } from './quality';
import { FOG, renderer, scene, uPixel, uTime } from './scene';
import { TAU, V3, makeRng } from './utils';

const { rnd, rr } = makeRng(4021);

/** The low sun, which casts the shadow, and two rims that pick out the outline. Hair uses the same list. */
export const LIGHTS = [
  { from: V3(-6.4, 5.2, 4.4), colour: new THREE.Color(1, 0.83, 0.62), power: 2.5 },
  { from: V3(5, 3, -6), colour: iridescent ? new THREE.Color(0.2, 0.75, 1) : new THREE.Color(0.55, 0.65, 1), power: 0.9 },
  { from: V3(6, 1.4, 3), colour: iridescent ? new THREE.Color(1, 0.25, 0.65) : new THREE.Color(1, 0.55, 0.42), power: 0.6 },
].map((light) => ({ ...light, towards: light.from.clone().normalize() }));
const [sun, cool, warm] = LIGHTS;

/* ---------- sky ---------- */

const glsl = (value: THREE.Color | THREE.Vector3) => `vec3(${value.toArray().map((x) => x.toFixed(4)).join()})`;

/** Finished display colour of the sky in direction `d`, with dunes along the horizon. */
const SKY_GLSL = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** Smooth noise round the compass, joining up with itself. */
float ridge(float turn, float cells, float seed) {
  float x = turn * cells, i = floor(x), f = x - i;
  return mix(hash(vec2(mod(i, cells), seed)), hash(vec2(mod(i + 1.0, cells), seed)), f * f * (3.0 - 2.0 * f));
}
float dunes(float turn, float cells, float seed) {
  return 0.6 * ridge(turn, cells, seed) + 0.3 * ridge(turn, cells * 2.0, seed + 1.0) + 0.1 * abs(2.0 * ridge(turn, cells * 5.0, seed + 2.0) - 1.0);
}
vec3 skyAt(vec3 d) {
  float up = d.y;
  float turn = atan(d.x, d.z) / ${TAU.toFixed(5)} + 0.5;
  float sunward = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), ${`normalize(vec2(${sun.from.x}, ${sun.from.z}))`});
  vec3 haze = ${glsl(FOG.color)};
  vec3 low = mix(vec3(0.33, 0.2, 0.36), vec3(0.93, 0.47, 0.25), pow(sunward, 3.0));
  vec3 middle = mix(vec3(0.17, 0.13, 0.31), vec3(0.42, 0.2, 0.36), sunward);
  vec3 c = mix(low, middle, smoothstep(0.0, 0.24, up));
  c = mix(c, vec3(0.055, 0.055, 0.15), smoothstep(0.12, 0.75, up));
  c += vec3(0.35, 0.2, 0.08) * pow(sunward, 24.0) * exp(-up * up * 40.0);
  // Thin streaks of cloud, lit from beneath.
  float streak = ridge(turn + up * 0.35, 9.0, 3.0) * ridge(turn * 3.0 + up * 2.0, 12.0, 5.0);
  streak *= smoothstep(0.35, 0.75, ridge(up * 3.1 + 0.25 * ridge(turn, 11.0, 8.0), 14.0, 6.0)) * smoothstep(0.05, 0.14, up) * smoothstep(0.42, 0.2, up);
  c = mix(c, mix(vec3(0.36, 0.2, 0.36), vec3(1.0, 0.55, 0.35), sunward), 0.55 * streak);
  // First stars.
  vec2 cell = vec2(turn * 300.0, asin(clamp(up, -1.0, 1.0)) * 48.0);
  float star = hash(floor(cell));
  vec2 off = fract(cell) - 0.5;
  c += step(0.992, star) * smoothstep(0.3, 0.7, up - 0.35 * sunward) * exp(-dot(off, off) * 60.0) * (0.4 + 0.6 * hash(floor(cell) + 9.0));
  float far = 0.035 + 0.075 * dunes(turn, 9.0, 21.0), near = 0.012 + 0.06 * dunes(turn, 7.0, 41.0);
  float soft = fwidth(up) + 0.0015;
  c = mix(c, mix(haze * 1.12, low, 0.32), smoothstep(far + soft, far - soft, up));
  c = mix(c, mix(haze, low, 0.12) * (0.8 + 0.2 * smoothstep(0.0, near, up)), smoothstep(near + soft, near - soft, up));
  return mix(haze, c, smoothstep(0.0, 0.02, up));
}`;

const domeGeo = new THREE.SphereGeometry(60, 48, 32);
/** `centred` keeps it round the camera. Otherwise it is being drawn for reflections, which are stored encoded. */
const skyMaterial = (colour: string, centred: boolean) =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    // Built into WebGL 2; older browsers have to ask.
    extensions: { derivatives: true },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * ${centred ? 'vec4(mat3(modelViewMatrix) * position, 1.0)' : 'modelViewMatrix * vec4(position, 1.0)'};
      }`,
    fragmentShader: `varying vec3 vDirection;\n${SKY_GLSL}\nvoid main() { vec3 d = normalize(vDirection); gl_FragColor = vec4(${colour}, 1.0); ${centred ? '' : '\n#include <encodings_fragment>\n'} }`,
  });
/** Drawn as it is rather than tone mapped, with a little noise to stop banding. */
const dome = new THREE.Mesh(domeGeo, skyMaterial('skyAt(d) + (hash(gl_FragCoord.xy) - 0.5) / 255.0', true));
dome.frustumCulled = false;
// After everything solid, so covered pixels are skipped.
dome.renderOrder = 100;
scene.add(dome);

/* ---------- reflections and lights ---------- */

/** A bright panel facing the locust from `at`, `w` by `h`. Its edges are soft, so no shell shows a hard square of light. */
function panel(at: THREE.Vector3, w: number, h: number, colour: THREE.Color, power: number) {
  const facing = new THREE.Matrix4().lookAt(at, V3(), V3(0, 1, 0));
  const [right, up, out] = [V3(), V3(), V3()];
  facing.extractBasis(right, up, out);
  const across = (axis: THREE.Vector3, size: number) => `smoothstep(1.3, 0.5, abs(dot(d, ${glsl(axis)})) * ${((2 * at.length()) / size).toFixed(3)} / max(0.05, dot(d, ${glsl(out)})))`;
  return `${glsl(colour.clone().multiplyScalar(power))} * ${across(right, w)} * ${across(up, h)} * step(0.0, dot(d, ${glsl(out)}))`;
}
/** Panels under the evening sky. Reflections of these are what make shell and eyes gleam. */
function studioReflections() {
  const panels = [
    panel(V3(-13, 9, 9), 9, 7, sun.colour, 7),
    panel(V3(10, 12, 9), 5, 12, new THREE.Color(0.78, 0.86, 1), 3),
    panel(V3(13, 6, -12), 7, 13, cool.colour, 4.5),
    panel(V3(15, 2, 7), 7, 9, warm.colour, 3),
    panel(V3(0, 18, -6), 17, 5, new THREE.Color(0.75, 0.8, 1), 3.4),
    // Light bounced off the sand.
    panel(V3(0, -14, 0.01), 34, 34, new THREE.Color(0.5, 0.33, 0.22), 0.7),
  ];
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(domeGeo, skyMaterial(['1.5 * pow(skyAt(d), vec3(2.2))', ...panels].join('\n + '), false)));
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.02, 0.1, 100);
  generator.dispose();
  return texture;
}
scene.environment = studioReflections();

// The rims reach solid things through the reflections above, so only the sun needs to be a light.
const key = new THREE.DirectionalLight(sun.colour, sun.power);
scene.add(key, key.target);
key.castShadow = true;
const REACH = 5.5;
Object.assign(key.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 1, far: 26 });
key.shadow.bias = -0.0005;
key.shadow.normalBias = 0.015;
key.shadow.radius = 2;

/** Three.js makes the shadow map itself, at the right size; its typings hide that. */
const shadow = key.shadow as unknown as { map: THREE.WebGLRenderTarget | null };
onQuality((q) => {
  key.shadow.mapSize.set(q.shadow, q.shadow);
  shadow.map?.dispose();
  shadow.map = null;
});

/* ---------- dust in the air ---------- */

/** Dust fills a box that repeats, so it streams past however far the locust goes. */
const DUST = { count: 320, box: 14, top: 6 };
const uPlace = { value: new THREE.Vector2() };
function addDust() {
  const at = new Float32Array(DUST.count * 3);
  const seeds = new Float32Array(DUST.count * 4);
  for (let i = 0; i < DUST.count; i++) {
    at.set([rnd() * DUST.box, 0.15 + rnd() * DUST.top, rnd() * DUST.box], i * 3);
    seeds.set([rnd() * TAU, rr(0.4, 1.4), rr(0.004, 0.011), rnd()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
  const dust = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime, uPixel, uPlace },
      vertexShader: `
        attribute vec4 seed;
        uniform float uTime, uPixel;
        uniform vec2 uPlace;
        varying vec4 vTint;
        void main() {
          float t = uTime * 0.12 * seed.y;
          vec3 p = position + vec3(sin(t + seed.x), 0.5 * sin(t * 0.7 + seed.x * 2.0), cos(t * 0.8 + seed.x)) * 0.6;
          p.xz = mod(p.xz - uPlace, ${DUST.box}.0) - ${DUST.box / 2}.0;
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          float near = smoothstep(0.6, 1.8, -view.z) * smoothstep(${DUST.box / 2}.0, ${DUST.box / 2 - 1.5}, length(p.xz));
          float size = seed.z + abs(-view.z - 7.0) * 0.004;
          float twinkle = 0.6 + 0.4 * sin(uTime * seed.y * 1.6 + seed.x);
          vTint = vec4(mix(vec3(1.0, 0.72, 0.45), vec3(0.85, 0.7, 1.0), step(0.75, seed.w)), near * twinkle * 0.4 * min(1.0, 0.012 / size));
          gl_PointSize = clamp(2.0 * size / (-view.z * uPixel), 1.5, 48.0);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        varying vec4 vTint;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vTint.rgb, vTint.a * smoothstep(1.0, 0.35, r));
        }`,
    }),
  );
  dust.frustumCulled = false;
  dust.renderOrder = 110;
  scene.add(dust);
  return dust;
}
const dust = addDust();

const VERTICAL = V3(0, 1, 0);
/** Turns the sky, sun and air about the locust, which itself stays at the middle of the scene, `height` above the sand. */
export function moveSurroundings(x: number, z: number, heading: number, height: number) {
  dome.rotation.y = dust.rotation.y = -heading;
  uPlace.value.set(x % DUST.box, z % DUST.box);
  sun.towards.copy(sun.from).normalize().applyAxisAngle(VERTICAL, -heading);
  // The shadow follows the locust up, and falls where it should without needing a larger map.
  key.target.position.set(0, height, -0.4);
  key.position.copy(sun.towards).multiplyScalar(12).add(key.target.position);
}
