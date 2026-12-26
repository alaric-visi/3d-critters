/** Shape builders. */
import * as THREE from 'three';
import { TAU, V3 } from './utils';

type Vec3 = THREE.Vector3;
/** Radius at a fraction along a length. */
type Profile = (t: number) => number;

/** A surface from a function of (u, v), closed around u so that there is no seam. It faces the direction of du x dv. */
export function wrapped(nu: number, nv: number, at: (u: number, v: number) => Vec3) {
  const pos = new Float32Array(nu * (nv + 1) * 3);
  const index: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i < nu; i++) {
      at(i / nu, j / nv).toArray(pos, (j * nu + i) * 3);
      if (j === nv) continue;
      const next = (i + 1) % nu;
      const [a, b, c, d] = [j * nu + i, j * nu + next, (j + 1) * nu + i, (j + 1) * nu + next];
      index.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A rod that follows points smoothly. */
export function sweep(points: Vec3[], radius: Profile, rings = 16, sides = 6) {
  const curve = new THREE.CatmullRomCurve3(points);
  const { normals, binormals } = curve.computeFrenetFrames(rings, false);
  const centres = curve.getSpacedPoints(rings);
  return wrapped(sides, rings, (u, t) => {
    const k = Math.round(t * rings);
    const r = radius(t);
    return centres[k].clone().addScaledVector(normals[k], Math.cos(u * TAU) * r).addScaledVector(binormals[k], Math.sin(u * TAU) * r);
  });
}

/** Tapers from one radius to another and closes the tip. */
export const taper =
  (from: number, to: number): Profile =>
  (t) =>
    (from + (to - from) * t) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.9) / 0.1) ** 2));

/** Thins to a point at both ends. */
export const pointed =
  (radius: number, bluntness = 0.4): Profile =>
  (t) =>
    radius * Math.pow(Math.max(0, 1 - (2 * t - 1) ** 2), bluntness);

/** Smooth ball or egg, with an optional function to push its surface in and out. */
export const ball = (radii: Vec3, rings = 10, sides = 14, swell: (n: Vec3) => number = () => 1) =>
  wrapped(sides, rings, (u, v) => {
    const polar = v * Math.PI;
    const n = V3(Math.sin(polar) * Math.cos(u * TAU), Math.cos(polar), Math.sin(polar) * Math.sin(u * TAU));
    return n.clone().multiply(radii).multiplyScalar(swell(n));
  });

/** A slim spike with three sides. */
export function hair(from: Vec3, way: Vec3, length: number, radius = 0.0028) {
  const side = V3(way.y, -way.x + 0.01, way.z * 0.3).cross(way).normalize();
  const across = side.clone().cross(way);
  return wrapped(3, 1, (u, t) =>
    from
      .clone()
      .addScaledVector(way, t * length)
      .addScaledVector(side, Math.cos(u * TAU) * radius * (1 - 0.9 * t))
      .addScaledVector(across, Math.sin(u * TAU) * radius * (1 - 0.9 * t)),
  );
}


/** Joins shapes that have the same attributes. */
export function merge(pieces: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry();
  for (const [name, first] of Object.entries(pieces[0].attributes)) {
    const parts = pieces.map((g) => g.attributes[name].array as Float32Array);
    const data = new (first.array.constructor as Float32ArrayConstructor)(parts.reduce((sum, a) => sum + a.length, 0));
    let offset = 0;
    for (const part of parts) {
      data.set(part, offset);
      offset += part.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(data, first.itemSize, first.normalized));
  }
  const index: number[] = [];
  let base = 0;
  for (const g of pieces) {
    for (const i of g.index!.array as Uint16Array) index.push(i + base);
    base += g.attributes.position.count;
  }
  out.setIndex(index);
  return out;
}

/** Fills an attribute from each vertex's position. */
export function paint(g: THREE.BufferGeometry, name: string, size: number, value: (p: Vec3) => readonly number[]) {
  const { position } = g.attributes;
  const data = new Float32Array(position.count * size);
  const p = V3();
  for (let i = 0; i < position.count; i++) data.set(value(p.fromBufferAttribute(position as THREE.BufferAttribute, i)), i * size);
  return g.setAttribute(name, new THREE.BufferAttribute(data, size));
}
