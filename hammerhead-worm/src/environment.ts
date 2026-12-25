/** Everything around the garden bed: light, blurred plants and lamps in the dark, and reflections. */
import * as THREE from 'three';
import { onQuality } from './quality';
import { FOG, renderer, scene } from './scene';
import { canvas2d } from './textures';
import { TAU, V3, makeRng } from './utils';

const { rnd, rr, pick } = makeRng(4021);

/* ---------- backdrop ---------- */

const W = 1024;
const H = 512;

/** Out-of-focus garden at night, wrapped all the way round. Blur hides the low resolution. */
function paintBackdrop() {
  const g = canvas2d(W, H);
  const sky = g.createLinearGradient(0, 0, 0, H);
  (
    [
      [0, '#1b2744'],
      [0.3, '#141e32'],
      [0.47, '#0d1720'],
      [0.52, '#0a1018'],
      [1, '#050608'],
    ] as const
  ).forEach(([at, tone]) => sky.addColorStop(at, tone));
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  /** Soft shape, repeated past the edges to make the wrap invisible. `edge` is how much of it stays solid. */
  const disc = (x: number, y: number, r: number, tone: string, alpha: number, edge: number, squash = 1, turn = 0) =>
    [x, x - W, x + W].forEach((cx) => {
      if (cx + r < 0 || cx - r > W) return;
      const fill = g.createRadialGradient(0, 0, 0, 0, 0, r);
      fill.addColorStop(0, tone);
      fill.addColorStop(edge, tone);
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
  for (let i = 0; i < 40; i++) disc(rnd() * W, rr(0.2, 0.5) * H, rr(50, 130), pick(['#10302a', '#16283c', '#1c2c18', '#2a2016']), rr(0.15, 0.4), 0);
  // The glow of windows and lamps beyond the hedge.
  for (let i = 0; i < 7; i++) disc(rnd() * W, rr(0.38, 0.48) * H, rr(60, 140), pick(['#5a3414', '#4a3a1c', '#20345a']), rr(0.25, 0.5), 0);
  for (let i = 0; i < 70; i++) disc(rnd() * W, rr(0.28, 0.49) * H, rr(14, 46), pick(['#1c4a2a', '#2a4a20', '#17403c']), rr(0.1, 0.28), 0.3, rr(0.2, 0.45), rnd() * TAU);
  g.globalCompositeOperation = 'source-over';
  // Stems and leaves against the light.
  for (let i = 0; i < 90; i++) disc(rnd() * W, rr(0.3, 0.52) * H, rr(18, 70), '#04070a', rr(0.2, 0.55), 0.35, rr(0.08, 0.3), TAU / 4 + rr(-0.7, 0.7));
  g.globalCompositeOperation = 'lighter';
  // Points of light spread into discs.
  for (let i = 0; i < 150; i++) disc(rnd() * W, (0.16 + 0.32 * rnd()) * H, rr(2, 10), pick(['#ffb060', '#ffd9a0', '#88b0ff', '#ff90c0', '#70e0d0']), 0.55 * rnd() ** 2.2, 0.75);
  return g.canvas;
}

const backdropMap = new THREE.CanvasTexture(paintBackdrop());
backdropMap.encoding = THREE.sRGBEncoding;
backdropMap.wrapS = THREE.RepeatWrapping;

const domeGeo = new THREE.SphereGeometry(80, 48, 32);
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
      vec3 tap(float x, float y) { return texture2D(map, vUv + vec2(x, y) / vec2(${W}.0, ${H}.0)).rgb; }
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
scene.background = FOG.color;

/* ---------- reflections ---------- */

interface Panel {
  from: THREE.Vector3;
  /** How far it spreads from its middle, as a tangent of the angle. */
  size: readonly [width: number, height: number];
  colour: readonly [r: number, g: number, b: number];
}
const PANELS: Record<string, Panel> = {
  moon: { from: V3(-6, 16, 8), size: [0.24, 0.17], colour: [4.5, 5.2, 6.5] },
  lamp: { from: V3(15, 9, -11), size: [0.17, 0.17], colour: [6, 3.3, 1.35] },
  cyanRim: { from: V3(-15, 6, -10), size: [0.15, 0.42], colour: [0.5, 2, 2.6] },
  magentaRim: { from: V3(14, 5, 11), size: [0.15, 0.36], colour: [2.1, 0.5, 1.4] },
  skyBetweenLeaves: { from: V3(2, 19, -6), size: [0.42, 0.09], colour: [1.2, 1.5, 1.9] },
};

/** The garden, plus bright panels. Reflections of these are what make wet things look wet. */
function reflections() {
  const room = new THREE.Scene();
  const vec = (v: readonly number[]) => `vec3(${v.map((x) => x.toFixed(3)).join()})`;
  const lights = Object.values(PANELS).map(
    ({ from, size, colour }) => `light += panel(way, ${vec(from.clone().normalize().toArray())}, vec2(${size.join()}), ${vec(colour)});`,
  );
  const walls = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { map: { value: backdropMap } },
    vertexShader: 'varying vec3 vWay; varying vec2 vUv; void main() { vUv = uv; vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D map;
      varying vec3 vWay;
      varying vec2 vUv;
      /** Fades out like a glow, so that still water shows no edges. */
      vec3 panel(vec3 way, vec3 from, vec2 size, vec3 colour) {
        float ahead = dot(way, from);
        if (ahead <= 0.0) return vec3(0.0);
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), from));
        vec2 at = vec2(dot(way, right), dot(way, cross(from, right))) / ahead / size;
        return colour * exp(-dot(at, at));
      }
      void main() {
        vec3 way = normalize(vWay);
        vec3 garden = texture2D(map, vUv).rgb;
        vec3 light = garden * garden * 2.2;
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
scene.environment = reflections();

/* ---------- lights ---------- */

const moon = new THREE.DirectionalLight(0xc4d6ff, 1.5);
const MOON_FROM = V3(-4.5, 8, 4.5);
moon.castShadow = true;
const REACH = 4.2;
Object.assign(moon.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 1, far: 22 });
moon.shadow.bias = -0.0006;
moon.shadow.normalBias = 0.012;
moon.shadow.radius = 2;
const lamp = new THREE.DirectionalLight(0xff9a50, 0.55);
const LAMP_FROM = V3(7, 3.6, -5);
scene.add(moon, moon.target, lamp, lamp.target);

onQuality(({ shadow }) => {
  moon.shadow.mapSize.set(shadow, shadow);
  // Three.js makes a new map at the right size once the old one is gone; its typings do not say so.
  const holder = moon.shadow as unknown as { map: THREE.WebGLRenderTarget | null };
  holder.map?.dispose();
  holder.map = null;
});

/** Keeps the shadow map around the action. Moved in coarse steps, so shadow edges only shimmer now and then. */
const DRIFT = 1;
const lit = V3(Infinity);
export function lightAround(centre: THREE.Vector3) {
  if (Math.hypot(lit.x - centre.x, lit.z - centre.z) < DRIFT) return;
  lit.copy(centre).setY(0);
  const { position } = moon.target;
  position.copy(lit);
  moon.position.copy(position).add(MOON_FROM);
  lamp.target.position.copy(position);
  lamp.position.copy(position).add(LAMP_FROM);
}
