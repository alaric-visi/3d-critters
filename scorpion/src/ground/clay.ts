/**
 * CLAY
 * A dried pan of curled, cracked mud. The graphics chip draws one square of it at load, which then repeats. `heightAt`
 * reads the same drawing, so feet, stones and the picture always agree about where the ground is.
 */
import * as THREE from 'three';
import { grid } from '../geometry';
import { ANISO, renderer, scene } from '../scene';
import { grainRelief } from '../textures';
import { V3, lerp } from '../utils';

/** Side of the square that repeats, in world units. */
const TILE = 16.8;
/** Heights are stored between these. */
const DEPTH = { low: -0.2, high: 0.2 };

const CLAY_GLSL = `
precision highp int;
const float TILE = ${TILE.toFixed(2)};
const float TAU = 6.2831853;
float rand(ivec2 c, int n, uint salt) {
  c = ((c % n) + n) % n;
  uint h = uint(c.x) * 374761393u ^ uint(c.y) * 668265263u ^ salt * 1274126177u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return float((h ^ (h >> 16u)) & 0xffffffu) / 16777215.0;
}
float bumps(vec2 p, int n, uint salt) {
  p *= float(n) / TILE;
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rand(i, n, salt), rand(i + ivec2(1, 0), n, salt), f.x), mix(rand(i + ivec2(0, 1), n, salt), rand(i + ivec2(1, 1), n, salt), f.x), f.y);
}
struct Plate { float edge; float id; vec2 from; };
/** The plate that p lies on, of n by n: distance to its edge, a number of its own, and the way from its middle. */
Plate plate(vec2 p, int n, uint salt) {
  float size = TILE / float(n);
  p /= size;
  ivec2 home = ivec2(floor(p));
  vec2 nearest = vec2(9.0);
  ivec2 own = home;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) {
    ivec2 c = home + ivec2(a, b);
    vec2 d = vec2(c) + 0.14 + 0.72 * vec2(rand(c, n, salt), rand(c, n, salt + 1u)) - p;
    if (dot(d, d) < dot(nearest, nearest)) { nearest = d; own = c; }
  }
  float edge = 9.0;
  for (int a = -2; a <= 2; a++) for (int b = -2; b <= 2; b++) {
    ivec2 c = home + ivec2(a, b);
    if (c == own) continue;
    vec2 d = vec2(c) + 0.14 + 0.72 * vec2(rand(c, n, salt), rand(c, n, salt + 1u)) - p;
    edge = min(edge, dot(0.5 * (nearest + d), normalize(d - nearest)));
  }
  return Plate(edge * size, rand(own, n, salt + 2u), -nearest * size);
}
float fall(float x) { x = clamp(x, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
/** x: height. y: how far from any crack, 0..1. z: a number for each plate. */
vec3 clay(vec2 p) {
  float k = TAU / TILE;
  vec2 q = p + 0.12 * vec2(sin(6.0 * k * p.y + 1.1), sin(5.0 * k * p.x + 0.4)) + 0.05 * vec2(sin(15.0 * k * p.y + 3.0 * k * p.x), sin(16.0 * k * p.x - 4.0 * k * p.y));
  q += 0.05 * (vec2(bumps(p, 64, 5u), bumps(p, 64, 6u)) - 0.5);
  Plate big = plate(q, 16, 11u);
  Plate small = plate(q + 0.03 * (vec2(bumps(p, 160, 7u), bumps(p, 160, 8u)) - 0.5), 44, 21u);
  // Some plates have cracked again, more finely.
  float again = smoothstep(0.45, 0.6, big.id) * smoothstep(0.3, 0.5, bumps(p, 24, 9u));
  // Cracks gape in some places and barely open in others.
  float gape = 0.35 + 0.95 * bumps(p, 14, 41u);
  vec2 tilt = 0.075 * (vec2(fract(big.id * 71.3), fract(big.id * 137.9)) - 0.5);
  float h = dot(tilt, big.from) + 0.032 * (big.id - 0.5);
  h += 0.042 * exp(-big.edge / 0.15) - 0.05 * fall(1.0 - big.edge / (0.12 * gape)) - 0.05 * fall(1.0 - big.edge / (0.045 * gape));
  h += again * (0.006 * exp(-small.edge / 0.05) + 0.008 * (small.id - 0.5) - 0.024 * fall(1.0 - small.edge / 0.02));
  float whole = clamp(min(big.edge / (0.25 * gape), mix(1.0, small.edge / 0.07, again)), 0.0, 1.0);
  // Blown sand has filled the hollows here and there, in ripples.
  float drift = bumps(p, 6, 51u) * 0.65 + bumps(p, 17, 52u) * 0.35;
  float sand = smoothstep(0.5, 0.68, drift - 1.6 * h);
  float ripple = 0.006 * sin((p.x * 3.0 + p.y * 7.0) * k * 7.0 + 5.0 * bumps(p, 20, 53u)) * sand;
  h = mix(h, 0.012 + 0.05 * (drift - 0.5) + ripple, sand);
  whole = mix(whole, 1.0, sand);
  h += 0.016 * (bumps(p, 40, 31u) - 0.5) + 0.007 * (bumps(p, 130, 32u) - 0.5) + 0.0035 * (bumps(p, 420, 33u) - 0.5);
  return vec3(h, whole, mix(big.id, 0.8, sand));
}`;

/** Draws the square of clay at `size` texels a side. */
function draw(size: number, body: string, options: THREE.WebGLRenderTargetOptions = {}) {
  const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, ...options });
  const material = new THREE.ShaderMaterial({
    vertexShader: `varying vec2 vPlace; void main() { vPlace = uv * ${TILE.toFixed(2)}; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `varying vec2 vPlace;\n${CLAY_GLSL}\nvoid main() { ${body} }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const stage = new THREE.Scene().add(quad);
  renderer.setRenderTarget(target);
  renderer.render(stage, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1));
  renderer.setRenderTarget(null);
  material.dispose();
  return target;
}

/* ---------- height ---------- */

const MAP = 1024;
function readHeights() {
  const target = draw(MAP, `
    // Slightly blurred, because the sheet below is too coarse to follow the edge of a crack.
    float sum = 0.0;
    for (int a = -2; a <= 2; a++) for (int b = -2; b <= 2; b++) sum += clay(vPlace + 0.04 * vec2(a, b)).x;
    float h = clamp((sum / 25.0 - ${DEPTH.low}) / ${DEPTH.high - DEPTH.low}, 0.0, 0.99999) * 255.0;
    gl_FragColor = vec4(floor(h) / 255.0, fract(h), 0.0, 1.0);`);
  const bytes = new Uint8Array(MAP * MAP * 4);
  renderer.readRenderTargetPixels(target, 0, 0, MAP, MAP, bytes);
  target.dispose();
  return new Float32Array(MAP * MAP).map((_, i) => lerp(DEPTH.low, DEPTH.high, (bytes[i * 4] + bytes[i * 4 + 1] / 255) / 255));
}
const heights = readHeights();

/** Long, low swells, on top of which the clay repeats. */
const swell = (x: number, z: number) => 0.16 * Math.sin(x * 0.19 + 1.3) * Math.sin(z * 0.16 + 0.4) + 0.04 * Math.sin(x * 0.53 + z * 0.41);

/** Height of the ground at a place in the world. */
export function heightAt(x: number, z: number) {
  const u = (x / TILE) * MAP - 0.5;
  const v = (z / TILE) * MAP - 0.5;
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [fu, fv] = [u - i, v - j];
  const at = (a: number, b: number) => heights[(b & (MAP - 1)) * MAP + (a & (MAP - 1))];
  return swell(x, z) + lerp(lerp(at(i, j), at(i + 1, j), fu), lerp(at(i, j + 1), at(i + 1, j + 1), fu), fv);
}

/** Upward normal of any height function, felt over a distance `reach` to either side. */
function normalOf(height: (x: number, z: number) => number, x: number, z: number, reach: number, out: THREE.Vector3) {
  return out.set(height(x - reach, z) - height(x + reach, z), 2 * reach, height(x, z - reach) - height(x, z + reach)).normalize();
}
export const groundNormal = (x: number, z: number, reach: number, out: THREE.Vector3) => normalOf(heightAt, x, z, reach, out);

/* ---------- picture ---------- */

/** Where the scorpion is: x, z, then the way it faces. The clay beneath it sees less sky. */
export const uBody = { value: new THREE.Vector4(0, 0, 0, 1) };

const HEAD = `
uniform mat3 normalMatrix;
uniform sampler2D uClay, uGrain;
uniform vec4 uBody;
varying vec3 vSpot;
varying vec3 vSwell;
`;
const COLOUR = `
  vec4 shape = texture2D(uClay, vSpot.xz / ${TILE.toFixed(2)});
  float away = length(vViewPosition);
  float close = smoothstep(9.0, 2.5, away);
  vec4 fine = texture2D(uGrain, vSpot.xz * 0.93);
  // The same grain again, larger and turned, stands in for it further off and breaks up the repeat.
  vec4 broad = texture2D(uGrain, mat2(0.8, 0.6, -0.6, 0.8) * vSpot.xz * 0.19);
  float crack = smoothstep(0.24, 0.05, shape.b);
  float rim = smoothstep(0.16, 0.34, shape.b) * smoothstep(0.95, 0.4, shape.b);
  vec3 clay = mix(vec3(0.165, 0.112, 0.08), vec3(0.265, 0.19, 0.138), shape.a);
  clay = mix(clay, vec3(0.25, 0.14, 0.09), 0.6 * smoothstep(0.45, 0.7, texture2D(uGrain, vSpot.xz * 0.031).a));
  clay = mix(clay, vec3(0.42, 0.33, 0.25), 0.42 * rim);
  clay *= mix(1.0, 0.68 + 0.64 * fine.a, close) * (0.66 + 0.68 * broad.a);
  diffuseColor.rgb = mix(clay, vec3(0.035, 0.024, 0.02), crack);`;
const NORMAL = `
  vec2 slope = (shape.xy * 2.0 - 1.0) / max(0.25, sqrt(max(0.0, 1.0 - dot(shape.xy * 2.0 - 1.0, shape.xy * 2.0 - 1.0))));
  slope += (fine.xy * 2.0 - 1.0) * 0.75 * close + (broad.xy * 2.0 - 1.0) * 0.18;
  normal = normalize(normalMatrix * (normalize(vSwell) + vec3(slope.x, 0.0, slope.y)));
  vec2 from = vSpot.xz - uBody.xy;
  vec2 under = vec2(from.x * uBody.w - from.y * uBody.z, from.x * uBody.z + from.y * uBody.w + 0.15) / vec2(0.75, 1.75);
  float open = (1.0 - 0.75 * crack) * mix(1.0, fine.b, close) * (1.0 - 0.72 * exp(-1.7 * dot(under, under)));`;
const FINISH = `
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.directDiffuse *= 0.3 + 0.7 * open;
  reflectedLight.indirectSpecular *= 0.35 * open;`;

function clayMaterial() {
  const relief = draw(2048, `
    float e = 0.6 * TILE / 2048.0;
    vec2 slope = vec2(clay(vPlace - vec2(e, 0.0)).x - clay(vPlace + vec2(e, 0.0)).x, clay(vPlace - vec2(0.0, e)).x - clay(vPlace + vec2(0.0, e)).x) / (2.0 * e);
    vec3 here = clay(vPlace);
    gl_FragColor = vec4(normalize(vec3(slope, 1.0)).xy * 0.5 + 0.5, here.yz);`, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: ANISO });
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  const uniforms = { uClay: { value: relief.texture }, uGrain: { value: grainRelief.texture }, uBody };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 vSpot;\nvarying vec3 vSwell;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSpot = position;\n  vSwell = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', HEAD + 'void main() {')
      .replace('#include <map_fragment>', COLOUR)
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <aomap_fragment>', FINISH);
  };
  m.customProgramCacheKey = () => 'clay';
  return m;
}

/** Rows are evenly spaced where the scorpion roams, then spread out all the way to the horizon. */
const ROWS = 300;
const ROAM = { share: 0.74, reach: 10.5 };
function rowAt(t: number) {
  const s = Math.abs(t * 2 - 1);
  const past = Math.max(0, s - ROAM.share) / (1 - ROAM.share);
  return Math.sign(t - 0.5) * ((ROAM.reach / ROAM.share) * s + 150 * past ** 3);
}
function sheet() {
  const g = grid(ROWS, ROWS, (u, v) => {
    const [x, z] = [rowAt(v), rowAt(u)];
    return V3(x, heightAt(x, z), z);
  });
  // The picture holds the finer slopes, so the shape itself is lit only for its swells.
  const { position, normal } = g.attributes;
  const n = V3();
  for (let i = 0; i < position.count; i++) {
    normalOf(swell, position.getX(i), position.getZ(i), 0.1, n);
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  g.deleteAttribute('uv');
  return g;
}
const ground = new THREE.Mesh(sheet(), clayMaterial());
ground.receiveShadow = true;
ground.frustumCulled = false;
// After everything standing on it, so covered clay is never shaded.
ground.renderOrder = 50;
scene.add(ground);
