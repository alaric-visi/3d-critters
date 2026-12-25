/**
 * HELPERS
 */
import * as THREE from 'three';
import { clamp, V3 } from './utils';
import { ANISO } from './scene';

export function makeCanvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  return c;
}
export function dataTex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = ANISO;
  return t;
}
export function bumpOf(c: HTMLCanvasElement) {
  const o = makeCanvas(c.width, c.height, (g) => g.drawImage(c, 0, 0));
  const g = o.getContext('2d')!,
    d = g.getImageData(0, 0, o.width, o.height),
    p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    p[i] = p[i + 1] = p[i + 2] = p[i];
    p[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(o);
  t.anisotropy = ANISO;
  return t;
}
export const D = (r: number, g: number, b: number, a = 1) =>
  `rgba(${Math.round(clamp(r, 0, 1) * 255)},${Math.round(clamp(g, 0, 1) * 255)},${Math.round(clamp(b, 0, 1) * 255)},${a})`;
export const SPH = new THREE.SphereGeometry(1, 28, 20),
  SPH_LO = new THREE.SphereGeometry(1, 10, 8);
export const CONE = new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0);
export const _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  _x = V3(),
  _y = V3(),
  _z = V3();
export function mesh<G extends THREE.BufferGeometry, M extends THREE.Material>(
  geo: G,
  mat: M,
  parent?: THREE.Object3D | null,
  pos?: THREE.Vector3 | null,
  scl?: number | THREE.Vector3,
) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.copy(pos);
  if (scl !== undefined) typeof scl === 'number' ? m.scale.setScalar(scl) : m.scale.copy(scl);
  m.castShadow = true;
  m.receiveShadow = true;
  parent && parent.add(m);
  return m;
}
export function gridGeo(NU: number, NV: number, fn: (u: number, v: number) => ArrayLike<number>) {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  for (let i = 0; i <= NU; i++)
    for (let j = 0; j <= NV; j++) {
      const u = i / NU,
        v = j / NV,
        p = fn(u, v);
      pos.push(p[0], p[1], p[2]);
      uv.push(u, v);
    }
  for (let i = 0; i < NU; i++)
    for (let j = 0; j < NV; j++) {
      const a = i * (NV + 1) + j,
        b = a + NV + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export function sweep(pts: THREE.Vector3[], rf: (s: number) => number, seg = 16, rad = 6) {
  const c = new THREE.CatmullRomCurve3(pts),
    g = new THREE.TubeGeometry(c, seg, 1, rad, false),
    p = g.attributes.position,
    P = V3(),
    Q = V3();
  for (let i = 0; i <= seg; i++) {
    c.getPointAt(i / seg, P);
    const r = rf(i / seg);
    for (let j = 0; j <= rad; j++) {
      const k = i * (rad + 1) + j;
      Q.fromBufferAttribute(p, k).sub(P).multiplyScalar(r).add(P);
      p.setXYZ(k, Q.x, Q.y, Q.z);
    }
  }
  g.computeVertexNormals();
  return g;
}
export function basisFrom(o: THREE.Object3D, pos: THREE.Vector3, fwd: THREE.Vector3, up: THREE.Vector3) {
  _z.copy(fwd).normalize();
  _x.crossVectors(up, _z).normalize();
  _y.crossVectors(_z, _x);
  _m.makeBasis(_x, _y, _z);
  o.quaternion.setFromRotationMatrix(_m);
  o.position.copy(pos);
}
