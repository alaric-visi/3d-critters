/**
 * HAIR
 * Every strand, from the bee's pile to the grass, is a curved ribbon turned towards the camera and lit as a
 * round fibre. A strand never gets thinner than about a pixel: it fades out instead, so distant hair stays
 * calm. Far away, fewer and wider strands are drawn.
 */
import * as THREE from 'three';
import { LIGHTS, keyShadow } from './environment';
import { onQuality } from './quality';
import { FOG, uPixel, uTime } from './scene';
import { V3, clamp, makeRng, type Rgb } from './utils';

export interface Hair {
  root: THREE.Vector3;
  /** Direction it leaves the surface; any length. */
  dir: THREE.Vector3;
  /** Way the surface below faces, which shades the coat as a whole. */
  out: THREE.Vector3;
  length: number;
  radius: number;
  /** sRGB. */
  colour: Rgb;
}
export interface HairStyle {
  /** Sideways bend as a fraction of length. */
  curl?: number;
  /** Downward droop as a fraction of length. */
  droop?: number;
  /** How far tips drift, as a multiple of the curl. */
  sway?: number;
  /** How much of the width is lost by the tip. */
  taper?: number;
  /** Brightness at the root, where strands shade each other. */
  rootShade?: number;
  /** 0 lights each strand alone, 1 lights the coat as one surface. */
  coat?: number;
  shine?: number;
  segments?: number;
  castShadow?: boolean;
  /** Darkens where something blocks the sun. */
  receiveShadow?: boolean;
  /** Distance at which strands start to thin out. */
  thinFrom?: number;
}

const { rr, dir: randomDir, rnd } = makeRng(90210);
/** However far away, keep at least this fraction of the strands. */
const FEWEST = 0.22;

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
  uToLight: { value: LIGHTS.map((l) => l.from.clone().normalize()) },
  uLightColour: { value: LIGHTS.map((l) => l.colour.clone().multiplyScalar(l.power)) },
};

const STRAND = `
attribute vec3 aRoot;
attribute vec3 aDir;
attribute vec3 aCurl;
attribute vec2 aStrand; // radius, phase
uniform float uTime, uSway, uTaper, uWiden;
vec3 strandAt(float t) {
  vec3 drift = aCurl * sin(uTime * 1.7 + aStrand.y) + aCurl.yzx * cos(uTime * 1.1 + aStrand.y * 2.0);
  return aRoot + aDir * t + (aCurl + drift * uSway) * t * t;
}
float strandRadius(float t) { return aStrand.x * uWiden * (1.0 - uTaper * pow(t, 1.6)); }
`;

const VERTEX = `
${STRAND}
attribute vec3 aOut;
attribute vec3 aColour;
uniform float uPixel;
uniform mat4 uShadowMatrix;
uniform sampler2D uShadowMap;
varying vec3 vTangent, vAcross, vView, vOut, vColour;
varying float vFog, vSide, vAlong, vFade, vSun;
#include <packing>
float sunAt(vec3 world) {
  vec4 s = uShadowMatrix * vec4(world, 1.0);
  if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
  float lit = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i < 2 ? -1.0 : 1.0, i == 0 || i == 2 ? -1.0 : 1.0) * 0.0009;
    lit += step(s.z - 0.0012, unpackRGBAToDepth(texture2D(uShadowMap, s.xy + o)));
  }
  return 0.25 * lit;
}
void main() {
  float t = position.y;
  vec3 p = strandAt(t);
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  vTangent = normalize(mat3(modelViewMatrix) * (aDir + 2.0 * aCurl * t));
  vView = normalize(-view.xyz);
  vAcross = normalize(cross(vTangent, vView));
  vOut = normalize(normalMatrix * aOut);
  float radius = strandRadius(t);
  float least = 0.6 * -view.z * uPixel;
  // Strands right in front of the lens melt away instead of blocking the view.
  vFade = clamp(radius / least, 0.0, 1.0) * smoothstep(0.35, 1.0, -view.z);
  view.xyz += vAcross * position.x * max(radius, least);
  vSide = position.x;
  vAlong = t;
  vColour = pow(aColour, vec3(2.2));
  vFog = -view.z;
#ifdef RECEIVE
  vSun = sunAt((modelMatrix * vec4(p + aOut * 0.06, 1.0)).xyz);
#else
  vSun = 1.0;
#endif
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = `
#include <common>
uniform float uRootShade, uCoat, uShine, uFogDensity;
uniform vec3 uToLight[${LIGHTS.length}];
uniform vec3 uLightColour[${LIGHTS.length}];
uniform vec3 uFogColour;
varying vec3 vTangent, vAcross, vView, vOut, vColour;
varying float vFog, vSide, vAlong, vFade, vSun;
void main() {
  vec3 T = normalize(vTangent);
  vec3 V = normalize(vView);
  vec3 N = normalize(vAcross * vSide + V * sqrt(max(0.0, 1.0 - vSide * vSide)));
  vec3 O = normalize(vOut);
  float deep = mix(uRootShade, 1.0, smoothstep(0.0, 0.75, vAlong));
  vec3 colour = vColour * (0.8 + 0.35 * vAlong);
  float up = inverseTransformDirection(normalize(mix(N, O, uCoat)), viewMatrix).y;
  vec3 lit = colour * mix(vec3(0.13, 0.11, 0.08), vec3(0.33, 0.35, 0.38), 0.5 + 0.5 * up);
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
    float sun = i == 0 ? vSun : 1.0;
    lit += uLightColour[i] * sun * (colour * (0.6 * across * faces + 0.45 * through) + (uShine * (0.35 + 0.65 * colour)) * sheen);
  }
  gl_FragColor = vec4(lit * deep, vFade);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColour, 1.0 - exp(-uFogDensity * uFogDensity * vFog * vFog));
}`;

/** The same strand seen from the light, for the shadow map. */
const DEPTH_VERTEX = `
${STRAND}
void main() {
  vec4 view = modelViewMatrix * vec4(strandAt(position.y), 1.0);
  vec3 along = mat3(modelViewMatrix) * (aDir + 2.0 * aCurl * position.y);
  view.xy += normalize(vec2(-along.y, along.x) + 1e-5) * position.x * strandRadius(position.y);
  gl_Position = projectionMatrix * view;
}`;
const DEPTH_FRAGMENT = `
#include <packing>
void main() { gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }`;

/** Adds strands to a part. Order is shuffled so drawing fewer thins them evenly. */
export function addHair(parent: THREE.Object3D, hairs: Hair[], style: HairStyle = {}) {
  const { curl = 0.18, droop = 0, sway = 0.12, taper = 0.93, segments = 4, thinFrom = 6 } = style;
  const count = hairs.length;
  const order = hairs.map((hair) => ({ hair, key: rnd() })).sort((a, b) => a.key - b.key);
  const root = new Float32Array(count * 3);
  const along = new Float32Array(count * 3);
  const bends = new Float32Array(count * 3);
  const strand = new Float32Array(count * 2);
  // Four bytes each, though only three are used: graphics drivers copy anything not aligned to four.
  const out = new Int8Array(count * 4);
  const colour = new Uint8Array(count * 4);
  const box = new THREE.Box3();
  let longest = 0;
  order.forEach(({ hair }, i) => {
    const d = hair.dir.clone().setLength(hair.length);
    const bend = V3().crossVectors(d, randomDir()).setLength(hair.length * curl * rr(0.3, 1));
    bend.y -= hair.length * droop * rr(0.5, 1);
    const tone = rr(0.82, 1.12);
    hair.root.toArray(root, i * 3);
    d.toArray(along, i * 3);
    bend.toArray(bends, i * 3);
    strand.set([hair.radius * rr(0.75, 1.2), rnd() * 6.28], i * 2);
    out.set(hair.out.clone().normalize().multiplyScalar(127).toArray(), i * 4);
    colour.set(hair.colour.map((c) => clamp(c * tone, 0, 1) * 255), i * 4);
    box.expandByPoint(hair.root);
    longest = Math.max(longest, hair.length);
  });
  const { position, index } = ribbon(segments);
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(index);
  g.setAttribute('position', position);
  g.setAttribute('aRoot', new THREE.InstancedBufferAttribute(root, 3));
  g.setAttribute('aDir', new THREE.InstancedBufferAttribute(along, 3));
  g.setAttribute('aCurl', new THREE.InstancedBufferAttribute(bends, 3));
  g.setAttribute('aStrand', new THREE.InstancedBufferAttribute(strand, 2));
  g.setAttribute('aOut', new THREE.InstancedBufferAttribute(out, 4, true));
  g.setAttribute('aColour', new THREE.InstancedBufferAttribute(colour, 4, true));
  g.boundingSphere = box.expandByScalar(longest * 1.3).getBoundingSphere(new THREE.Sphere());

  const uWiden = { value: 1 };
  const shape = { uTime, uSway: { value: sway }, uTaper: { value: taper }, uWiden };
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    defines: style.receiveShadow ? { RECEIVE: '' } : {},
    side: THREE.DoubleSide,
    // Turns the fade into partial coverage, which needs no sorting.
    alphaToCoverage: true,
    uniforms: {
      ...shape,
      ...lightUniforms,
      ...keyShadow.uniforms,
      uPixel,
      uFogColour: { value: FOG.color },
      uFogDensity: { value: FOG.density },
      uRootShade: { value: style.rootShade ?? 0.35 },
      uCoat: { value: style.coat ?? 0.7 },
      uShine: { value: style.shine ?? 0.12 },
    },
  });
  const m = new THREE.Mesh(g, material);
  if (style.castShadow) {
    m.castShadow = true;
    m.customDepthMaterial = new THREE.ShaderMaterial({ vertexShader: DEPTH_VERTEX, fragmentShader: DEPTH_FRAGMENT, uniforms: shape });
  }

  let most = count;
  onQuality((q) => (most = g.instanceCount = Math.ceil(count * q.hair)));
  const centre = V3();
  m.onBeforeRender = (_renderer, _scene, camera) => {
    keyShadow.refresh();
    const { radius } = g.boundingSphere!;
    const scale = m.matrixWorld.getMaxScaleOnAxis();
    const distance = centre.copy(g.boundingSphere!.center).applyMatrix4(m.matrixWorld).distanceTo(camera.position) - radius * scale;
    const share = clamp(thinFrom / Math.max(distance, 0.01), FEWEST, 1);
    g.instanceCount = Math.ceil(most * share);
    uWiden.value = Math.min(2.2, Math.sqrt(count / g.instanceCount));
    material.uniformsNeedUpdate = true;
  };
  parent.add(m);
  return m;
}
