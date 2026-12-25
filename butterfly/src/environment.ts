/** Everything around the subject: moonlight, a blurred night garden, reflections and drifting pollen. */
import * as THREE from 'three';
import { onQuality } from './quality';
import { renderer, scene, uPixel, uTime } from './scene';
import { canvas2d } from './textures';
import { TAU, V3, makeRng } from './utils';

const { rnd, rr, pick } = makeRng(4021);

/** The moon, which casts the shadow; a cyan rim and a pink rim pick out the outline. Hair uses the same list. */
export const LIGHTS = [
  { from: V3(4, 8, 6), colour: new THREE.Color(1, 0.94, 0.86), power: 1.5 },
  { from: V3(-6, 3, -4), colour: new THREE.Color(0.2, 0.75, 1), power: 0.8 },
  { from: V3(6, 0.5, -4), colour: new THREE.Color(1, 0.22, 0.65), power: 0.6 },
];

/* ---------- backdrop ---------- */

/** Out-of-focus garden at night, wrapped all the way round. Blur hides the low resolution. */
function paintBackdrop() {
  const w = 1024;
  const h = 512;
  const g = canvas2d(w, h);
  const sky = g.createLinearGradient(0, 0, 0, h);
  (
    [
      [0, '#2c2358'],
      [0.28, '#1e1540'],
      [0.48, '#140f2a'],
      [0.62, '#0c0a18'],
      [1, '#05040a'],
    ] as const
  ).forEach(([at, colour]) => sky.addColorStop(at, colour));
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  /** Soft disc, repeated past the edges to make the wrap invisible. `edge` is how much of it stays solid. */
  const disc = (x: number, y: number, r: number, colour: string, alpha: number, edge: number, squash = 1) =>
    [x, x - w, x + w].forEach((cx) => {
      if (cx + r < 0 || cx - r > w) return;
      const fill = g.createRadialGradient(0, 0, 0, 0, 0, r);
      fill.addColorStop(0, colour);
      fill.addColorStop(edge, colour);
      fill.addColorStop(1, 'rgba(0,0,0,0)');
      g.save();
      g.translate(cx, y);
      g.scale(1, squash);
      g.globalAlpha = alpha;
      g.fillStyle = fill;
      g.fillRect(-r, -r, r * 2, r * 2);
      g.restore();
    });

  g.globalCompositeOperation = 'lighter';
  // Banks of foliage and colour.
  for (let i = 0; i < 60; i++)
    disc(rnd() * w, rr(0.3, 0.8) * h, rr(40, 130), pick(['#0e3a30', '#123a4a', '#2c1a52', '#3a1444', '#17401f']), rr(0.12, 0.3), 0);
  for (let i = 0; i < 14; i++) disc(rnd() * w, rr(0.1, 0.35) * h, rr(90, 190), pick(['#3a2a80', '#1c3f78', '#5a1f68']), rr(0.15, 0.3), 0);
  // Other coneflowers, far out of focus: a pale stem, a pink skirt and an orange crown.
  for (let i = 0; i < 34; i++) {
    const [x, y, r] = [rnd() * w, rr(0.5, 0.68) * h, rr(5, 13)];
    const alpha = rr(0.2, 0.42);
    for (let k = 0; k < 9; k++) disc(x + k * 0.4, y + r * (1 + k * 0.7), r * 0.3, '#1d4a2c', alpha * 0.4, 0);
    disc(x, y + r * 0.35, r * 1.35, '#a02c74', alpha, 0.1, 0.75);
    disc(x, y - r * 0.4, r * 0.75, '#c8601c', alpha, 0.3, 0.7);
  }
  // Points of light spread into discs.
  for (let i = 0; i < 340; i++)
    disc(rnd() * w, (0.12 + 0.6 * rnd()) * h, rr(1.5, 8), pick(['#5a8fd8', '#9a6ae0', '#d86ab0', '#58c0b0', '#d8a860']), 0.35 * rnd() ** 2, 0.75);
  return g.canvas;
}

const backdropMap = new THREE.CanvasTexture(paintBackdrop());
backdropMap.encoding = THREE.sRGBEncoding;
backdropMap.wrapS = THREE.RepeatWrapping;

const domeGeo = new THREE.SphereGeometry(60, 48, 32);
/** Drawn directly rather than tone mapped. Four half-texel taps smooth away the canvas's own dither, and noise stops banding. */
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
      vec3 tap(float x, float y) { return texture2D(map, vUv + vec2(x, y) / vec2(1024.0, 512.0)).rgb; }
      void main() {
        float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor = vec4(0.25 * (tap(-0.5, -0.5) + tap(0.5, -0.5) + tap(-0.5, 0.5) + tap(0.5, 0.5)) + (noise - 0.5) / 255.0, 1.0);
      }`,
  }),
);
dome.frustumCulled = false;
// After everything solid, so covered pixels are skipped.
dome.renderOrder = 100;
scene.add(dome);

/* ---------- reflections and lights ---------- */

/** Bright panels around a dim room. Reflections of these are what make wings and eyes gleam. */
function studioReflections() {
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ map: backdropMap, side: THREE.BackSide, color: new THREE.Color(2.4, 2.4, 2.4) })));
  const panel = (at: THREE.Vector3, w: number, h: number, colour: THREE.Color, power: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: colour.clone().multiplyScalar(power), side: THREE.DoubleSide }),
    );
    m.position.copy(at);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  const [key, cool, pink] = LIGHTS;
  panel(V3(8, 15, 11), 9, 6, key.colour, 7);
  panel(V3(-13, 9, 9), 4, 13, new THREE.Color(0.75, 0.85, 1), 2.6);
  panel(V3(-15, 6, -10), 6, 14, cool.colour, 4.5);
  panel(V3(15, 1, -9), 6, 11, pink.colour, 3.5);
  panel(V3(0, 19, -8), 16, 4, new THREE.Color(0.75, 0.8, 1), 3.2);
  panel(V3(0, -16, 4), 16, 16, new THREE.Color(0.5, 0.25, 0.8), 0.7);
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.02, 0.1, 100);
  generator.dispose();
  return texture;
}
scene.environment = studioReflections();

// The rims reach solid things through the reflections above, so only the moon needs to be a light.
const [moon] = LIGHTS;
const key = new THREE.DirectionalLight(moon.colour, moon.power);
key.position.copy(moon.from);
scene.add(key);
key.castShadow = true;
Object.assign(key.shadow.camera, { left: -4.6, right: 4.6, top: 4, bottom: -4, near: 1, far: 22 });
key.shadow.bias = -0.0006;
key.shadow.normalBias = 0.02;
key.shadow.radius = 2.5;

/** Three.js makes the shadow map itself, at the right size; its typings hide that. */
const shadow = key.shadow as unknown as { map: THREE.WebGLRenderTarget | null; matrix: THREE.Matrix4 };
onQuality((q) => {
  key.shadow.mapSize.set(q.shadow, q.shadow);
  shadow.map?.dispose();
  shadow.map = null;
});
const uShadowMap: { value: THREE.Texture | null } = { value: null };
/** Lets hair sample the moon's shadow. Call `refresh` just before drawing. */
export const keyShadow = {
  uniforms: { uShadowMap, uShadowMatrix: { value: shadow.matrix } },
  refresh: () => (uShadowMap.value = shadow.map?.texture ?? null),
};

/* ---------- drifting pollen ---------- */

function addMotes(count: number) {
  const seeds = new Float32Array(count * 4);
  const at = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    at.set([rr(-8, 8), rr(-5, 5), rr(-8, 8)], i * 3);
    seeds.set([rnd() * TAU, rr(0.4, 1.4), rr(0.006, 0.018), rnd()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
  const motes = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime, uPixel },
      vertexShader: `
        attribute vec4 seed;
        uniform float uTime, uPixel;
        varying vec4 vTint;
        void main() {
          float t = uTime * 0.12 * seed.y;
          vec3 p = position + vec3(sin(t + seed.x), 0.6 * sin(t * 0.7 + seed.x * 2.0), cos(t * 0.8 + seed.x)) * 0.8;
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          float near = smoothstep(0.6, 1.8, -view.z);
          float blur = abs(-view.z - 8.0) * 0.005;
          float size = seed.z + blur;
          float twinkle = 0.6 + 0.4 * sin(uTime * seed.y * 1.6 + seed.x);
          vTint = vec4(mix(vec3(1.0, 0.86, 0.6), vec3(1.0, 0.6, 0.9), step(0.6, seed.w)), near * twinkle * 0.55 * min(1.0, 0.02 / size));
          gl_PointSize = clamp(2.0 * size / (-view.z * uPixel), 1.5, 64.0);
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
  motes.frustumCulled = false;
  motes.renderOrder = 10;
  scene.add(motes);
}
addMotes(260);
