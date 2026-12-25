/**
 * VIEW
 * Solid things are drawn first, antialiased and in high dynamic range. Clouds, smoke and fire are drawn at half
 * size over the depths of the first picture. The two are joined with a soft glow, shafts of sunlight and the final
 * tone, in one pass to the page.
 */
import * as THREE from 'three';
import { cloudMaterial } from './clouds';
import { onQuality } from './quality';
import { camera, renderer, scene, SUN_DIR } from './scene';

const GLOW_LEVELS = 5;
/** Smoke, dust, fire and sparks. */
export const vapours = new THREE.Scene();
/** What soft-edged things need to fade out where they meet something solid. */
export const depthUniforms = {
  depths: { value: null as THREE.Texture | null },
  /** Near and far distances of the camera. */
  range: { value: new THREE.Vector2(camera.near, camera.far) },
  /** Size of a pixel of the half-size picture, as a fraction of it. */
  pixel: { value: new THREE.Vector2() },
};
export const DEPTH_GLSL = `
uniform sampler2D depths;
uniform vec2 range, pixel;
float distanceAt(vec2 uv) {
  float d = texture2D(depths, uv).r;
  return range.x * range.y / (range.y - d * (range.y - range.x));
}
`;

const stage = new THREE.Scene();
const lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
quad.frustumCulled = false;
stage.add(quad);

const pass = (body: string, options: THREE.ShaderMaterialParameters = {}, helpers = '') =>
  new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    ...options,
    uniforms: {
      ...depthUniforms,
      source: { value: null },
      texel: { value: new THREE.Vector2() },
      frame: { value: null },
      vapour: { value: null },
      shafts: { value: null },
      glow: { value: 0 },
      sun: { value: new THREE.Vector3() },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `${DEPTH_GLSL}
      uniform sampler2D source, frame, vapour, shafts; uniform vec2 texel; uniform float glow; uniform vec3 sun; varying vec2 vUv;
      vec3 tap(float x, float y) { return texture2D(source, vUv + texel * vec2(x, y)).rgb; }
      vec3 box(float r) { return 0.25 * (tap(-r, -r) + tap(r, -r) + tap(-r, r) + tap(r, r)); }
      ${helpers}
      void main() { ${body} }`,
  });

/**
 * Lays the half-size picture over the full one, borrowing only from neighbours at a similar distance. Where an edge
 * is antialiased against the sky, the part of the pixel that is solid (its alpha) and the part that is sky are
 * covered separately: otherwise clouds behind the dragon would undo the smoothing of its outline.
 */
const JOIN_GLSL = `
vec4 vapourAt(float here) {
  vec2 at = vUv / pixel - 0.5;
  vec2 base = floor(at), f = at - base;
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 corner = vec2(float(i & 1), float(i >> 1));
    vec2 uv = (base + corner + 0.5) * pixel;
    vec2 w = mix(1.0 - f, f, corner);
    float weight = (w.x * w.y + 0.002) / (0.02 + abs(distanceAt(uv) - here) / here);
    sum += weight * texture2D(vapour, uv);
    total += weight;
  }
  return sum / total;
}
/** Averaged over the pattern of the dither used to make them. */
vec3 shaftsHere() {
  vec2 r = pixel * 2.0;
  return 0.25 * (texture2D(shafts, vUv - r).rgb + texture2D(shafts, vUv + r).rgb + texture2D(shafts, vUv + vec2(r.x, -r.y)).rgb + texture2D(shafts, vUv + vec2(-r.x, r.y)).rgb);
}
vec3 joined() {
  vec4 solid = texture2D(frame, vUv);
  float here = distanceAt(vUv);
  if (solid.a < 0.01 || solid.a > 0.99) {
    vec4 v = vapourAt(here);
    return solid.rgb * (1.0 - v.a) + v.rgb;
  }
  vec4 sky = solid;
  for (int i = 0; i < 4; i++) {
    float side = float(i & 1) * 2.0 - 1.0;
    vec2 uv = vUv + (i < 2 ? vec2(side, 0.0) : vec2(0.0, side)) * 0.5 * pixel;
    vec4 beside = texture2D(frame, uv);
    if (beside.a < sky.a) sky = beside;
    here = min(here, distanceAt(uv));
  }
  vec4 before = vapourAt(here), behind = vapourAt(range.y);
  vec3 front = max(solid.rgb - (1.0 - solid.a) * sky.rgb, 0.0);
  return front * (1.0 - before.a) + solid.a * before.rgb + (1.0 - solid.a) * (sky.rgb * (1.0 - behind.a) + behind.rgb);
}
vec3 film(vec3 c) {
  c = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
}
`;
const pickBright = pass(`
  vec4 v = texture2D(vapour, vUv);
  vec3 c = min(box(1.0), vec3(12.0)) * (1.0 - v.a) + v.rgb;
  float peak = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(1.4, 4.5, peak), 1.0);`);
const shrink = pass('gl_FragColor = vec4(box(1.0), 1.0);');
const spread = pass('gl_FragColor = vec4(0.8 * box(0.75), 1.0);', { blending: THREE.AdditiveBlending, transparent: true });
/** Smears bright sky away from the sun, so whatever stands in front casts a shaft of shade. */
const castShafts = pass(`
  vec2 stride = (sun.xy - vUv) * 0.055;
  vec2 at = vUv + stride * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 sum = vec3(0.0);
  float strength = 1.0;
  for (int i = 0; i < 16; i++) {
    sum += strength * min(texture2D(source, at).rgb, vec3(3.0));
    strength *= 0.93;
    at += stride;
  }
  gl_FragColor = vec4(sum * sun.z / 16.0, 1.0);`);
const compose = pass(
  `
  vec2 d = vUv - 0.5;
  vec3 c = joined();
  if (glow > 0.0) c += glow * box(0.75) + 0.34 * shaftsHere();
  c *= 1.0 - 0.45 * smoothstep(0.14, 0.62, dot(d, d));
  c = film(c * 1.12);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (noise - 0.5) / 255.0, 1.0);`,
  {},
  JOIN_GLSL,
);

/* ---------- buffers ---------- */

/** Sixteen bits a channel, for high dynamic range. */
const HDR = { type: THREE.HalfFloatType, depthBuffer: false };

function makeBuffers(width: number, height: number) {
  const part = (n: number) => [Math.max(1, Math.ceil(width / n)), Math.max(1, Math.ceil(height / n))] as const;
  const small = (n: number) => new THREE.WebGLRenderTarget(...part(n), HDR);
  const frame = new THREE.WebGLMultisampleRenderTarget(width, height, { ...HDR, depthBuffer: true });
  frame.depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
  return { frame, vapour: small(2), shafts: small(4), glow: Array.from({ length: GLOW_LEVELS }, (_, i) => small(4 << i)) };
}
let buffers: ReturnType<typeof makeBuffers> | null = null;

function buffersFor({ width, height }: { width: number; height: number }) {
  if (buffers && buffers.frame.width === width && buffers.frame.height === height) return buffers;
  if (buffers) {
    buffers.frame.depthTexture.dispose();
    [buffers.frame, buffers.vapour, buffers.shafts, ...buffers.glow].forEach((target) => target.dispose());
  }
  return (buffers = makeBuffers(width, height));
}

/* ---------- drawing ---------- */

let glowStrength = 0;
onQuality((q) => (glowStrength = q.glow ? 0.16 : 0));

function run(material: THREE.ShaderMaterial, source: THREE.WebGLRenderTarget | null, target: THREE.WebGLRenderTarget | null) {
  if (source) {
    material.uniforms.source.value = source.texture;
    material.uniforms.texel.value.set(1 / source.width, 1 / source.height);
  }
  quad.material = material;
  renderer.setRenderTarget(target);
  renderer.render(stage, lens);
}

function drawVapours({ frame, vapour }: ReturnType<typeof makeBuffers>) {
  depthUniforms.depths.value = frame.depthTexture;
  depthUniforms.pixel.value.set(1 / vapour.width, 1 / vapour.height);
  const { depths, unproject, eye } = cloudMaterial.uniforms;
  depths.value = frame.depthTexture;
  unproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  eye.value.copy(camera.position);
  run(cloudMaterial, null, vapour);
  renderer.render(vapours, camera);
}

const sunAt = new THREE.Vector3();
/** Finds the sun in the picture. The shafts fade as it leaves. */
function aimShafts() {
  sunAt.copy(camera.position).addScaledVector(SUN_DIR, 100).project(camera);
  const ahead = sunAt.z < 1 ? 1 : 0;
  const outside = Math.max(Math.abs(sunAt.x), Math.abs(sunAt.y));
  castShafts.uniforms.sun.value.set(sunAt.x / 2 + 0.5, sunAt.y / 2 + 0.5, ahead * Math.max(0, Math.min(1, 1.6 - outside)));
}

function drawGlow({ frame, vapour, shafts, glow }: ReturnType<typeof makeBuffers>) {
  pickBright.uniforms.vapour.value = vapour.texture;
  run(pickBright, frame, glow[0]);
  aimShafts();
  run(castShafts, glow[0], shafts);
  for (let i = 1; i < GLOW_LEVELS; i++) run(shrink, glow[i - 1], glow[i]);
  for (let i = GLOW_LEVELS - 1; i > 0; i--) run(spread, glow[i], glow[i - 1]);
}

export function drawFrame() {
  const all = buffersFor(renderer.domElement);
  renderer.autoClear = true;
  renderer.setRenderTarget(all.frame);
  renderer.render(scene, camera);
  renderer.autoClear = false;
  drawVapours(all);
  if (glowStrength > 0) drawGlow(all);
  compose.uniforms.frame.value = all.frame.texture;
  compose.uniforms.vapour.value = all.vapour.texture;
  compose.uniforms.shafts.value = all.shafts.texture;
  compose.uniforms.glow.value = glowStrength;
  run(compose, all.glow[0], null);
}
