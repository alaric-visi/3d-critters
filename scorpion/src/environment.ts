/** Everything around the scorpion: the moon, a desert sky at night, and reflections. */
import * as THREE from 'three';
import { iridescent } from './finish';
import { onQuality } from './quality';
import { FOG, renderer, scene } from './scene';
import { TAU, V3 } from './utils';

/** The moon, which casts the shadow, and two rims that pick out the outline. Hair uses the same list. */
export const LIGHTS = [
  { from: V3(-6.6, 6, -1.8), colour: new THREE.Color(0.8, 0.87, 1), power: 2.5 },
  { from: V3(5, 3, -6), colour: iridescent ? new THREE.Color(0.2, 0.75, 1) : new THREE.Color(0.55, 0.65, 1), power: 0.8 },
  { from: V3(6, 1.8, 4), colour: iridescent ? new THREE.Color(1, 0.3, 0.75) : new THREE.Color(1, 0.72, 0.5), power: 0.6 },
].map((light) => ({ ...light, towards: light.from.clone().normalize() }));
const [moon, cool, warm] = LIGHTS;
/** Drawn lower than it shines from, so that it is often in view. */
const MOON_SEEN = V3(moon.from.x, 2.1, moon.from.z).normalize();

/* ---------- sky ---------- */

const glsl = (value: THREE.Color | THREE.Vector3) => `vec3(${value.toArray().map((x) => x.toFixed(4)).join()})`;

/** Finished display colour of the sky in direction `d`, with mesas along the horizon. */
const SKY_GLSL = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float clouds(vec3 p) { return 0.55 * noise(p) + 0.28 * noise(p * 2.1 + 3.7) + 0.17 * noise(p * 4.3 + 8.1); }
/** Smooth noise round the compass, joining up with itself. */
float ridge(float turn, float cells, float seed) {
  float x = turn * cells, i = floor(x), f = x - i;
  return mix(hash(vec2(mod(i, cells), seed)), hash(vec2(mod(i + 1.0, cells), seed)), f * f * (3.0 - 2.0 * f));
}
/** Flat-topped hills with crumbling skirts. */
float mesas(float turn, float cells, float seed) {
  float shape = ridge(turn, cells, seed) + 0.12 * ridge(turn, cells * 7.0, seed + 1.0);
  return smoothstep(0.52, 0.64, shape) * (0.75 + 0.25 * ridge(turn, cells * 2.0, seed + 4.0)) + 0.35 * smoothstep(0.2, 0.6, shape) + 0.05 * ridge(turn, cells * 23.0, seed + 2.0);
}
/** Stars sit on a grid of cells over the sphere; only a few cells hold one. */
vec3 stars(vec3 d, float scale, float rare) {
  vec3 p = d * scale, cell = floor(p), off = fract(p) - 0.5;
  float pick = hash3(cell + 0.5);
  off -= 0.5 * (vec3(hash3(cell + 7.0), hash3(cell + 13.0), hash3(cell + 19.0)) - 0.5);
  float bright = step(rare, pick) * exp(-dot(off, off) * 70.0) * (0.35 + 0.65 * hash3(cell + 29.0));
  return bright * mix(vec3(1.0, 0.82, 0.68), vec3(0.72, 0.84, 1.0), hash3(cell + 41.0));
}
vec3 skyAt(vec3 d) {
  float up = d.y;
  float turn = atan(d.x, d.z) / ${TAU.toFixed(5)} + 0.5;
  vec3 haze = ${glsl(FOG.color)};
  float toMoon = dot(d, ${glsl(MOON_SEEN)});
  vec3 c = mix(vec3(0.15, 0.165, 0.31), vec3(0.055, 0.075, 0.19), smoothstep(0.0, 0.35, up));
  c = mix(c, vec3(0.018, 0.024, 0.075), smoothstep(0.2, 0.9, up));
  // The Milky Way, with dark lanes along its middle.
  float across = dot(d, normalize(vec3(0.62, 0.42, -0.66)));
  float cloud = clouds(d * 5.0);
  float band = exp(-across * across * 16.0) * smoothstep(0.25, 0.75, cloud);
  float lane = exp(-pow((across + 0.05 * (cloud - 0.5)) * 14.0, 2.0)) * smoothstep(0.35, 0.65, clouds(d * 9.0 + 4.0));
  c += band * (1.0 - 0.8 * lane) * mix(vec3(0.16, 0.13, 0.27), vec3(0.3, 0.24, 0.29), cloud) * smoothstep(0.02, 0.3, up);
  float clear = smoothstep(0.03, 0.25, up) * (1.0 - 0.85 * smoothstep(0.93, 1.0, toMoon));
  c += clear * (1.1 * stars(d, 42.0, 0.975) + 0.7 * stars(d, 95.0, 0.965 - 0.05 * band));
  // The moon: a halo, then a disc with grey seas, fading at the limb.
  c += vec3(0.24, 0.3, 0.5) * (0.5 * exp((toMoon - 1.0) * 28.0) + 0.5 * exp((toMoon - 1.0) * 260.0));
  float away = acos(clamp(toMoon, -1.0, 1.0)) / 0.05;
  float disc = smoothstep(1.03, 0.97, away);
  if (disc > 0.0) {
    float seas = smoothstep(0.42, 0.62, clouds(d * 46.0 + 5.0));
    float craters = clouds(d * 160.0);
    c = mix(c, vec3(1.0, 0.97, 0.9) * mix(1.0, 0.68, seas) * (0.88 + 0.2 * craters) * (0.72 + 0.28 * sqrt(max(0.0, 1.0 - away * away))), disc);
  }
  float far = 0.012 + 0.075 * mesas(turn, 11.0, 21.0), near = 0.004 + 0.04 * mesas(turn, 17.0, 41.0);
  float soft = fwidth(up) + 0.001;
  float moonward = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(${glsl(MOON_SEEN)}.xz));
  c = mix(c, mix(haze, vec3(0.13, 0.15, 0.28), 0.5 * moonward), smoothstep(far + soft, far - soft, up));
  c = mix(c, haze * (0.82 + 0.18 * smoothstep(0.0, near, up)), smoothstep(near + soft, near - soft, up));
  return mix(haze, c, smoothstep(0.0, 0.012, up));
}`;

const domeGeo = new THREE.SphereGeometry(100, 48, 32);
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

/** A bright panel facing the middle from `at`, `w` by `h`. Its edges are soft, so no shell shows a hard square of light. */
function panel(at: THREE.Vector3, w: number, h: number, colour: THREE.Color, power: number) {
  const facing = new THREE.Matrix4().lookAt(at, V3(), V3(0, 1, 0));
  const [right, up, out] = [V3(), V3(), V3()];
  facing.extractBasis(right, up, out);
  const across = (axis: THREE.Vector3, size: number) => `smoothstep(1.3, 0.5, abs(dot(d, ${glsl(axis)})) * ${((2 * at.length()) / size).toFixed(3)} / max(0.05, dot(d, ${glsl(out)})))`;
  return `${glsl(colour.clone().multiplyScalar(power))} * ${across(right, w)} * ${across(up, h)} * step(0.0, dot(d, ${glsl(out)}))`;
}
/** Panels under the night sky. Reflections of these are what make shell and eyes gleam. */
function studioReflections() {
  const panels = [
    panel(V3(-13, 11, -4), 9, 7, moon.colour, 6),
    panel(V3(9, 12, 10), 6, 12, new THREE.Color(0.7, 0.8, 1), 2.6),
    panel(V3(12, 6, -13), 7, 13, cool.colour, 4.2),
    panel(V3(14, 3, 8), 7, 9, warm.colour, 2.6),
    panel(V3(-9, 7, 13), 7, 8, new THREE.Color(0.55, 0.45, 1), 2.4),
    panel(V3(0, 18, -2), 17, 6, new THREE.Color(0.7, 0.78, 1), 3),
    // Light bounced off the clay.
    panel(V3(0, -14, 0.01), 34, 34, new THREE.Color(0.4, 0.34, 0.34), 0.55),
  ];
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(domeGeo, skyMaterial(['3.0 * pow(skyAt(d), vec3(2.2))', ...panels].join('\n + '), false)));
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.02, 0.1, 160);
  generator.dispose();
  return texture;
}
scene.environment = studioReflections();

// The rims reach solid things through the reflections above, so only the moon needs to be a light.
const key = new THREE.DirectionalLight(moon.colour, moon.power);
scene.add(key, key.target);
key.castShadow = true;
const REACH = 5.2;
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

const [across, along] = [V3(), V3()];
new THREE.Matrix4().lookAt(moon.towards, V3(), V3(0, 1, 0)).extractBasis(across, along, V3());
/** The shadow follows the action in whole texels, so that its edges do not crawl. */
export function lightAround(middle: THREE.Vector3) {
  const texel = (2 * REACH) / key.shadow.mapSize.x;
  key.target.position.copy(middle);
  [across, along].forEach((axis) => {
    const place = middle.dot(axis);
    key.target.position.addScaledVector(axis, Math.round(place / texel) * texel - place);
  });
  key.position.copy(moon.towards).multiplyScalar(12).add(key.target.position);
}
