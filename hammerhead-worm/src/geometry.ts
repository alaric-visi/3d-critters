/** Shape builders, and merging still things into one mesh. */
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAU, V3, clamp, type Rgb } from './utils';

type Vec3 = THREE.Vector3;
/** Radius at a fraction along a length. */
type Profile = (t: number) => number;

interface GridOptions {
  /** Join the last column to the first, making a tube. */
  closed?: boolean;
}

/** A surface from a function of (u, v). It faces the direction of du x dv. */
export function grid(nu: number, nv: number, at: (u: number, v: number) => Vec3, { closed = false }: GridOptions = {}) {
  const cols = closed ? nv : nv + 1;
  const pos = new Float32Array((nu + 1) * cols * 3);
  const uv = new Float32Array((nu + 1) * cols * 2);
  const index: number[] = [];
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j < cols; j++) {
      const k = i * cols + j;
      at(i / nu, j / nv).toArray(pos, k * 3);
      uv.set([i / nu, j / nv], k * 2);
    }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * cols + j;
      const a1 = i * cols + ((j + 1) % cols);
      index.push(a, a + cols, a1, a + cols, a1 + cols, a1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A closed-ended tube along a curve. */
export function sweep(points: Vec3[], radius: Profile, rings = 32, sides = 10) {
  const curve = new THREE.CatmullRomCurve3(points);
  const { normals, binormals } = curve.computeFrenetFrames(rings, false);
  const centres = curve.getSpacedPoints(rings);
  return grid(
    rings,
    sides,
    (t, v) => {
      const k = Math.round(t * rings);
      const near = Math.max(0, 1 - Math.min(t, 1 - t) / 0.04);
      const r = radius(t) * Math.sqrt(Math.max(0, 1 - near * near));
      return centres[k].clone().addScaledVector(normals[k], Math.cos(v * TAU) * r).addScaledVector(binormals[k], -Math.sin(v * TAU) * r);
    },
    { closed: true },
  );
}

/** Moves every vertex of a shape in place, then relights it. */
export function reshape(g: THREE.BufferGeometry, move: (p: Vec3) => void) {
  const { position } = g.attributes;
  const p = V3();
  for (let i = 0; i < position.count; i++) {
    move(p.fromBufferAttribute(position, i));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  // For shapes that have been drawn before.
  position.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

/** A lump of stone or soil: a ball pushed in and out. */
export const lump = (detail: number, rough: number, seed: number) =>
  reshape(new THREE.SphereGeometry(1, detail * 2, detail), (p) => {
    const wave = Math.sin(p.x * 2.7 + seed) * Math.sin(p.y * 3.1 + seed * 2) + 0.6 * Math.sin(p.z * 5.3 + p.x * 3.7 + seed * 3) * Math.cos(p.y * 4.9 + seed);
    p.multiplyScalar(1 + rough * wave);
  });

/** Gives every vertex a value worked out from its place. */
export function attribute(g: THREE.BufferGeometry, name: string, size: number, value: (p: Vec3, i: number) => readonly number[]) {
  const { position } = g.attributes;
  const data = new Float32Array(position.count * size);
  const p = V3();
  for (let i = 0; i < position.count; i++) data.set(value(p.fromBufferAttribute(position, i), i), i * size);
  return g.setAttribute(name, new THREE.BufferAttribute(data, size));
}
export const tint = (g: THREE.BufferGeometry, colour: Rgb | ((p: Vec3) => Rgb)) =>
  attribute(g, 'color', 3, typeof colour === 'function' ? colour : () => colour);

export function merge(pieces: THREE.BufferGeometry[]) {
  const whole = BufferGeometryUtils.mergeBufferGeometries(pieces);
  pieces.forEach((g) => g.dispose());
  return whole;
}

export function mesh(g: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D) {
  const m = new THREE.Mesh(g, material);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

interface Copy {
  at: THREE.Matrix4;
  colour: THREE.Color;
}
/** Many copies of one shape in a single draw call. */
export function repeat(g: THREE.BufferGeometry, material: THREE.Material, copies: Copy[], parent: THREE.Object3D) {
  const m = new THREE.InstancedMesh(g, material, copies.length);
  copies.forEach(({ at, colour }, i) => {
    m.setMatrixAt(i, at);
    m.setColorAt(i, colour);
  });
  m.castShadow = m.receiveShadow = true;
  // The bounds of one copy say nothing about the rest.
  m.frustumCulled = false;
  parent.add(m);
  return m;
}

export const colour = (h: number, s: number, l: number) => new THREE.Color().setHSL(h, s, clamp(l, 0, 1)).convertSRGBToLinear();
