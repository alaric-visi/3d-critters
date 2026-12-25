/**
 * HELPERS
 */
import * as THREE from 'three';
import { clamp, V3, UP, rr } from './utils';
import { ANISO } from './scene';

/** Base point, direction, length and radius of one instanced hair or spine. */
export type HairSpec = [base: THREE.Vector3, dir: THREE.Vector3, length: number, radius: number];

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
function lathe(len: number, rf: (s: number) => number, n = 12, rs = 12) {
  const p: THREE.Vector2[] = [];
  for (let i = 0; i <= rs; i++) {
    const s = i / rs;
    p.push(new THREE.Vector2(Math.max(rf(s), 0.0005), s * len));
  }
  return new THREE.LatheGeometry(p, n);
}
export const alongX = (len: number, rf: (s: number) => number, n?: number, rs?: number) =>
  lathe(len, rf, n, rs).rotateZ(-Math.PI / 2);
export const alongZ = (len: number, rf: (s: number) => number, n?: number, rs?: number) =>
  lathe(len, rf, n, rs).rotateX(Math.PI / 2);
export const SPH = new THREE.SphereGeometry(1, 28, 20),
  SPH_LO = new THREE.SphereGeometry(1, 10, 8);
const CONE = new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0);
export const HAIR = new THREE.CylinderGeometry(0, 1, 1, 3, 1).translate(0, 0.5, 0);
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
export function orient(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, up: THREE.Vector3) {
  _x.subVectors(to, from).normalize();
  _z.crossVectors(_x, up).normalize();
  _y.crossVectors(_z, _x);
  _m.makeBasis(_x, _y, _z);
  o.quaternion.setFromRotationMatrix(_m);
  o.position.copy(from);
}
export function instanced(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, list: HairSpec[]) {
  const im = new THREE.InstancedMesh(geo, mat, list.length),
    m4 = new THREE.Matrix4();
  list.forEach(([p, d, len, rad], i) => {
    _q.setFromUnitVectors(UP, d.clone().normalize());
    m4.compose(p, _q, V3(rad, len, rad));
    im.setMatrixAt(i, m4);
  });
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = true;
  parent.add(im);
  return im;
}
const randDir = () => V3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize();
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
export function bumpy(r: number, amp: number) {
  const g = new THREE.IcosahedronGeometry(r, 2),
    p = g.attributes.position,
    v = V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + amp * (Math.sin(v.x * 40) * Math.sin(v.y * 37) * Math.sin(v.z * 43)));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
