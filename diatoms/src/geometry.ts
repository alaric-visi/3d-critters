/** Shape builders. Every surface carries uv and tangents, so lace can be laid on it as relief. */
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Lace } from './lace';
import { TAU, UP, V3, type Rng } from './utils';

type Vec3 = THREE.Vector3;
/** Radius at a fraction along a length. */
type Profile = (t: number) => number;

/* ---------- surfaces ---------- */

interface GridOptions {
  /** The last column meets the first, as around a tube, so share their normals. */
  wraps?: boolean;
  /** Texture coordinate, if not simply (u, v). */
  uv?: (u: number, v: number) => readonly [number, number];
}

/** A surface from a function of (u, v). It faces the direction of du x dv. */
export function grid(nu: number, nv: number, at: (u: number, v: number) => Vec3, { wraps = false, uv = (u, v) => [u, v] }: GridOptions = {}) {
  const rows = nv + 1;
  const pos = new Float32Array((nu + 1) * rows * 3);
  const coords = new Float32Array((nu + 1) * rows * 2);
  const index: number[] = [];
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const k = i * rows + j;
      at(i / nu, j / nv).toArray(pos, k * 3);
      coords.set(uv(i / nu, j / nv), k * 2);
    }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * rows + j;
      index.push(a, a + rows, a + 1, a + rows, a + rows + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(coords, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  if (wraps) shareSeam(g.attributes.normal as THREE.BufferAttribute, rows, nu * rows);
  return g;
}

function shareSeam(normal: THREE.BufferAttribute, count: number, offset: number) {
  const n = V3();
  for (let j = 0; j < count; j++) {
    n.fromBufferAttribute(normal, j).add(V3().fromBufferAttribute(normal, j + offset)).normalize();
    normal.setXYZ(j, n.x, n.y, n.z);
    normal.setXYZ(j + offset, n.x, n.y, n.z);
  }
}

/** Spun around the vertical from [radius, height] at each step of `v`. Give the profile from the top down. */
export const lathe = (
  sides: number,
  rings: number,
  profile: (v: number, angle: number) => readonly [radius: number, y: number],
  uv: GridOptions['uv'],
) =>
  grid(
    sides,
    rings,
    (u, v) => {
      const a = u * TAU;
      const [r, y] = profile(v, a);
      return V3(Math.cos(a) * r, y, Math.sin(a) * r);
    },
    { wraps: true, uv },
  );

interface RodOptions {
  rings?: number;
  sides?: number;
}

/** A rod that follows points smoothly. */
export function sweep(points: Vec3[], radius: Profile, { rings = 16, sides = 6 }: RodOptions = {}) {
  const curve = new THREE.CatmullRomCurve3(points);
  const { normals, binormals } = curve.computeFrenetFrames(rings, false);
  const centres = curve.getSpacedPoints(rings);
  return grid(
    sides,
    rings,
    (u, t) => {
      const k = Math.round(t * rings);
      const r = radius(t);
      return centres[k].clone().addScaledVector(normals[k], Math.cos(u * TAU) * r).addScaledVector(binormals[k], Math.sin(u * TAU) * r);
    },
    { wraps: true },
  );
}

/** Tapers from one radius to another and closes the tip. */
export const taper =
  (from: number, to: number): Profile =>
  (t) =>
    (from + (to - from) * t) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.9) / 0.1) ** 2));

/** Thins to a point at both ends. */
const pointed =
  (radius: number): Profile =>
  (t) =>
    radius * Math.pow(Math.max(0, 1 - (2 * t - 1) ** 2), 0.35);

/** A straight spine. */
export const spine = (from: Vec3, to: Vec3, r0: number, r1 = r0 * 0.25, options: RodOptions = { rings: 6, sides: 5 }) =>
  sweep([from, from.clone().lerp(to, 0.5), to], taper(r0, r1), options);

/** Smooth ball or egg, with an optional function to push its surface in and out. */
export const ball = (radii: Vec3, { rings = 10, sides = 14 }: RodOptions = {}, swell: (n: Vec3) => number = () => 1) =>
  grid(
    sides,
    rings,
    (u, v) => {
      const polar = v * Math.PI;
      const n = V3(Math.sin(polar) * Math.cos(u * TAU), Math.cos(polar), Math.sin(polar) * Math.sin(u * TAU));
      return n.clone().multiply(radii).multiplyScalar(swell(n));
    },
    { wraps: true },
  );

/* ---------- finishing ---------- */

/** Fills an attribute with one value for every vertex. */
function fill(g: THREE.BufferGeometry, name: string, value: readonly number[]) {
  const { count } = g.attributes.position;
  const data = new Float32Array(count * value.length);
  for (let i = 0; i < count; i++) data.set(value, i * value.length);
  return g.setAttribute(name, new THREE.BufferAttribute(data, value.length));
}

interface ShellLook {
  hue?: number;
  /** 0 lets light through the lace's pores; 1 is solid glass. */
  solid?: number;
  /** Depth of the relief. */
  relief?: number;
}

/** Makes a surface ready for the `glass` material. */
export function shell(g: THREE.BufferGeometry, lace: Lace, { hue = 0, solid = lace === Lace.Spun ? 0.6 : 0, relief = 1 }: ShellLook = {}) {
  g.computeTangents();
  return fill(g, 'aShell', [hue, lace, solid, relief]);
}

/** Makes a surface ready for the `tissue` material. */
export function flesh(g: THREE.BufferGeometry, colour: THREE.Color) {
  g.deleteAttribute('uv');
  return fill(g, 'aColour', colour.toArray());
}

export const merge = (pieces: THREE.BufferGeometry[]) => BufferGeometryUtils.mergeBufferGeometries(pieces);

/** Frees a finished shape from memory once it is on the graphics chip. It cannot be read or edited after that. */
export function handOver(g: THREE.BufferGeometry) {
  g.computeBoundingSphere();
  const release = function (this: THREE.BufferAttribute) {
    this.array = new Float32Array(0);
  };
  [...Object.values(g.attributes), g.index!].forEach((attribute) => {
    const own = attribute as THREE.BufferAttribute;
    if (own.usage === THREE.StaticDrawUsage) own.onUpload(release);
  });
  return g;
}

/* ---------- placing ---------- */

export const turn = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
/** Rotation that takes the vertical to a direction. */
export const upright = (dir: Vec3) => new THREE.Quaternion().setFromUnitVectors(UP as Vec3, dir);
export const place = (at: Vec3, rotation = new THREE.Quaternion(), scale: number | Vec3 = 1) =>
  new THREE.Matrix4().compose(at, rotation, typeof scale === 'number' ? V3(scale, scale, scale) : scale);

/** A crooked thread wandering from a point. */
export function thread(start: Vec3, steps: number, stride: number, radius: number, { rr }: Rng, options: RodOptions = { rings: 12, sides: 4 }) {
  const points = [start];
  for (let i = 0; i < steps; i++) points.push(points[i].clone().add(V3(rr(-stride, stride), rr(-stride, stride), rr(-stride, stride))));
  return sweep(points, pointed(radius), options);
}
