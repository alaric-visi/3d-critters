/**
 * BAKE
 * Draws a pattern once, on the graphics chip, into a texture that later shaders sample cheaply.
 * A pattern is GLSL that defines `vec4 texel(vec2 uv)`. All patterns can use the noise below.
 */
import * as THREE from 'three';
import { ANISO, renderer } from './scene';

const NOISE_GLSL = `
#define TAU 6.2831853
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 57.3)); }
/** Smooth noise that repeats every \`period\` units. */
float noise(vec2 p, vec2 period) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, period), b = mod(i + 1.0, period);
  return mix(mix(hash(a), hash(vec2(b.x, a.y)), f.x), mix(hash(vec2(a.x, b.y)), hash(b), f.x), f.y);
}
float fbm(vec2 uv, vec2 period) {
  float sum = 0.0, weight = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += weight * noise(uv * period, period);
    period *= 2.0;
    weight *= 0.5;
  }
  return sum / 0.97;
}
`;

const stage = new THREE.Scene();
const lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
sheet.frustumCulled = false;
stage.add(sheet);

function draw(pattern: string, target: THREE.WebGLRenderTarget) {
  sheet.material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { texelSize: { value: new THREE.Vector2(1 / target.width, 1 / target.height) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `precision highp float; varying vec2 vUv; uniform vec2 texelSize;
      ${NOISE_GLSL}
      ${pattern}
      void main() { gl_FragColor = texel(vUv); }`,
  });
  renderer.setRenderTarget(target);
  renderer.render(stage, lens);
  renderer.setRenderTarget(null);
  sheet.material.dispose();
}

/** One repeating texture. */
export function bake(width: number, height: number, pattern: string) {
  const target = new THREE.WebGLRenderTarget(width, height, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
  });
  draw(pattern, target);
  return target.texture;
}

/** Several square repeating textures of one size, stacked so a single shader can pick between them. */
export function bakeLayers(size: number, patterns: readonly string[]) {
  const layerBytes = size * size * 4;
  const pixels = new Uint8Array(layerBytes * patterns.length);
  const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false });
  patterns.forEach((pattern, layer) => {
    draw(pattern, target);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels.subarray(layer * layerBytes, (layer + 1) * layerBytes));
  });
  target.dispose();
  const texture = new THREE.DataTexture2DArray(pixels, size, size, patterns.length);
  texture.format = THREE.RGBAFormat;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = ANISO;
  texture.needsUpdate = true;
  // Once it is on the graphics chip, free the copy in memory.
  texture.onUpdate = () => (texture.image = { ...texture.image, data: null });
  return texture;
}
