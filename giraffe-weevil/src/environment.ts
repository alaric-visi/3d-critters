/** Everything around the subject: light, a blurred forest at dusk, reflections and drifting specks. */
import * as THREE from 'three';
import { onQuality } from './quality';
import { renderer, scene, uPixel, uTime } from './scene';
import { canvas2d } from './textures';
import { TAU, V3, makeRng } from './utils';

const { rnd, rr, pick } = makeRng(4021);

/** The key light casts the shadow; a cyan rim and an orange rim pick out the outline. Hair uses the same list. */
export const LIGHTS = [
  { from: V3(4, 8, 6), colour: new THREE.Color(1, 0.96, 0.88), power: 1.7 },
  { from: V3(-6, 3, -4), colour: new THREE.Color(0.2, 0.8, 1), power: 0.7 },
  { from: V3(6, -1, -3), colour: new THREE.Color(1, 0.45, 0.2), power: 0.5 },
];

/* ---------- backdrop ---------- */

/** Out-of-focus forest, wrapped all the way round. Blur hides the low resolution. */
function paintBackdrop() {
  const w = 1024;
  const h = 512;
  const g = canvas2d(w, h);
  const sky = g.createLinearGradient(0, 0, 0, h);
  (
    [
      [0, '#31486a'],
      [0.25, '#1c3340'],
      [0.45, '#10241f'],
      [0.62, '#0a1611'],
      [1, '#040705'],
    ] as const
  ).forEach(([at, colour]) => sky.addColorStop(at, colour));
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  /** Soft shape, repeated past the edges to make the wrap invisible. `edge` is how much of it stays solid. */
  const disc = (x: number, y: number, r: number, colour: string, alpha: number, edge: number, squash = 1, turn = 0) =>
    [x, x - w, x + w].forEach((cx) => {
      if (cx + r < 0 || cx - r > w) return;
      const fill = g.createRadialGradient(0, 0, 0, 0, 0, r);
      fill.addColorStop(0, colour);
      fill.addColorStop(edge, colour);
      fill.addColorStop(1, 'rgba(0,0,0,0)');
      g.save();
      g.translate(cx, y);
      g.rotate(turn);
      g.scale(1, squash);
      g.globalAlpha = alpha;
      g.fillStyle = fill;
      g.fillRect(-r, -r, r * 2, r * 2);
      g.restore();
    });

  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 70; i++)
    disc(rnd() * w, rr(0.2, 0.85) * h, rr(40, 130), pick(['#14401f', '#0f3a30', '#27451a', '#3a4a18', '#123a44']), rr(0.12, 0.32), 0);
  // Gaps in the canopy.
  for (let i = 0; i < 16; i++) disc(rnd() * w, rr(0.05, 0.3) * h, rr(60, 150), pick(['#3d6a7a', '#6a7a3a', '#7a5a30']), rr(0.12, 0.3), 0);
  // Broad leaves, some lit from behind, some dark against the light.
  for (let i = 0; i < 90; i++) disc(rnd() * w, rr(0.25, 0.8) * h, rr(18, 60), pick(['#2f6a24', '#4a7d22', '#1f5a3a']), rr(0.08, 0.22), 0.35, rr(0.2, 0.4), rnd() * TAU);
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 50; i++) disc(rnd() * w, rr(0.3, 0.9) * h, rr(25, 80), '#040a06', rr(0.15, 0.4), 0.3, rr(0.15, 0.35), rnd() * TAU);
  g.globalCompositeOperation = 'lighter';
  // Points of light spread into discs.
  for (let i = 0; i < 380; i++)
    disc(rnd() * w, (0.08 + 0.55 * rnd()) * h, rr(1.5, 9), pick(['#8fc25a', '#c8c870', '#6ab8a0', '#d8a050', '#70a8d0']), 0.3 * rnd() ** 2, 0.55);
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

/** Bright panels around a dim forest. Reflections of these are what make the shell look glossy. */
function studioReflections() {
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ map: backdropMap, side: THREE.BackSide, color: new THREE.Color(1.8, 1.8, 1.8) })));
  const panel = (at: THREE.Vector3, w: number, h: number, colour: THREE.Color, power: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: colour.clone().multiplyScalar(power), side: THREE.DoubleSide }),
    );
    m.position.copy(at);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  const [key, cool, warm] = LIGHTS;
  panel(V3(8, 15, 11), 9, 6, key.colour, 7);
  panel(V3(-13, 9, 9), 4, 13, new THREE.Color(0.75, 0.85, 1), 2.6);
  panel(V3(-15, 6, -10), 6, 14, cool.colour, 4.5);
  panel(V3(15, -2, -9), 6, 11, warm.colour, 3.5);
  panel(V3(0, 19, -8), 16, 4, new THREE.Color(0.8, 0.9, 1), 3.2);
  panel(V3(0, -16, 4), 16, 16, new THREE.Color(0.25, 0.45, 0.15), 0.8);
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.035, 0.1, 100);
  generator.dispose();
  return texture;
}
scene.environment = studioReflections();

// The rims reach solid things through the reflections above, so only the key needs to be a light.
const [sun] = LIGHTS;
const key = new THREE.DirectionalLight(sun.colour, sun.power);
// Centred on the working leaf, so the whole shadow map is spent where the animal goes.
key.target.position.set(0, 0, 2.3);
key.position.copy(sun.from).add(key.target.position);
key.castShadow = true;
Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 3.2, bottom: -3.2, near: 1, far: 20 });
key.shadow.bias = -0.0005;
key.shadow.normalBias = 0.012;
key.shadow.radius = 2.5;
scene.add(key, key.target);

onQuality(({ shadow }) => {
  key.shadow.mapSize.set(shadow, shadow);
  // Three.js makes a new map at the right size once the old one is gone; its typings do not say so.
  const holder = key.shadow as unknown as { map: THREE.WebGLRenderTarget | null };
  holder.map?.dispose();
  holder.map = null;
});

/* ---------- drifting specks ---------- */

function addSpecks(count: number) {
  const seeds = new Float32Array(count * 4);
  const at = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    at.set([rr(-8, 8), rr(-3, 5), rr(-7, 9)], i * 3);
    seeds.set([rnd() * TAU, rr(0.4, 1.4), rr(0.006, 0.018), rnd()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
  const specks = new THREE.Points(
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
          p.y = mod(p.y + uTime * 0.04 + 3.0, 8.0) - 3.0;
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          float near = smoothstep(0.6, 1.8, -view.z) * smoothstep(-3.0, -2.0, p.y) * smoothstep(5.0, 4.0, p.y);
          float blur = abs(-view.z - 5.4) * 0.005;
          float size = seed.z + blur;
          float twinkle = 0.6 + 0.4 * sin(uTime * seed.y * 1.6 + seed.x);
          vTint = vec4(mix(vec3(0.75, 1.0, 0.6), vec3(1.0, 0.85, 0.5), step(0.6, seed.w)), near * twinkle * 0.5 * min(1.0, 0.02 / size));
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
  specks.frustumCulled = false;
  specks.renderOrder = 110;
  scene.add(specks);
}
addSpecks(240);
