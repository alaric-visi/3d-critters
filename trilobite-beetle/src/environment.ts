/** Everything around the log: light, the blurred forest beyond it, the leaf litter below, and reflections. */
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

/** Out-of-focus forest at dusk, wrapped all the way round. Blur hides the low resolution. Below the horizon it is plain fog. */
function paintBackdrop() {
  const g = canvas2d(W, H);
  const field = g.createLinearGradient(0, 0, 0, H);
  (
    [
      [0, '#0b1a1c'],
      [0.28, '#12282a'],
      [0.44, '#1d3a36'],
      [0.5, '#1a322d'],
      [1, '#1a322d'],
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
  const trunk = (x: number, wide: number, tone: string, alpha: number) =>
    wrapped(x, 0, wide, rr(-0.03, 0.03), () => {
      const fill = g.createLinearGradient(-wide, 0, wide, 0);
      [0, 0.32, 0.68, 1].forEach((at, i) => fill.addColorStop(at, i === 0 || i === 3 ? `${tone}00` : tone));
      g.globalAlpha = alpha;
      g.fillStyle = fill;
      g.fillRect(-wide, -20, wide * 2, H * 0.62);
    });

  // Mist, then trunks from far to near, then undergrowth.
  for (let i = 0; i < 16; i++) blob(rnd() * W, rr(0.24, 0.48) * H, rr(70, 190), pick(['#3f7a6c', '#46735c', '#356a7a']), rr(0.12, 0.34), 0, rr(0.4, 0.9));
  for (let i = 0; i < 26; i++) trunk(rnd() * W, rr(6, 16), '#10201e', rr(0.25, 0.6));
  for (let i = 0; i < 9; i++) trunk(((i + rnd()) / 9) * W, rr(22, 52), '#070d0c', rr(0.7, 0.95));
  for (let i = 0; i < 60; i++)
    blob(rnd() * W, rr(0.4, 0.5) * H, rr(30, 80), pick(['#12261a', '#0d1c14', '#1a3018']), rr(0.25, 0.7), 0.2, rr(0.1, 0.25), rr(-1.2, 1.2));
  // Gaps in the leaves become discs.
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 90; i++) blob(rnd() * W, rr(0.03, 0.44) * H, rr(3, 12), pick(['#7fb8a0', '#a9c98a', '#6fa8b8', '#d8c48a']), rr(0.04, 0.2), 0.75);
  // The ground fades into the same fog.
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  const fog = `#${FOG.color.getHexString()}`;
  const ground = g.createLinearGradient(0, H * 0.485, 0, H * 0.52);
  ground.addColorStop(0, `${fog}00`);
  ground.addColorStop(1, fog);
  g.fillStyle = ground;
  g.fillRect(0, H * 0.485, W, H);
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
  // A gap in the canopy.
  { from: V3(4, 12, 5), size: [0.42, 0.26], colour: [4.2, 3.9, 3.3] },
  { from: V3(-3, 12, -6), size: [0.7, 0.2], colour: [0.7, 1, 0.95] },
  // Cool and warm edges, from low on either side.
  { from: V3(-14, 4, -7), size: [0.22, 0.4], colour: [0.6, 2.3, 3] },
  { from: V3(13, 3, -8), size: [0.18, 0.34], colour: [2.6, 0.8, 1.7] },
  { from: V3(-8, 5, 13), size: [0.4, 0.14], colour: [0.8, 0.9, 0.9] },
];

/** The forest, plus bright panels. Reflections of these are what give the armour its shine. */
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
        vec3 forest = texture2D(map, vUv).rgb;
        vec3 light = forest * forest * 2.2 + vec3(0.03, 0.02, 0.012) * smoothstep(0.1, -0.5, way.y);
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

/* ---------- floor ---------- */

/** Leaf litter, far below and out of focus. */
function paintLitter() {
  const size = 512;
  const g = canvas2d(size, size);
  g.fillStyle = '#1a130c';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) {
    const [x, y, long] = [rnd() * size, rnd() * size, rr(22, 52)];
    const [turn, tone, alpha] = [rnd() * TAU, pick(['#8a5426', '#6b4218', '#4e5220', '#a56a30', '#33261a']), rr(0.25, 0.7)];
    for (const [dx, dy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
      g.save();
      g.translate(x + dx, y + dy);
      g.rotate(turn);
      g.scale(1, 0.4);
      const fill = g.createRadialGradient(0, 0, 0, 0, 0, long);
      fill.addColorStop(0, tone);
      fill.addColorStop(0.6, tone);
      fill.addColorStop(1, `${tone}00`);
      g.globalAlpha = alpha;
      g.fillStyle = fill;
      g.fillRect(-long, -long, long * 2, long * 2);
      g.restore();
    }
  }
  return g.canvas;
}
const TILE = 13;
const litterMap = new THREE.CanvasTexture(paintLitter());
litterMap.encoding = THREE.sRGBEncoding;
litterMap.wrapS = litterMap.wrapT = THREE.RepeatWrapping;
litterMap.anisotropy = 4;
const FLOOR_SIZE = 140;
litterMap.repeat.set(FLOOR_SIZE / TILE, FLOOR_SIZE / TILE);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE), new THREE.MeshLambertMaterial({ map: litterMap }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -5.6;
floor.renderOrder = LAYER.floor;
scene.add(floor);
/** The floor slides past with the log. */
export const moveFloor = (scroll: number) => (litterMap.offset.y = -(scroll / TILE) % 1);

/* ---------- lights ---------- */

/** A little sky above, and warmth bounced off the wood below. */
scene.add(new THREE.HemisphereLight(0xa8d4dc, 0x4a3018, 0.3));

/** The only light with a direction. Coloured rims come from the reflections, which cost nothing extra. */
const key = new THREE.DirectionalLight(0xffeccf, 1.7);
key.position.set(4.6, 7, 3.4);
key.castShadow = true;
const REACH = 2.6;
Object.assign(key.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 2, far: 16 });
key.shadow.bias = -0.0008;
key.shadow.normalBias = 0.015;
key.shadow.radius = 2.5;
scene.add(key);

onQuality(({ shadow }) => {
  key.shadow.mapSize.set(shadow, shadow);
  // Three.js makes a new map at the right size once the old one is gone; its typings do not say so.
  const holder = key.shadow as unknown as { map: THREE.WebGLRenderTarget | null };
  holder.map?.dispose();
  holder.map = null;
});
