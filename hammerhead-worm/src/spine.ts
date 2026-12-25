/**
 * SPINE
 * Bends a mesh along a line of nodes, on the graphics chip. The mesh is modelled once, straight: x to its right,
 * y up from the sole, z back from the nose. Only the nodes are recalculated in each frame.
 */
import * as THREE from 'three';
import { uTime } from './scene';
import { V3 } from './utils';

const list = (count: number) => Array.from({ length: count }, () => V3());
const ROWS = 3;

const along = V3();

export class Spine {
  readonly at: THREE.Vector3[];
  /** Away from the sole. Need not be exact before `settle`, which squares it up. */
  readonly up: THREE.Vector3[];
  readonly ahead: THREE.Vector3[];
  /** To the animal's right. */
  readonly side: THREE.Vector3[];
  /** Width and thickness, as multiples of the model's. */
  readonly girth: Float32Array;
  readonly heft: Float32Array;
  /** How far the left and right edges hang below the middle of the sole. Negative is down. */
  readonly drape: { left: Float32Array; right: Float32Array };
  /** Distance between nodes at rest. */
  readonly step: number;

  /** Up to four values for the animal's own GLSL to use, as `uMood`. */
  readonly mood = new THREE.Vector4();

  private readonly data: Float32Array<ArrayBuffer>;
  private readonly texture: THREE.DataTexture;
  private readonly uniforms: Record<string, THREE.IUniform>;

  constructor(
    readonly count: number,
    readonly length: number,
  ) {
    [this.at, this.up, this.ahead, this.side] = [list(count), list(count), list(count), list(count)];
    this.girth = new Float32Array(count).fill(1);
    this.heft = new Float32Array(count).fill(1);
    this.drape = { left: new Float32Array(count), right: new Float32Array(count) };
    this.step = length / (count - 1);
    this.data = new Float32Array(count * ROWS * 4);
    this.texture = new THREE.DataTexture(this.data, count, ROWS, THREE.RGBAFormat, THREE.FloatType);
    this.texture.minFilter = this.texture.magFilter = THREE.NearestFilter;
    this.uniforms = { uTime, uSpine: { value: this.texture }, uSpan: { value: new THREE.Vector2(count, length) }, uMood: { value: this.mood } };
  }

  /** The nearest node to a fraction along the body. */
  nodeAt = (fraction: number) => Math.round(fraction * (this.count - 1));

  /** Works out every direction from the positions and rough ups. */
  settle() {
    const { at, up, ahead, side, count } = this;
    for (let i = 0; i < count; i++) {
      ahead[i].subVectors(at[Math.max(0, i - 1)], at[Math.min(count - 1, i + 1)]).normalize();
      side[i].crossVectors(ahead[i], up[i]);
      // Pointing straight up or down, as in a burrow: keep facing the way the last node did.
      if (side[i].lengthSq() < 0.02) side[i].copy(i ? side[i - 1] : along.set(1, 0, 0)).addScaledVector(ahead[i], -side[i].dot(ahead[i]));
      side[i].normalize();
      up[i].crossVectors(side[i], ahead[i]);
    }
  }

  /** Hands the nodes to the graphics chip. */
  upload() {
    const { at, up, ahead, side, girth, heft, drape, count, data, step } = this;
    for (let i = 0; i < count; i++) {
      const before = Math.max(0, i - 1);
      const after = Math.min(count - 1, i + 1);
      const gap = Math.max(1e-4, at[before].distanceTo(at[after]));
      // Positive where the body bends to its right.
      const bend = along.subVectors(ahead[before], ahead[after]).dot(side[i]) / gap;
      const stretch = gap / (step * (after - before));
      data.set([at[i].x, at[i].y, at[i].z, girth[i]], i * 4);
      data.set([up[i].x, up[i].y, up[i].z, heft[i]], (count + i) * 4);
      data.set([drape.left[i], drape.right[i], bend, stretch], (count * 2 + i) * 4);
    }
    this.texture.needsUpdate = true;
  }

  /** Makes a material follow the spine. `flex` is GLSL that may move `p` and turn `n` before the body is bent. */
  attach(shader: THREE.Shader, flex = '') {
    Object.assign(shader.uniforms, this.uniforms);
    const lit = shader.vertexShader.includes('#include <defaultnormal_vertex>');
    shader.vertexShader =
      BEND_GLSL.replace('FLEX', flex) +
      (lit
        ? shader.vertexShader
            .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; vec3 transformed = followSpine(position, objectNormal);')
            .replace('#include <begin_vertex>', '')
        : shader.vertexShader.replace('#include <begin_vertex>', 'vec3 unlit = vec3(0.0, 1.0, 0.0); vec3 transformed = followSpine(position, unlit);'));
  }

  /** Adds a mesh that follows the spine and casts a shadow that does too. */
  dress(geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, flex = '') {
    const skin = new THREE.Mesh(geometry, material);
    skin.frustumCulled = false;
    skin.castShadow = skin.receiveShadow = true;
    const shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    shadow.onBeforeCompile = (shader) => this.attach(shader, flex);
    shadow.customProgramCacheKey = () => 'spine shadow' + flex;
    skin.customDepthMaterial = shadow;
    parent.add(skin);
    return skin;
  }
}

/**
 * `aAcross` runs from -1 at the left edge to 1 at the right.
 * `vFlex`: squeeze along the body (positive) or stretch (negative), including that from bending sideways.
 */
const BEND_GLSL = `
uniform sampler2D uSpine;
uniform vec2 uSpan;
uniform vec4 uMood;
uniform float uTime;
attribute float aAcross;
varying float vFlex;
vec4 spineNode(float i, float row) {
  return texture2D(uSpine, vec2((clamp(i, 0.0, uSpan.x - 1.0) + 0.5) / uSpan.x, (row + 0.5) / ${ROWS}.0));
}
vec3 followSpine(vec3 p, inout vec3 n) {
  FLEX
  float f = clamp(p.z / uSpan.y, 0.0, 1.0) * (uSpan.x - 1.0);
  float i = min(floor(f), uSpan.x - 2.0);
  float t = f - i;
  vec4 b = spineNode(i, 0.0), c = spineNode(i + 1.0, 0.0);
  vec3 a = spineNode(i - 1.0, 0.0).xyz, d = spineNode(i + 2.0, 0.0).xyz;
  vec3 k1 = 0.5 * (c.xyz - a), k2 = a - 2.5 * b.xyz + 2.0 * c.xyz - 0.5 * d, k3 = 0.5 * (d - a) + 1.5 * (b.xyz - c.xyz);
  vec3 at = b.xyz + t * (k1 + t * (k2 + t * k3));
  vec3 back = normalize(k1 + t * (2.0 * k2 + 3.0 * t * k3));
  vec4 upHeft = mix(spineNode(i, 1.0), spineNode(i + 1.0, 1.0), t);
  vec4 rest = mix(spineNode(i, 2.0), spineNode(i + 1.0, 2.0), t);
  vec3 side = normalize(cross(upHeft.xyz, back));
  vec3 up = cross(back, side);
  float girth = mix(b.w, c.w, t);
  float hang = aAcross < 0.0 ? rest.x : rest.y;
  p.x *= girth;
  p.y = p.y * upHeft.w + hang * aAcross * aAcross;
  vFlex = 1.0 - rest.w + rest.z * p.x;
  n = normalize(side * n.x / girth + up * n.y / upHeft.w + back * n.z);
  return at + side * p.x + up * p.y;
}
`;
