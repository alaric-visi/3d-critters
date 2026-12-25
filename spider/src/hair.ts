/**
 * HAIR
 * Every hair is a curved ribbon turned towards the camera and lit as a round fibre, and rides on one joint of the animal.
 * A strand never gets thinner than about a pixel: it fades out instead, so distant hair stays calm. Far away, fewer and
 * wider strands are drawn.
 */
import * as THREE from 'three';
import { LIGHTS } from './environment';
import type { Paint } from './finish';
import { HUE_DRIFT, HUE_GLSL } from './iridescence';
import { onQuality } from './quality';
import { FOG, scene, uPixel, uTime } from './scene';
import { TAU, V3, clamp, makeRng } from './utils';

export interface Hair {
  root: THREE.Vector3;
  /** Direction it leaves the surface; any length. */
  dir: THREE.Vector3;
  /** Way the surface below faces, which shades the coat as a whole. */
  out: THREE.Vector3;
  length: number;
  radius: number;
  /** Only as far as it glows does its hue drift. */
  colour: Paint;
}
export interface HairStyle {
  /** Sideways bend as a fraction of length. */
  curl?: number;
  /** How far tips drift, as a multiple of the curl. */
  sway?: number;
  /** Brightness at the root, where strands shade each other. */
  rootShade?: number;
  /** 0 lights each strand alone, 1 lights the coat as one surface. */
  coat?: number;
  shine?: number;
  segments?: number;
  /** Distance at which strands start to thin out. */
  thinFrom?: number;
}

const { rr, dir: randomDir, rnd } = makeRng(90210);
/** However far away, keep at least this fraction of the strands. */
const FEWEST = 0.22;
/** Roughly how far the animal extends from its middle. */
const REACH = 1.2;

/** x runs -1..1 across the ribbon, y runs 0..1 from root to tip. */
function ribbon(segments: number) {
  const points: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < segments; i++) points.push(-1, i / segments, 0, 1, i / segments, 0);
  // The last segment closes to a point, which saves a triangle per strand.
  points.push(0, 1, 0);
  const tip = segments * 2;
  for (let i = 0; i < segments - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  index.push(tip - 2, tip - 1, tip);
  return { position: new THREE.Float32BufferAttribute(points, 3), index };
}

const lightUniforms = {
  uToLight: { value: LIGHTS.map((l) => l.towards) },
  uLightColour: { value: LIGHTS.map((l) => l.colour.clone().multiplyScalar(l.power)) },
};

const VERTEX = `
${HUE_GLSL}
attribute vec3 aRoot;
attribute vec3 aDir;
attribute vec3 aCurl;
attribute vec3 aStrand; // radius, phase, joint
uniform sampler2D uJoints;
uniform float uJointsSize;
vec4 jointColumn(float k) {
  float at = aStrand.z * 4.0 + k;
  return texture2D(uJoints, (vec2(mod(at, uJointsSize), floor(at / uJointsSize)) + 0.5) / uJointsSize);
}
uniform float uTime, uSway, uWiden;
vec3 strandAt(float t) {
  vec3 drift = aCurl * sin(uTime * 1.7 + aStrand.y) + aCurl.yzx * cos(uTime * 1.1 + aStrand.y * 2.0);
  return aRoot + aDir * t + (aCurl + drift * uSway) * t * t;
}
float strandRadius(float t) { return aStrand.x * uWiden * (1.0 - 0.93 * pow(t, 1.6)); }
attribute vec3 aOut;
attribute vec4 aColour; // hue, saturation, lightness, drift
uniform float uPixel;
varying vec3 vTangent, vAcross, vView, vOut, vColour;
varying float vFog, vSide, vAlong, vFade;
void main() {
  float t = position.y;
  mat4 joint = mat4(jointColumn(0.0), jointColumn(1.0), jointColumn(2.0), jointColumn(3.0));
  mat4 toView = viewMatrix * joint;
  vec4 view = toView * vec4(strandAt(t), 1.0);
  vTangent = normalize(mat3(toView) * (aDir + 2.0 * aCurl * t));
  vView = normalize(-view.xyz);
  vAcross = normalize(cross(vTangent, vView));
  vOut = normalize(mat3(toView) * aOut);
  float radius = strandRadius(t);
  float least = 0.6 * -view.z * uPixel;
  // Strands right in front of the lens melt away instead of blocking the view.
  vFade = clamp(radius / least, 0.0, 1.0) * smoothstep(0.35, 1.0, -view.z);
  view.xyz += vAcross * position.x * max(radius, least);
  vSide = position.x;
  vAlong = t;
  // Colours drift around the wheel with the shell.
  float hue = aColour.x * 2.0 - 0.5 + aColour.w * (uTime * ${HUE_DRIFT} + 0.1 * t);
  vColour = hueColour(hue, aColour.y, aColour.z);
  vFog = -view.z;
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = `
#include <common>
uniform float uRootShade, uCoat, uShine, uFogDensity;
uniform vec3 uToLight[${LIGHTS.length}];
uniform vec3 uLightColour[${LIGHTS.length}];
uniform vec3 uFogColour;
varying vec3 vTangent, vAcross, vView, vOut, vColour;
varying float vFog, vSide, vAlong, vFade;
void main() {
  vec3 T = normalize(vTangent);
  vec3 V = normalize(vView);
  vec3 N = normalize(vAcross * vSide + V * sqrt(max(0.0, 1.0 - vSide * vSide)));
  vec3 O = normalize(vOut);
  float deep = mix(uRootShade, 1.0, smoothstep(0.0, 0.75, vAlong));
  vec3 colour = vColour * (0.8 + 0.35 * vAlong);
  float up = inverseTransformDirection(normalize(mix(N, O, uCoat)), viewMatrix).y;
  vec3 lit = colour * mix(vec3(0.13, 0.13, 0.2), vec3(0.27, 0.27, 0.36), 0.5 + 0.5 * up);
  for (int i = 0; i < ${LIGHTS.length}; i++) {
    vec3 L = normalize((viewMatrix * vec4(uToLight[i], 0.0)).xyz);
    float TL = dot(T, L);
    float across = sqrt(max(0.0, 1.0 - TL * TL));
    // The coat turns away from the light as a whole, softly, because light filters between strands.
    float faces = mix(0.35 + 0.65 * max(0.0, dot(N, L)), smoothstep(-0.45, 0.85, dot(O, L)), uCoat);
    vec3 H = normalize(L + V);
    float TH = dot(T, H) + 0.08;
    float sheen = pow(max(0.0, 1.0 - TH * TH), 48.0) * across * faces;
    float through = pow(max(0.0, -dot(V, L)), 3.0) * vAlong;
    lit += uLightColour[i] * (colour * (0.6 * across * faces + 0.45 * through) + (uShine * (0.35 + 0.65 * colour)) * sheen);
  }
  gl_FragColor = vec4(lit * deep, vFade);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColour, 1.0 - exp(-uFogDensity * uFogDensity * vFog * vFog));
}`;

/** Order is shuffled so drawing fewer thins them evenly. `middle` is what distance is measured from. */
export function addHair(skeleton: THREE.Skeleton, middle: THREE.Object3D, hairs: (Hair & { joint: number })[], style: HairStyle = {}) {
  const { curl = 0.18, sway = 0.12, segments = 4, thinFrom = 6 } = style;
  const count = hairs.length;
  const order = hairs.map((hair) => ({ hair, key: rnd() })).sort((a, b) => a.key - b.key);
  const root = new Float32Array(count * 3);
  const along = new Float32Array(count * 3);
  const bends = new Float32Array(count * 3);
  const strand = new Float32Array(count * 3);
  // Four bytes, though only three are used: graphics drivers copy anything not aligned to four.
  const out = new Int8Array(count * 4);
  const colour = new Uint8Array(count * 4);
  order.forEach(({ hair }, i) => {
    const d = hair.dir.clone().setLength(hair.length);
    const bend = V3().crossVectors(d, randomDir()).setLength(hair.length * curl * rr(0.3, 1));
    const { hue, sat, light, glow } = hair.colour;
    hair.root.toArray(root, i * 3);
    d.toArray(along, i * 3);
    bend.toArray(bends, i * 3);
    strand.set([hair.radius * rr(0.75, 1.2), rnd() * TAU, hair.joint], i * 3);
    out.set(hair.out.clone().normalize().multiplyScalar(127).toArray(), i * 4);
    colour.set([(hue + 0.5) / 2, sat, light * rr(0.82, 1.12), glow].map((c) => clamp(c, 0, 1) * 255), i * 4);
  });
  const { position, index } = ribbon(segments);
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(index);
  g.setAttribute('position', position);
  g.setAttribute('aRoot', new THREE.InstancedBufferAttribute(root, 3));
  g.setAttribute('aDir', new THREE.InstancedBufferAttribute(along, 3));
  g.setAttribute('aCurl', new THREE.InstancedBufferAttribute(bends, 3));
  g.setAttribute('aStrand', new THREE.InstancedBufferAttribute(strand, 3));
  g.setAttribute('aOut', new THREE.InstancedBufferAttribute(out, 4, true));
  g.setAttribute('aColour', new THREE.InstancedBufferAttribute(colour, 4, true));

  const uWiden = { value: 1 };
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: THREE.DoubleSide,
    // Turns the fade into partial coverage, which needs no sorting.
    alphaToCoverage: true,
    uniforms: {
      ...lightUniforms,
      uJoints: { value: skeleton.boneTexture },
      uJointsSize: { value: skeleton.boneTextureSize },
      uTime,
      uPixel,
      uWiden,
      uSway: { value: sway },
      uFogColour: { value: FOG.color },
      uFogDensity: { value: FOG.density },
      uRootShade: { value: style.rootShade ?? 0.35 },
      uCoat: { value: style.coat ?? 0.7 },
      uShine: { value: style.shine ?? 0.12 },
    },
  });

  let most = count;
  onQuality((q) => (most = g.instanceCount = Math.ceil(count * q.hair)));
  const at = V3();
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false;
  m.onBeforeRender = (_renderer, _scene, camera) => {
    const distance = middle.getWorldPosition(at).distanceTo(camera.position) - REACH;
    g.instanceCount = Math.ceil(most * clamp(thinFrom / Math.max(distance, 0.01), FEWEST, 1));
    uWiden.value = Math.min(2.2, Math.sqrt(count / g.instanceCount));
    material.uniformsNeedUpdate = true;
  };
  scene.add(m);
  return m;
}
