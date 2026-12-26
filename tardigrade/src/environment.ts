/** Everything around the leaf: light, the blurred moss beyond it, and reflections. Dark field: bright subject, dark surroundings. */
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

/** Out-of-focus moss, wrapped all the way round. Blur hides the low resolution. */
function paintBackdrop() {
  const g = canvas2d(W, H);
  const field = g.createLinearGradient(0, 0, 0, H);
  (
    [
      [0, '#0d2a2e'],
      [0.3, '#06181a'],
      [0.5, '#041210'],
      [1, '#010403'],
    ] as const
  ).forEach(([at, tone]) => field.addColorStop(at, tone));
  g.fillStyle = field;
  g.fillRect(0, 0, W, H);

  /** Soft shape, repeated past the edges to make the wrap invisible. `edge` is how much of it stays solid. */
  const blob = (x: number, y: number, r: number, tone: string, alpha: number, edge: number, squash = 1, turn = 0) =>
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
  for (let i = 0; i < 26; i++) blob(rnd() * W, rr(0.25, 0.75) * H, rr(80, 170), pick(['#0c3a24', '#0a2c30', '#1c3a12']), rr(0.2, 0.5), 0);
  // Leaves of the same cushion, far out of focus.
  for (let i = 0; i < 34; i++)
    blob(rnd() * W, rr(0.36, 0.8) * H, rr(70, 160), pick(['#1f5a22', '#2c6a1c', '#175040']), rr(0.12, 0.34), 0.35, rr(0.12, 0.24), rr(-1.3, 1.3));
  // Drops and specks that catch the light become discs.
  for (let i = 0; i < 46; i++) blob(rnd() * W, rr(0.16, 0.7) * H, rr(2.5, 8), pick(['#6fe0c8', '#b7e88a', '#7fb8ff', '#ffd9a0']), rr(0.05, 0.18), 0.6);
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
        gl_FragColor = vec4(0.25 * (tap(-0.5, -0.5) + tap(0.5, -0.5) + tap(-0.5, 0.5) + tap(0.5, 0.5)) + (noise - 0.5) / 255.0, 1.0);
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
  // Condenser lamp, straight above.
  { from: V3(3, 14, 5), size: [0.24, 0.16], colour: [4.4, 4.1, 3.6] },
  { from: V3(-14, 5, -9), size: [0.2, 0.5], colour: [0.7, 3.2, 4] },
  { from: V3(14, 4, -8), size: [0.16, 0.42], colour: [3.4, 0.8, 2.2] },
  { from: V3(4, 5, 15), size: [0.4, 0.1], colour: [0.7, 0.8, 0.9] },
];

/** The moss, plus bright panels. Reflections of these are what make wet things look wet. */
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
        vec3 moss = texture2D(map, vUv).rgb;
        vec3 light = moss * moss * 1.5 + vec3(0.02, 0.07, 0.03) * smoothstep(0.1, -0.5, way.y);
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

/** Bounce from the leaf below fills the shadows with green. */
scene.add(new THREE.HemisphereLight(0x9fd8ff, 0x2a6a20, 0.28));

/** The only light with a direction. Coloured rims come from the reflections, which cost nothing extra. */
const key = new THREE.DirectionalLight(0xfff0dc, 1.3);
key.position.set(3, 8, 4.5);
key.castShadow = true;
const REACH = 3.2;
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
