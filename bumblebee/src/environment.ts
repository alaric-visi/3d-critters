/** Everything around the subject: woodland light, blurred backdrop, reflections and drifting pollen. */
import * as THREE from 'three';
import { onQuality } from './quality';
import { FOG, renderer, scene, uPixel, uTime } from './scene';
import { canvas2d } from './textures';
import { TAU, V3, makeRng } from './utils';

const { rnd, rr, pick } = makeRng(4021);

/** Low sun, which casts the shadow; a gold rim and a cool rim pick out the outline. Hair uses the same list. */
export const LIGHTS = [
  { from: V3(4, 9, 5), colour: new THREE.Color(1, 0.88, 0.68), power: 1.75 },
  { from: V3(-6, 3, -2), colour: new THREE.Color(1, 0.7, 0.28), power: 0.6 },
  { from: V3(6, 2.5, -5), colour: new THREE.Color(0.42, 0.62, 1), power: 0.7 },
];

/* ---------- backdrop ---------- */

/** Where the key light's direction falls across the backdrop. */
const SUN_AT = 1 - Math.atan2(LIGHTS[0].from.z, LIGHTS[0].from.x) / TAU - 0.5;

/** Out-of-focus woodland, wrapped all the way round. Blur hides the low resolution. */
function paintBackdrop() {
  const w = 1024;
  const h = 512;
  const g = canvas2d(w, h);
  const sky = g.createLinearGradient(0, 0, 0, h);
  (
    [
      [0, '#5a6c44'],
      [0.25, '#3a4a2a'],
      [0.42, '#343a22'],
      [0.5, '#2b2c1c'],
      [1, '#0d0b07'],
    ] as const
  ).forEach(([at, colour]) => sky.addColorStop(at, colour));
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  /** Calls back for every copy needed to make the wrap invisible. */
  const wrapped = (x: number, reach: number, draw: (x: number) => void) =>
    [x, x - w, x + w].filter((cx) => cx + reach > 0 && cx - reach < w).forEach(draw);
  const disc = (x: number, y: number, r: number, colour: string, alpha: number, edge: number) =>
    wrapped(x, r, (cx) => {
      const fill = g.createRadialGradient(cx, y, 0, cx, y, r);
      fill.addColorStop(0, colour);
      fill.addColorStop(edge, colour);
      fill.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = alpha;
      g.fillStyle = fill;
      g.fillRect(cx - r, y - r, r * 2, r * 2);
    });
  // The low sun glows through the trees on the side the key light comes from.
  disc(w * SUN_AT, h * 0.44, 300, '#8a7a3c', 0.55, 0);
  disc(w * SUN_AT, h * 0.4, 130, '#d8b468', 0.4, 0);
  // Trunks, soft at both edges.
  for (let i = 0; i < 26; i++) {
    const half = rr(8, 34);
    wrapped(rnd() * w, half, (x) => {
      const bark = g.createLinearGradient(x - half, 0, x + half, 0);
      bark.addColorStop(0, 'rgba(12,11,7,0)');
      bark.addColorStop(0.5, 'rgba(12,11,7,1)');
      bark.addColorStop(1, 'rgba(12,11,7,0)');
      g.globalAlpha = rr(0.25, 0.6);
      g.fillStyle = bark;
      g.fillRect(x - half, 0, half * 2, h * 0.52);
    });
  }
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 60; i++)
    disc(rnd() * w, rr(0.15, 0.5) * h, rr(30, 120), pick(['#2c4218', '#4a4a16', '#5c4416', '#1c3a24']), rr(0.12, 0.34), 0);
  for (let i = 0; i < 520; i++)
    disc(rnd() * w, (0.49 - 0.42 * rnd() ** 1.6) * h, rr(2, 10), pick(['#8fae48', '#d8b65a', '#f0d890', '#6f9a4a', '#c98f3c']), 0.4 * rnd() ** 2, 0.75);
  return g.canvas;
}

const backdropMap = new THREE.CanvasTexture(paintBackdrop());
backdropMap.encoding = THREE.sRGBEncoding;
backdropMap.wrapS = THREE.RepeatWrapping;

const domeGeo = new THREE.SphereGeometry(60, 48, 32);
/** Drawn directly rather than tone mapped, melting into the fog where it meets the ground. */
const dome = new THREE.Mesh(
  domeGeo,
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { map: { value: backdropMap }, uFogColour: { value: FOG.color } },
    vertexShader: `
      varying vec2 vUv;
      varying float vUp;
      void main() {
        vUv = uv;
        vUp = normalize(position).y;
        gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D map;
      uniform vec3 uFogColour;
      varying vec2 vUv;
      varying float vUp;
      void main() {
        float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        vec3 c = mix(uFogColour, texture2D(map, vUv).rgb, smoothstep(-0.01, 0.075, vUp));
        gl_FragColor = vec4(c + (noise - 0.5) / 255.0, 1.0);
      }`,
  }),
);
dome.frustumCulled = false;
// After everything solid, so covered pixels are skipped.
dome.renderOrder = 100;
scene.add(dome);

/* ---------- reflections and lights ---------- */

/** Bright gaps in the canopy around a dim wood. Reflections of these are what make honey and eyes gleam. */
function woodlandReflections() {
  const room = new THREE.Scene();
  const surroundings = new THREE.MeshBasicMaterial({ map: backdropMap, side: THREE.BackSide, color: new THREE.Color(2.2, 2.1, 2) });
  room.add(new THREE.Mesh(domeGeo, surroundings));
  const gap = (at: THREE.Vector3, w: number, h: number, colour: THREE.Color, power: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: colour.clone().multiplyScalar(power), side: THREE.DoubleSide }),
    );
    m.position.copy(at);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  const [key, gold, cool] = LIGHTS;
  gap(V3(8, 17, 10), 8, 6, key.colour, 8);
  gap(V3(-12, 10, 9), 4, 9, new THREE.Color(0.9, 0.95, 1), 2.4);
  gap(V3(-16, 6, -6), 6, 11, gold.colour, 3.5);
  gap(V3(14, 5, -11), 6, 11, cool.colour, 3.5);
  gap(V3(0, 20, -8), 16, 4, new THREE.Color(0.85, 0.95, 1), 3);
  gap(V3(0, -14, 0), 30, 30, new THREE.Color(0.3, 0.2, 0.1), 0.6);
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.02, 0.1, 100);
  generator.dispose();
  return texture;
}
scene.environment = woodlandReflections();

// The rims reach solid things through the reflections above, so only the sun needs to be a light.
const [sun] = LIGHTS;
const key = new THREE.DirectionalLight(sun.colour, sun.power);
key.position.copy(sun.from);
scene.add(key);
key.castShadow = true;
Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 });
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
/** Lets hair sample the sun's shadow. Call `refresh` just before drawing. */
export const keyShadow = {
  uniforms: { uShadowMap, uShadowMatrix: { value: shadow.matrix } },
  refresh: () => (uShadowMap.value = shadow.map?.texture ?? null),
};

/* ---------- drifting pollen ---------- */

function addMotes(count: number) {
  const seeds = new Float32Array(count * 4);
  const at = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    at.set([rr(-7, 7), rr(-1.2, 4), rr(-7, 7)], i * 3);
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
          vTint = vec4(mix(vec3(1.0, 0.82, 0.45), vec3(0.85, 1.0, 0.6), step(0.75, seed.w)), near * twinkle * 0.55 * min(1.0, 0.02 / size));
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
addMotes(190);
