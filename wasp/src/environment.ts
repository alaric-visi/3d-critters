/** Everything around the fence: light, the blurred meadow at dusk beyond it, and reflections. */
import * as THREE from 'three';
import { onQuality } from './quality';
import { FOG, LAYER, renderer, scene } from './scene';
import { AROUND, uAround } from './surface';
import { canvas2d } from './textures';
import { TAU, V3, glsl, glslVec, makeRng, type Rgb } from './utils';

const { rnd, rr, pick } = makeRng(4021);

/* ---------- backdrop ---------- */

const W = 1024;
const H = 512;

/** Where the sun is setting, as a fraction of the way round. */
const SUN = 0.36;
/** Out-of-focus meadow at dusk, wrapped all the way round. Blur hides the low resolution. */
function paintBackdrop() {
  const g = canvas2d(W, H);
  const field = g.createLinearGradient(0, 0, 0, H);
  (
    [
      [0, '#0a1626'],
      [0.25, '#13283c'],
      [0.4, '#28485a'],
      [0.475, '#4a6468'],
      [0.5, '#4a6152'],
      [0.56, '#31492f'],
      [0.72, '#1d2f1c'],
      [1, '#101a10'],
    ] as const
  ).forEach(([at, tone]) => field.addColorStop(at, tone));
  g.fillStyle = field;
  g.fillRect(0, 0, W, H);

  /** Draws something and its copies past the edges, to make the wrap invisible. */
  const wrapped = (x: number, y: number, r: number, turn: number, paint: () => void) =>
    [x, x - W, x + W].forEach((cx) => {
      if (cx + r < 0 || cx - r > W) return;
      g.save();
      g.translate(cx, y);
      g.rotate(turn);
      paint();
      g.restore();
    });
  /** Soft shape. `edge` is how much of it stays solid. */
  const blob = (x: number, y: number, r: number, tone: string, alpha: number, edge: number, squash = 1, turn = 0) =>
    wrapped(x, y, r, turn, () => {
      const fill = g.createRadialGradient(0, 0, 0, 0, 0, r);
      fill.addColorStop(0, tone);
      fill.addColorStop(edge, tone);
      fill.addColorStop(1, `${tone}00`);
      g.scale(1, squash);
      g.globalAlpha = alpha;
      g.fillStyle = fill;
      g.fillRect(-r, -r, r * 2, r * 2);
    });

  // Afterglow, banks of cloud, then hedges and trees from far to near, and the grass in front of them.
  blob(SUN * W, 0.47 * H, 330, '#c9773a', 0.55, 0, 0.42);
  blob(SUN * W, 0.475 * H, 170, '#f2b060', 0.6, 0, 0.36);
  for (let i = 0; i < 22; i++) blob(rnd() * W, rr(0.1, 0.4) * H, rr(60, 200), pick(['#3a5a70', '#56606a', '#6a5a5c', '#284a5e']), rr(0.1, 0.32), 0, rr(0.12, 0.3), rr(-0.08, 0.08));
  for (let i = 0; i < 40; i++) blob(rnd() * W, rr(0.45, 0.49) * H, rr(26, 70), pick(['#1b3230', '#22382e', '#182a2c']), rr(0.5, 0.9), 0.3, rr(0.4, 0.8));
  for (let i = 0; i < 90; i++) blob(rnd() * W, rr(0.51, 0.66) * H, rr(20, 70), pick(['#4a6a30', '#2c4a26', '#6a7634', '#223a1e', '#8a7c3c']), rr(0.16, 0.5), 0.1, rr(0.2, 0.5));
  // The low sun catches the seed heads beneath it.
  blob(SUN * W, 0.53 * H, 300, '#a8713a', 0.5, 0, 0.3);
  for (let i = 0; i < 150; i++) blob(rnd() * W, rr(0.5, 0.74) * H, rr(30, 90), pick(['#2c4420', '#3f5a28', '#55602c', '#16240f']), rr(0.08, 0.26), 0.2, rr(0.05, 0.1), Math.PI / 2 + rr(-0.3, 0.3));
  // Points of light out of focus become discs: gaps in the hedge, flowers, dew.
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 70; i++) {
    const near = (rnd() + rnd() + rnd()) / 3 - 0.5;
    blob((SUN + near * 0.9) * W, rr(0.4, 0.5) * H, rr(4, 15), pick(['#ffbe6e', '#ff9a4a', '#ffd9a0']), rr(0.06, 0.26), 0.8);
  }
  for (let i = 0; i < 150; i++) blob(rnd() * W, rr(0.5, 0.68) * H, rr(3, 12), pick(['#c8d88a', '#e8d070', '#9ab8a8', '#d89ab0']), rr(0.04, 0.17), 0.8);
  return g.canvas;
}

const backdropMap = new THREE.CanvasTexture(paintBackdrop());
backdropMap.encoding = THREE.sRGBEncoding;
backdropMap.wrapS = THREE.RepeatWrapping;

const domeGeo = new THREE.SphereGeometry(80, 48, 32);
/** Drawn directly rather than tone mapped. Noise stops banding. */
const dome = new THREE.Mesh(
  domeGeo,
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { map: { value: backdropMap } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D map;
      varying vec2 vUv;
      vec3 tap(float x, float y) { return texture2D(map, vUv + vec2(x, y) / vec2(${W}.0, ${H}.0)).rgb; }
      void main() {
        float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor = vec4(0.25 * (tap(-0.7, -0.7) + tap(0.7, -0.7) + tap(-0.7, 0.7) + tap(0.7, 0.7)) + (noise - 0.5) / 255.0, 1.0);
      }`,
  }),
);
dome.frustumCulled = false;
dome.renderOrder = LAYER.backdrop;
scene.add(dome);
scene.background = FOG.color;

/* ---------- reflections ---------- */

interface Panel {
  from: THREE.Vector3;
  /** How far it spreads from its middle, as a tangent of the angle. */
  size: readonly [width: number, height: number];
  colour: Rgb;
}
const PANELS: readonly Panel[] = [
  // The bright sky above the sunset, and a paler one opposite.
  { from: V3(6, 9, 4), size: [0.5, 0.26], colour: [4.4, 3.7, 2.8] },
  { from: V3(-4, 12, -6), size: [0.75, 0.24], colour: [0.6, 0.95, 1.25] },
  // Cool and warm edges, from low on either side.
  { from: V3(-14, 4, -5), size: [0.2, 0.42], colour: [0.5, 1.5, 2.6] },
  { from: V3(12, 2.5, -9), size: [0.24, 0.3], colour: [3.2, 1.5, 0.5] },
  { from: V3(-7, 6, 13), size: [0.42, 0.14], colour: [0.75, 0.9, 1.05] },
];

/** The meadow, plus bright panels. Reflections of these are what give the armour its shine. */
function reflections() {
  const room = new THREE.Scene();
  const lights = PANELS.map(
    ({ from, size, colour }) => `light += panel(way, ${glslVec(from.clone().normalize().toArray())}, ${glslVec(size)}, ${glslVec(colour)});`,
  );
  const walls = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { map: { value: backdropMap } },
    vertexShader: 'varying vec3 vWay; varying vec2 vUv; void main() { vUv = uv; vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D map;
      varying vec3 vWay;
      varying vec2 vUv;
      vec3 panel(vec3 way, vec3 from, vec2 size, vec3 colour) {
        float ahead = dot(way, from);
        if (ahead <= 0.0) return vec3(0.0);
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), from));
        vec2 at = vec2(dot(way, right), dot(way, cross(from, right))) / ahead / size;
        return colour * exp(-dot(at, at));
      }
      void main() {
        vec3 way = normalize(vWay);
        vec3 meadow = texture2D(map, vUv).rgb;
        vec3 light = meadow * meadow * 2.0 + vec3(0.03, 0.02, 0.012) * smoothstep(0.1, -0.5, way.y);
        ${lights.join('\n')}
        gl_FragColor = vec4(light, 1.0);
        #include <encodings_fragment>
      }`,
  });
  room.add(new THREE.Mesh(domeGeo, walls));
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.03, 0.1, 100);
  generator.dispose();
  return texture;
}
const surroundings = reflections();
scene.environment = surroundings;

/** Fits nine smooth terms to the blurriest reflection, by drawing it unwrapped on a tiny map and reading that back. */
function fitAround() {
  const [w, h, most] = [32, 16, 4];
  const globe = new THREE.Mesh(
    domeGeo,
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      depthTest: false,
      defines: { ENVMAP_TYPE_CUBE_UV: '' },
      uniforms: { around: { value: surroundings } },
      vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D around;
        varying vec3 vWay;
        vec4 envMapTexelToLinear(vec4 texel) { return RGBEToLinear(texel); }
        #include <cube_uv_reflection_fragment>
        // The square root keeps dark tones apart in 8 bits.
        void main() { gl_FragColor = vec4(sqrt(textureCubeUV(around, normalize(vWay), 1.0).rgb / ${glsl(most)}), 1.0); }`,
    }),
  );
  globe.frustumCulled = false;
  const target = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
  const pixels = new Uint8Array(w * h * 4);
  renderer.setRenderTarget(target);
  renderer.render(new THREE.Scene().add(globe), new THREE.Camera());
  renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels);
  renderer.setRenderTarget(null);
  target.dispose();
  globe.material.dispose();

  const weights = new Float32Array(AROUND);
  uAround.value.forEach((sum) => sum.set(0, 0, 0));
  for (let j = 0, i = 0; j < h; j++)
    for (let k = 0; k < w; k++, i += 4) {
      // The same way round as the globe's texture coordinates.
      const [down, turn] = [(1 - (j + 0.5) / h) * Math.PI, ((k + 0.5) / w) * TAU];
      const [x, y, z] = [-Math.cos(turn) * Math.sin(down), Math.cos(down), Math.sin(turn) * Math.sin(down)];
      const light = V3(pixels[i], pixels[i + 1], pixels[i + 2]).divideScalar(255);
      light.multiply(light).multiplyScalar(most);
      [1, x, y, z, x * y, y * z, z * x, x * x - y * y, 3 * z * z - 1].forEach((term, n) => {
        uAround.value[n].addScaledVector(light, term * Math.sin(down));
        weights[n] += term * term * Math.sin(down);
      });
    }
  uAround.value.forEach((sum, n) => sum.divideScalar(weights[n]));
}
fitAround();

/* ---------- lights ---------- */

/** A little sky above, and green light off the meadow below. */
scene.add(new THREE.HemisphereLight(0xa8c8e8, 0x3c4420, 0.3));

/** The only light with a direction. Coloured rims come from the reflections, which cost nothing extra. */
const key = new THREE.DirectionalLight(0xffdcae, 1.6);
const FROM = V3(4.4, 6.2, 3.2);
key.castShadow = true;
/** Only the wasp casts a shadow, so the map need only hold her, and stays sharp. */
const REACH = 1.55;
Object.assign(key.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 2, far: 15 });
key.shadow.bias = -0.0008;
key.shadow.normalBias = 0.008;
key.shadow.radius = 2;
scene.add(key, key.target);
/** Keeps the light, and its shadow map, aimed at a point. */
export function lightFollows(at: THREE.Vector3) {
  key.target.position.copy(at);
  key.position.copy(at).add(FROM);
}

onQuality(({ shadow }) => {
  key.shadow.mapSize.set(shadow, shadow);
  // Three.js makes a new map at the right size once the old one is gone; its typings do not say so.
  const holder = key.shadow as unknown as { map: THREE.WebGLRenderTarget | null };
  holder.map?.dispose();
  holder.map = null;
});
