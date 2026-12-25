/**
 * VIEW
 * Draws the scene into one antialiased buffer, then composites it to the page once with a soft glow
 * and a gentle vignette. The glow is blurred at a quarter of full size and below, so it is cheap.
 */
import * as THREE from 'three';
import { onQuality } from './quality';
import { camera, renderer, scene } from './scene';

const GLOW_LEVELS = 4;
const stage = new THREE.Scene();
const lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
quad.frustumCulled = false;
stage.add(quad);

const pass = (body: string, options: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    ...options,
    uniforms: { source: { value: null }, texel: { value: new THREE.Vector2() }, frame: { value: null }, glow: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D source, frame; uniform vec2 texel; uniform float glow; varying vec2 vUv;
      vec3 tap(float x, float y) { return texture2D(source, vUv + texel * vec2(x, y)).rgb; }
      vec3 box(float r) { return 0.25 * (tap(-r, -r) + tap(r, -r) + tap(-r, r) + tap(r, r)); }
      void main() { ${body} }`,
  });

const pickBright = pass(`
  vec3 c = box(1.0);
  gl_FragColor = vec4(c * smoothstep(0.72, 1.0, max(c.r, max(c.g, c.b))), 1.0);`);
const shrink = pass('gl_FragColor = vec4(box(1.0), 1.0);');
const spread = pass('gl_FragColor = vec4(0.72 * box(0.75), 1.0);', { blending: THREE.AdditiveBlending, transparent: true });
const composite = pass(`
  vec2 d = vUv - 0.5;
  vec3 c = texture2D(frame, vUv).rgb * (1.0 - 0.55 * smoothstep(0.12, 0.62, dot(d, d)));
  if (glow > 0.0) c += glow * box(0.75);
  gl_FragColor = vec4(c, 1.0);`);

interface Buffers {
  frame: THREE.WebGLRenderTarget;
  /** Successively halved, starting at a quarter of the frame. */
  glow: THREE.WebGLRenderTarget[];
}
let buffers: Buffers | null = null;
let glowStrength = 0;
onQuality((q) => (glowStrength = q.glow ? 0.3 : 0));

function buffersFor({ width, height }: { width: number; height: number }): Buffers {
  if (buffers && buffers.frame.width === width && buffers.frame.height === height) return buffers;
  if (buffers) [buffers.frame, ...buffers.glow].forEach((target) => target.dispose());
  const Target = renderer.capabilities.isWebGL2 ? THREE.WebGLMultisampleRenderTarget : THREE.WebGLRenderTarget;
  // Holds finished display colours, so 8 bits a channel are enough.
  const frame = new Target(width, height, { encoding: THREE.sRGBEncoding });
  const glow = Array.from({ length: GLOW_LEVELS }, (_, i) => {
    const size = (x: number) => Math.max(1, x >> (i + 2));
    return new THREE.WebGLRenderTarget(size(width), size(height), { depthBuffer: false });
  });
  return (buffers = { frame, glow });
}

function run(material: THREE.ShaderMaterial, source: THREE.WebGLRenderTarget, target: THREE.WebGLRenderTarget | null) {
  material.uniforms.source.value = source.texture;
  material.uniforms.texel.value.set(1 / source.width, 1 / source.height);
  quad.material = material;
  renderer.setRenderTarget(target);
  renderer.render(stage, lens);
}

/** Gets things that start out hidden, such as the hindwings, ready to draw, so the first sight of them is smooth. */
export function warmUp() {
  renderer.compile(scene, camera);
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const { map, normalMap } = o.material as THREE.MeshStandardMaterial;
    [map, normalMap].forEach((texture) => texture && renderer.initTexture(texture));
  });
}

export function drawFrame() {
  const { frame, glow } = buffersFor(renderer.domElement);
  renderer.autoClear = true;
  renderer.setRenderTarget(frame);
  renderer.render(scene, camera);
  // Read once to allocate the buffer, then to decide whether to copy depth out with the picture. No one uses it.
  frame.depthBuffer = false;
  renderer.autoClear = false;
  if (glowStrength > 0) {
    run(pickBright, frame, glow[0]);
    for (let i = 1; i < GLOW_LEVELS; i++) run(shrink, glow[i - 1], glow[i]);
    for (let i = GLOW_LEVELS - 1; i > 0; i--) run(spread, glow[i], glow[i - 1]);
  }
  composite.uniforms.frame.value = frame.texture;
  composite.uniforms.glow.value = glowStrength;
  run(composite, glow[0], null);
}
