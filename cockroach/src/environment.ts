/** Everything around the subject: lights, a blurred kitchen at night, reflections and dust in the air. */
import * as THREE from 'three';
import { iridescent } from './finish';
import { onQuality } from './quality';
import { FOG, renderer, scene, uPixel, uTime } from './scene';
import { canvas2d } from './textures';
import { TAU, V3, makeRng } from './utils';

const { rnd, rr, pick } = makeRng(4021);

/** The kitchen lamp, which casts the shadow, and two rims that pick out the outline. Hair uses the same list. */
export const LIGHTS = [
  { from: V3(3.5, 8, 4.5), colour: new THREE.Color(1, 0.92, 0.81), power: 1.9 },
  { from: V3(-5, 3, -6), colour: iridescent ? new THREE.Color(0.2, 0.75, 1) : new THREE.Color(0.5, 0.7, 1), power: 0.9 },
  { from: V3(6, 1.2, -3), colour: iridescent ? new THREE.Color(1, 0.22, 0.65) : new THREE.Color(1, 0.62, 0.32), power: 0.7 },
];

/* ---------- backdrop ---------- */

const BACKDROP = { w: 1024, h: 512 };
/** Shrinking the picture and stretching it back is a blur that every browser supports. */
const BLUR = 14;
/** Height of the haze along the horizon. */
const HAZE = 16;

/** A kitchen seen from the floor, wrapped all the way round. The horizon is halfway up. */
function paintBackdrop() {
  const { w, h } = BACKDROP;
  const floor = h / 2;
  const g = canvas2d(w, h);
  /** Measured upwards from the floor, and repeated past the edges to hide the wrap. */
  const box = (x: number, up: number, wide: number, tall: number, colour: string, alpha = 1) => {
    g.globalAlpha = alpha;
    g.fillStyle = colour;
    [x - w, x, x + w].forEach((left) => g.fillRect(left, floor - up - tall, wide, tall));
    g.globalAlpha = 1;
  };
  const glow = (x: number, up: number, r: number, colour: string, alpha: number, edge = 0) => {
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = alpha;
    [x - w, x, x + w].forEach((cx) => {
      const fill = g.createRadialGradient(cx, floor - up, 0, cx, floor - up, r);
      fill.addColorStop(0, colour);
      fill.addColorStop(edge, colour);
      fill.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = fill;
      g.fillRect(cx - r, floor - up - r, r * 2, r * 2);
    });
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  };

  box(0, -floor, w, h, '#0c0b10');
  box(0, 0, w, floor, '#14131b');
  // A run of cabinets with a lit strip beneath the worktop and another along the plinth.
  for (let x = 0; x < 560; x += 70) {
    box(x + 2, 12, 66, 74, pick(['#2a2530', '#272330', '#2e2830']));
    box(x + 10, 20, 50, 58, '#221e28');
    box(x + 28, 72, 14, 2, '#8a7a66');
  }
  box(0, 86, 562, 6, '#4a4048');
  box(0, 92, 562, 40, '#3a2a24');
  box(0, 128, 562, 5, '#ffc27a');
  box(0, 4, 562, 4, '#d8843c');
  for (let x = 20; x < 560; x += 45) glow(x, 126, 55, '#7a4a1c', 0.35);
  for (let x = 10; x < 560; x += 40) glow(x, 5, 34, '#8a4a16', 0.4);
  // Oven: glass door and a clock.
  box(212, 12, 66, 74, '#0b0b10');
  box(218, 76, 24, 6, '#3fe0ff');
  glow(230, 79, 26, '#1c8aa8', 0.6);
  // Fridge, left ajar.
  box(600, 6, 74, 170, '#3a4048');
  box(674, 6, 7, 170, '#e8f4ff');
  glow(680, 80, 95, '#4a6a88', 0.7);
  // Window with the moon behind it.
  box(770, 88, 128, 110, '#24406e');
  box(832, 88, 4, 110, '#12131c');
  box(770, 140, 128, 4, '#12131c');
  glow(834, 145, 130, '#1c3a70', 0.55);
  // Doorway to a lit hall.
  box(935, 0, 56, 150, '#8a5426');
  glow(963, 60, 110, '#6a3a14', 0.7);
  // Table and chair legs, close by and dark against the light.
  [118, 160, 392, 418, 505, 716, 742, 868, 905].forEach((x, i) => box(x, 0, 5 + (i % 3) * 3, 205, '#08070a', 0.92));
  box(100, 196, 340, 12, '#08070a', 0.9);

  // Blurred along with a copy either side, so the picture still joins up with itself.
  const small = canvas2d(Math.round((3 * w) / BLUR), Math.round(h / BLUR));
  const { width, height } = small.canvas;
  small.imageSmoothingQuality = g.imageSmoothingQuality = 'high';
  [0, 1, 2].forEach((copy) => small.drawImage(g.canvas, (copy * width) / 3, 0, width / 3, height));
  g.drawImage(small.canvas, -w, 0, 3 * w, h);
  // Points of light spread into discs with firm edges, so they go on after the blur.
  for (let i = 0; i < 80; i++) glow(rnd() * w, 14 + 170 * rnd() ** 1.6, rr(4, 11), pick(['#ffb060', '#6ab0ff', '#ff7a5a', '#58d0c0', '#c090ff']), 0.5 * rnd() ** 1.5, 0.75);
  // The far floor fades into haze, so the backdrop has to start from the same colour.
  const haze = g.createLinearGradient(0, floor - HAZE, 0, floor + 2);
  const { r, g: green, b } = FOG.color;
  const rgb = [r, green, b].map((c) => Math.round(c * 255)).join();
  haze.addColorStop(0, `rgba(${rgb},0)`);
  haze.addColorStop(1, `rgba(${rgb},1)`);
  g.fillStyle = haze;
  g.fillRect(0, floor - HAZE, w, floor + HAZE);
  return g.canvas;
}

const backdropMap = new THREE.CanvasTexture(paintBackdrop());
backdropMap.encoding = THREE.sRGBEncoding;
backdropMap.wrapS = THREE.RepeatWrapping;

/** For anything that mirrors the kitchen. The room turns the other way as the cockroach turns. */
export const backdropUniforms = { uBackdrop: { value: backdropMap }, uHeading: { value: 0 } };
export const BACKDROP_GLSL = `
uniform sampler2D uBackdrop;
uniform float uHeading;
/** What lies in direction d, in linear light. Higher levels are blurrier. */
vec3 backdropAt(vec3 d, float level) {
  float c = cos(uHeading), s = sin(uHeading);
  vec2 flat2 = vec2(d.x * c + d.z * s, d.z * c - d.x * s);
  vec2 at = vec2(atan(flat2.y, -flat2.x) / ${TAU.toFixed(5)}, 1.0 - acos(clamp(d.y, -1.0, 1.0)) / PI);
  return pow(texture2DLodEXT(uBackdrop, at, level).rgb, vec3(2.2));
}`;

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
      vec3 tap(float x, float y) { return texture2D(map, vUv + vec2(x, y) / vec2(${BACKDROP.w}.0, ${BACKDROP.h}.0)).rgb; }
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

/** Bright panels around a dim room. Reflections of these are what make shell and eyes gleam. */
function studioReflections() {
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ map: backdropMap, side: THREE.BackSide, color: new THREE.Color(2.6, 2.6, 2.6) })));
  const panel = (at: THREE.Vector3, w: number, h: number, colour: THREE.Color, power: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: colour.clone().multiplyScalar(power), side: THREE.DoubleSide }),
    );
    m.position.copy(at);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  const [lamp, cool, warm] = LIGHTS;
  panel(V3(7, 15, 9), 9, 5, lamp.colour, 7);
  panel(V3(-12, 9, 9), 3, 13, new THREE.Color(0.78, 0.86, 1), 3);
  panel(V3(-14, 6, -11), 6, 12, cool.colour, 4.5);
  panel(V3(15, 2, -8), 6, 9, warm.colour, 3.5);
  panel(V3(0, 18, -9), 15, 3, new THREE.Color(0.8, 0.85, 1), 3.4);
  // Light bounced off the tiles.
  panel(V3(0, -14, 0), 30, 30, new THREE.Color(0.32, 0.27, 0.22), 0.5);
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.02, 0.1, 100);
  generator.dispose();
  return texture;
}
scene.environment = studioReflections();

// The rims reach solid things through the reflections above, so only the lamp needs to be a light.
const [lamp] = LIGHTS;
const key = new THREE.DirectionalLight(lamp.colour, lamp.power);
key.position.copy(lamp.from);
scene.add(key);
key.castShadow = true;
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
key.shadow.bias = -0.0005;
key.shadow.normalBias = 0.015;
key.shadow.radius = 2.5;

/** Three.js makes the shadow map itself, at the right size; its typings hide that. */
const shadow = key.shadow as unknown as { map: THREE.WebGLRenderTarget | null; matrix: THREE.Matrix4 };
onQuality((q) => {
  key.shadow.mapSize.set(q.shadow, q.shadow);
  shadow.map?.dispose();
  shadow.map = null;
});
const uShadowMap: { value: THREE.Texture | null } = { value: null };
/** Lets hair sample the lamp's shadow. Call `refresh` just before drawing. */
export const keyShadow = {
  uniforms: { uShadowMap, uShadowMatrix: { value: shadow.matrix } },
  refresh: () => (uShadowMap.value = shadow.map?.texture ?? null),
};

/* ---------- dust in the air ---------- */

/** Dust fills a box that repeats, so it streams past however far the cockroach walks. */
const DUST = { count: 240, box: 12, top: 5 };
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
          float blur = abs(-view.z - 7.0) * 0.004;
          float size = seed.z + blur;
          float twinkle = 0.6 + 0.4 * sin(uTime * seed.y * 1.6 + seed.x);
          vTint = vec4(mix(vec3(1.0, 0.84, 0.6), vec3(0.7, 0.85, 1.0), step(0.7, seed.w)), near * twinkle * 0.45 * min(1.0, 0.012 / size));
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

/** Moves the room around the cockroach, which itself stays at the middle of the scene. */
export function moveRoom(x: number, z: number, heading: number) {
  dome.rotation.y = dust.rotation.y = -heading;
  backdropUniforms.uHeading.value = heading;
  uPlace.value.set(x % DUST.box, z % DUST.box);
}
