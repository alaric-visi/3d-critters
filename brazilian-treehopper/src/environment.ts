/** Everything around the subject: studio lighting, blurred backdrop, reflections and drifting pollen. */
import * as THREE from 'three';
import { onQuality } from './quality';
import { canvas2d } from './textures';
import { renderer, scene, uPixel, uTime } from './scene';
import { TAU, V3, makeRng } from './utils';

const { rnd, rr } = makeRng(4021);

/** The key light casts the shadow; the two rims pick out the outline. Hair uses the same list. */
export const LIGHTS = [
  { from: V3(3, 8, 5), colour: new THREE.Color(1, 0.95, 0.86), power: 0.95 },
  { from: V3(-7, 4, -4), colour: new THREE.Color(0.2, 0.75, 1), power: 0.7 },
  { from: V3(7, -1, -3), colour: new THREE.Color(1, 0.22, 0.62), power: 0.38 },
];

/** Out-of-focus foliage, wrapped all the way round. Blur hides the low resolution. */
function paintBackdrop() {
  const w = 1024;
  const h = 512;
  const g = canvas2d(w, h);
  const sky = g.createLinearGradient(0, 0, 0, h);
  (
    [
      [0, '#2a2750'],
      [0.32, '#131a2e'],
      [0.52, '#081113'],
      [0.7, '#070b0d'],
      [1, '#050508'],
    ] as const
  ).forEach(([at, colour]) => sky.addColorStop(at, colour));
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  const disc = (x: number, y: number, r: number, colour: string, alpha: number, edge: number) => {
    // Drawn twice near the seam so the wrap is invisible.
    [x, x - w, x + w].forEach((cx) => {
      if (cx + r < 0 || cx - r > w) return;
      const fill = g.createRadialGradient(cx, y, 0, cx, y, r);
      fill.addColorStop(0, colour);
      fill.addColorStop(edge, colour);
      fill.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = alpha;
      g.fillStyle = fill;
      g.beginPath();
      g.arc(cx, y, r, 0, TAU);
      g.fill();
    });
  };
  const pick = (colours: string[]) => colours[Math.floor(rnd() * colours.length)];
  for (let i = 0; i < 46; i++)
    disc(rnd() * w, rr(0.12, 0.8) * h, rr(25, 110), pick(['#12402e', '#1c3a55', '#3a1f55', '#0f4a4a', '#33401a']), rr(0.1, 0.28), 0);
  for (let i = 0; i < 420; i++)
    disc(rnd() * w, rr(0.1, 0.66) * h, rr(1.5, 9), pick(['#4d8f5a', '#3f86a0', '#8a5fb0', '#a8954d', '#b0527c']), 0.22 * rnd() ** 2, 0.7);
  return g.canvas;
}

const backdropMap = new THREE.CanvasTexture(paintBackdrop());
backdropMap.encoding = THREE.sRGBEncoding;
backdropMap.wrapS = THREE.RepeatWrapping;

const domeGeo = new THREE.SphereGeometry(60, 48, 32);
/** Drawn directly rather than tone mapped, with noise so the dark gradients never band. */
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
      void main() {
        float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor = vec4(texture2D(map, vUv).rgb + (noise - 0.5) / 255.0, 1.0);
      }`,
  }),
);
dome.frustumCulled = false;
// After everything solid, so covered pixels are skipped.
dome.renderOrder = 100;
scene.add(dome);

/** Bright panels around a dim room. Reflections of these are what make the shell look glossy. */
function studioReflections() {
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ map: backdropMap, side: THREE.BackSide, color: new THREE.Color(1.6, 1.6, 1.6) })));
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
  panel(V3(-15, 5, -10), 5, 14, cool.colour, 4.5);
  panel(V3(15, -2, -9), 6, 10, warm.colour, 3);
  panel(V3(0, 18, -10), 16, 3, new THREE.Color(0.8, 0.9, 1), 3.5);
  panel(V3(0, -16, 4), 14, 14, new THREE.Color(0.25, 0.4, 0.16), 0.8);
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.02, 0.1, 100);
  generator.dispose();
  return texture;
}
scene.environment = studioReflections();

const [key] = LIGHTS.map(({ from, colour, power }) => {
  const light = new THREE.DirectionalLight(colour, power);
  light.position.copy(from);
  scene.add(light);
  return light;
});
key.castShadow = true;
Object.assign(key.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: 1, far: 20 });
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.012;
key.shadow.radius = 3;
onQuality(({ shadow }) => {
  key.shadow.mapSize.set(shadow, shadow);
  // Three.js makes a new map at the right size once the old one is gone; its typings do not say so.
  const holder = key.shadow as unknown as { map: THREE.WebGLRenderTarget | null };
  holder.map?.dispose();
  holder.map = null;
});

function addPollen(count: number) {
  const seeds = new Float32Array(count * 4);
  const at = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    at.set([rr(-5, 5), rr(-2, 4), rr(-6, 5)], i * 3);
    seeds.set([rnd() * TAU, rr(0.4, 1.4), rr(0.006, 0.02), rnd()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
  const pollen = new THREE.Points(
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
          float near = smoothstep(0.5, 1.6, -view.z);
          float blur = abs(-view.z - 5.0) * 0.006;
          float size = seed.z + blur;
          float twinkle = 0.6 + 0.4 * sin(uTime * seed.y * 1.6 + seed.x);
          vTint = vec4(mix(vec3(1.0, 0.85, 0.5), vec3(0.55, 0.85, 1.0), step(0.7, seed.w)), near * twinkle * 0.5 * min(1.0, 0.02 / size));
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
  pollen.frustumCulled = false;
  pollen.renderOrder = 10;
  scene.add(pollen);
}
addPollen(170);

