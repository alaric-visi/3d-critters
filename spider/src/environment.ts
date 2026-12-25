/** Everything behind the web: an out-of-focus garden at night, the reflections it makes, and the lights. */
import * as THREE from 'three';
import { iridescent } from './finish';
import { onQuality } from './quality';
import { renderer, scene } from './scene';
import { V3 } from './utils';

/** The main light, which casts the shadow, and two rims that pick out the outline. Silk, dew and hair use the same list. */
export const LIGHTS = [
  { from: V3(-3.4, 6.4, 6), colour: new THREE.Color(0.93, 0.94, 1), power: 2 },
  { from: V3(-6, 3.6, -5), colour: iridescent ? new THREE.Color(0.2, 0.75, 1) : new THREE.Color(0.6, 0.72, 1), power: 1.1 },
  { from: V3(6, -1.5, -3), colour: iridescent ? new THREE.Color(1, 0.25, 0.7) : new THREE.Color(1, 0.68, 0.42), power: 0.8 },
].map((light) => ({ ...light, towards: light.from.clone().normalize() }));
const [key, cool, warm] = LIGHTS;

const glsl = (value: THREE.Color | THREE.Vector3) => `vec3(${value.toArray().map((x) => x.toFixed(4)).join()})`;

/* ---------- the garden, baked once ---------- */

const LAMPS = 130;
/** Finished display colour in direction `d`: soft foliage, a low moon, and points of light spread into discs as a lens would. */
const GARDEN_GLSL = `
float hash(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float hash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float leaves(vec3 p) { return 0.6 * noise(p) + 0.4 * noise(p * 2.3 + 3.7); }
vec3 gardenAt(vec3 d) {
  float up = d.y;
  vec3 c = mix(vec3(0.02, 0.042, 0.05), vec3(0.045, 0.06, 0.13), smoothstep(-0.5, 0.25, up));
  c = mix(c, vec3(0.02, 0.022, 0.06), smoothstep(0.2, 0.95, up));
  float moon = dot(d, ${glsl(cool.towards)});
  c += vec3(0.1, 0.15, 0.27) * exp((moon - 1.0) * 5.0) + vec3(0.1, 0.14, 0.2) * exp((moon - 1.0) * 40.0);
  // Three layers of foliage, nearer ones darker and blurrier. They thin out towards the sky.
  float gone = 0.32 * smoothstep(-0.1, 0.8, up);
  c = mix(c, vec3(0.028, 0.06, 0.07) + 0.05 * exp((moon - 1.0) * 3.0), 0.75 * smoothstep(0.42 + gone, 0.62 + gone, leaves(d * 7.0)));
  c = mix(c, vec3(0.016, 0.034, 0.045), 0.8 * smoothstep(0.47 + gone, 0.6 + gone, leaves(d * 4.0 + 9.0)));
  for (int i = 0; i < ${LAMPS}; i++) {
    float n = float(i);
    float y = hash(n) * 1.7 - 0.8, turn = hash(n + 200.0) * 6.28318;
    vec3 at = vec3(sqrt(1.0 - y * y) * vec2(cos(turn), sin(turn)), y).xzy;
    float size = mix(0.018, 0.06, pow(hash(n + 400.0), 2.0));
    float away = acos(clamp(dot(d, at), -1.0, 1.0)) / size;
    if (away > 1.3) continue;
    float pick = hash(n + 600.0);
    vec3 tint = pick < 0.35 ? vec3(0.45, 0.42, 1.0) : pick < 0.6 ? vec3(0.2, 0.75, 0.95) : pick < 0.8 ? vec3(1.0, 0.72, 0.38) : vec3(0.95, 0.4, 0.75);
    // Discs are a little brighter round the rim, and some are half hidden by leaves.
    float disc = smoothstep(1.06, 0.92, away) * (0.62 + 0.38 * smoothstep(0.55, 0.95, away));
    float shown = mix(0.25, 1.0, smoothstep(0.35, 0.6, leaves(d * 9.0 + n)));
    c += tint * disc * shown * mix(0.05, 0.22, hash(n + 800.0));
  }
  return c;
}`;

const domeGeo = new THREE.SphereGeometry(100, 48, 32);
const stage = new THREE.Scene();
const lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

/** Everything in it is a blur, so a modest size is plenty. */
function bakeGarden() {
  const target = new THREE.WebGLRenderTarget(2048, 1024, { depthBuffer: false });
  target.texture.wrapS = THREE.RepeatWrapping;
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthTest: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv;\n${GARDEN_GLSL}
        void main() {
          float turn = (vUv.x - 0.5) * 6.2831853, rise = (vUv.y - 0.5) * 3.1415927;
          gl_FragColor = vec4(gardenAt(vec3(cos(rise) * cos(turn), sin(rise), cos(rise) * sin(turn))), 1.0);
        }`,
    }),
  );
  quad.frustumCulled = false;
  stage.add(quad);
  renderer.setRenderTarget(target);
  renderer.render(stage, lens);
  renderer.setRenderTarget(null);
  stage.remove(quad);
  quad.geometry.dispose();
  quad.material.dispose();
  return target.texture;
}
/** The garden as finished display colour, laid out like a map of the world. */
export const backdrop = bakeGarden();

/** `centred` keeps it round the camera. Otherwise it is being drawn for reflections, which are stored encoded. */
const gardenMaterial = (colour: string, centred: boolean) =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uBackdrop: { value: backdrop } },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * ${centred ? 'vec4(mat3(modelViewMatrix) * position, 1.0)' : 'modelViewMatrix * vec4(position, 1.0)'};
      }`,
    fragmentShader: `#include <common>
      uniform sampler2D uBackdrop; varying vec3 vDirection;
      vec3 gardenAt(vec3 d) { return texture2D(uBackdrop, equirectUv(d)).rgb; }
      void main() { vec3 d = normalize(vDirection); gl_FragColor = vec4(${colour}, 1.0); ${centred ? '' : '\n#include <encodings_fragment>\n'} }`,
  });
/** Drawn as it is rather than tone mapped, with a little noise to stop banding. */
const dome = new THREE.Mesh(domeGeo, gardenMaterial('gardenAt(d) + (rand(gl_FragCoord.xy) - 0.5) / 160.0', true));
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
/** Panels round the garden. Reflections of these are what make shell and eyes gleam. */
function studioReflections() {
  const panels = [
    panel(V3(-7, 11, 11), 8, 6, key.colour, 3.8),
    panel(V3(11, 6, 11), 5, 12, new THREE.Color(0.7, 0.8, 1), 1.9),
    panel(V3(-14, 5, -9), 8, 13, cool.colour, 4.2),
    panel(V3(14, -3, -7), 7, 12, warm.colour, 3.4),
    panel(V3(-12, -5, 9), 7, 7, new THREE.Color(0.55, 0.45, 1), 1.6),
    panel(V3(0, 18, -2), 15, 6, new THREE.Color(0.7, 0.78, 1), 2.4),
    // Light bounced off the grass.
    panel(V3(0, -14, 0.01), 30, 30, new THREE.Color(0.2, 0.34, 0.24), 0.4),
  ];
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(domeGeo, gardenMaterial(['3.0 * pow(gardenAt(d), vec3(2.2)) + vec3(0.03, 0.035, 0.05)', ...panels].join('\n + '), false)));
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.02, 0.1, 160);
  generator.dispose();
  return texture;
}
scene.environment = studioReflections();

// The rims reach solid things through the reflections above, so only the main one needs to be a light.
const lamp = new THREE.DirectionalLight(key.colour, key.power);
scene.add(lamp, lamp.target);
lamp.castShadow = true;
const REACH = 3.6;
Object.assign(lamp.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 1, far: 26 });
lamp.shadow.bias = -0.0005;
lamp.shadow.normalBias = 0.012;
lamp.shadow.radius = 2;

/** Three.js makes the shadow map itself, at the right size; its typings hide that. */
const shadow = lamp.shadow as unknown as { map: THREE.WebGLRenderTarget | null };
onQuality((q) => {
  lamp.shadow.mapSize.set(q.shadow, q.shadow);
  shadow.map?.dispose();
  shadow.map = null;
});

const [across, along] = [V3(), V3()];
new THREE.Matrix4().lookAt(key.towards, V3(), V3(0, 1, 0)).extractBasis(across, along, V3());
/** The shadow follows the action in whole texels, so that its edges do not crawl. */
export function lightAround(middle: THREE.Vector3) {
  const texel = (2 * REACH) / lamp.shadow.mapSize.x;
  lamp.target.position.copy(middle);
  [across, along].forEach((axis) => {
    const place = middle.dot(axis);
    lamp.target.position.addScaledVector(axis, Math.round(place / texel) * texel - place);
  });
  lamp.position.copy(key.towards).multiplyScalar(12).add(lamp.target.position);
}
