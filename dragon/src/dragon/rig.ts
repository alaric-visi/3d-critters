/**
 * RIG
 * The whole dragon hangs from a list of frames: a place, a sideways direction and an upward one. Every vertex
 * knows which frame it follows and where it sits relative to it. The frames go to the graphics chip as one small
 * texture, so posing hundreds of thousands of vertices costs the processor almost nothing. A vertex whose frame
 * number falls between two frames blends them, which is how skin bends.
 */
import * as THREE from 'three';
import { clamp } from '../utils';

const CAPACITY = 512;
const data = new Float32Array(CAPACITY * 3 * 4);
const texture = new THREE.DataTexture(data, CAPACITY, 3, THREE.RGBAFormat, THREE.FloatType);
export const uRig = { value: texture as THREE.Texture };
let used = 0;

/** A run of frames, such as a spine or a leg. */
export interface Chain {
  first: number;
  count: number;
}
export function addChain(count: number): Chain {
  const chain = { first: used, count };
  used += count;
  if (used > CAPACITY) throw new Error(`The rig holds ${CAPACITY} frames, not ${used}`);
  return chain;
}
/** The frame number a fraction of the way along. */
export const frameOn = (chain: Chain, t: number) => chain.first + clamp(t, 0, 1) * (chain.count - 1);

/** `side` and `up` must be at right angles. The third axis runs along the chain, towards its start. */
export function setFrame(i: number, at: THREE.Vector3, side: THREE.Vector3, up: THREE.Vector3, size = 1) {
  at.toArray(data, i * 4);
  data[i * 4 + 3] = size;
  side.toArray(data, (CAPACITY + i) * 4);
  up.toArray(data, (CAPACITY * 2 + i) * 4);
}
export const sendRig = () => (texture.needsUpdate = true);

const RIG_GLSL = `
uniform highp sampler2D uRig;
attribute float aFrame;
void rigFrame(out vec4 at, out mat3 axes) {
  int i = int(aFrame);
  float k = aFrame - float(i);
  at = mix(texelFetch(uRig, ivec2(i, 0), 0), texelFetch(uRig, ivec2(i + 1, 0), 0), k);
  vec3 side = mix(texelFetch(uRig, ivec2(i, 1), 0), texelFetch(uRig, ivec2(i + 1, 1), 0), k).xyz;
  vec3 up = mix(texelFetch(uRig, ivec2(i, 2), 0), texelFetch(uRig, ivec2(i + 1, 2), 0), k).xyz;
  axes = mat3(side, up, cross(side, up));
}
`;
const RIG_POSITION = 'vec3 transformed = rigAt.xyz + rigAxes * position * rigAt.w;';
const RIG_LOOKUP = 'vec4 rigAt; mat3 rigAxes; rigFrame(rigAt, rigAxes);';

/** Makes a standard material's vertices follow the rig. */
export const followRig = (vertexShader: string) =>
  RIG_GLSL +
  vertexShader
    .replace('#include <beginnormal_vertex>', `${RIG_LOOKUP}\n  vec3 objectNormal = normalize(rigAxes * normal);`)
    .replace('#include <begin_vertex>', RIG_POSITION);

/** For drawing the shadow. */
export function riggedShadow() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRig = uRig;
    shader.vertexShader = RIG_GLSL + shader.vertexShader.replace('#include <begin_vertex>', `${RIG_LOOKUP}\n  ${RIG_POSITION}`);
  };
  return m;
}
