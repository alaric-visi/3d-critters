/**
 * MICRO-FLORA: diatoms, green algae, sand grains, bacteria and drifting detritus
 */
import * as THREE from 'three';
import { lin, V3, rr, rnd, TAU } from './utils';
import { scene } from './scene';
import { makeCanvas, dataTex, mesh, SPH } from './helpers';

export interface Prop {
  g: THREE.Group;
  kind: number;
  r: number;
  x: number;
  z: number;
  ry: number;
  vx: number;
  vz: number;
  glide: number;
}
export const props: Prop[] = [];
const diaC = makeCanvas(64, 256, (g, W, H) => {
  g.fillStyle = '#c9a45a';
  g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 6) {
    g.fillStyle = 'rgba(90,60,20,.55)';
    g.fillRect(0, y, W, 2);
  }
  g.fillStyle = 'rgba(60,40,10,.8)';
  g.fillRect(W / 2 - 1, 0, 2, H);
});
const diaT = dataTex(diaC);
diaT.encoding = THREE.sRGBEncoding;
const diaMat = new THREE.MeshPhysicalMaterial({
  map: diaT,
  roughness: 0.15,
  clearcoat: 1,
  transparent: true,
  opacity: 0.88,
  envMapIntensity: 1.8,
  emissive: 0x5a3a10,
  emissiveIntensity: 0.25,
});
const algMat = new THREE.MeshPhysicalMaterial({
  color: lin(0x3aa53a),
  roughness: 0.3,
  clearcoat: 0.6,
  emissive: lin(0x0f4a10),
  emissiveIntensity: 0.6,
  transparent: true,
  opacity: 0.92,
});
const sandMat = new THREE.MeshPhysicalMaterial({
  color: lin(0xd8d0c0),
  roughness: 0.1,
  metalness: 0,
  clearcoat: 1,
  transparent: true,
  opacity: 0.6,
  envMapIntensity: 2.5,
});
const BAC = new THREE.CylinderGeometry(0.012, 0.012, 0.08, 6);
const bacMat = new THREE.MeshStandardMaterial({
  color: lin(0x9aa89a),
  roughness: 0.5,
  emissive: lin(0x203020),
  emissiveIntensity: 0.5,
});
function addProp(kind: number) {
  const g = new THREE.Group();
  scene.add(g);
  let r = 0.1;
  if (kind === 0) {
    r = 0.08;
    mesh(SPH, diaMat, g, V3(0, r * 0.6, 0), V3(0.09, 0.06, rr(0.3, 0.42)));
  } else if (kind === 1) {
    const n = 1 + ((rnd() * 4) | 0);
    r = 0.12;
    for (let k = 0; k < n; k++) {
      const s = rr(0.05, 0.09);
      mesh(SPH, algMat, g, V3(rr(-0.07, 0.07), s, rr(-0.07, 0.07)), s);
    }
  } else if (kind === 2) {
    const s = rr(0.1, 0.24);
    r = s;
    const m = mesh(
      new THREE.IcosahedronGeometry(1, 0),
      sandMat,
      g,
      V3(0, s * 0.6, 0),
      V3(s, s * rr(0.6, 0.9), s * rr(0.8, 1.2)),
    );
    m.rotation.set(rr(0, 3), rr(0, 3), rr(0, 3));
  } else {
    r = 0.05;
    for (let k = 0; k < 3; k++) {
      const b = mesh(BAC, bacMat, g, V3(rr(-0.06, 0.06), 0.015, rr(-0.06, 0.06)));
      b.rotation.set(Math.PI / 2, 0, rr(0, 3));
    }
  }
  const p = { g, kind, r, x: 0, z: 0, ry: rnd() * TAU, vx: 0, vz: 0, glide: kind === 0 ? rr(0.02, 0.06) : 0 };
  respawn(p, true);
  props.push(p);
}
export interface Drifter {
  g: THREE.Group;
  kind: number;
  r: number;
  x: number;
  z: number;
  ry: number;
  vx: number;
  vz: number;
  glide: number;
}
export function respawn(p: Drifter, init: boolean) {
  for (let k = 0; k < 20; k++) {
    p.x = rr(-4.2, 4.2);
    p.z = init ? rr(-12, 12) : rr(9, 13);
    if (Math.abs(p.x) > 1.4 || !init) break;
  }
  p.vx = p.vz = 0;
}
for (let i = 0; i < 14; i++) addProp(0);
for (let i = 0; i < 16; i++) addProp(1);
for (let i = 0; i < 14; i++) addProp(2);
for (let i = 0; i < 12; i++) addProp(3);
props.forEach((p) => {
  if (Math.abs(p.x) < 1.3 && Math.abs(p.z) < 4) p.x += Math.sign(p.x || 1) * 1.5;
});
export function nudgeProps(x: number, z: number, rad: number, force: number) {
  for (const p of props) {
    const dx = p.x - x,
      dz = p.z - z,
      d = Math.hypot(dx, dz);
    if (d < rad + p.r && d > 1e-4) {
      const k = force * (1 - d / (rad + p.r));
      p.vx += (dx / d) * k;
      p.vz += (dz / d) * k;
    }
  }
}
// drifting detritus
export const DN = 500,
  dPos = new Float32Array(DN * 3),
  dBase: [number, number, number, number][] = [];
for (let i = 0; i < DN; i++) {
  dBase.push([rr(-8, 8), rr(0, 2.2), rr(-12, 12), rnd() * TAU]);
}
export const dGeo = new THREE.BufferGeometry();
dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
const dotT = new THREE.CanvasTexture(
  makeCanvas(64, 64, (x) => {
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,.9)');
    gr.addColorStop(0.5, 'rgba(255,255,255,.25)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
  }),
);
scene.add(
  new THREE.Points(
    dGeo,
    new THREE.PointsMaterial({
      size: 0.06,
      map: dotT,
      color: 0xbfe8d8,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  ),
);
// chloroplasts sucked up through the stylets while feeding
export const CN = 40,
  cPos = new Float32Array(CN * 3),
  cLife = new Float32Array(CN),
  cFrom: THREE.Vector3[] = [];
for (let i = 0; i < CN; i++) {
  cFrom.push(V3());
  cPos[i * 3 + 1] = -99;
}
export const cGeo = new THREE.BufferGeometry();
cGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
scene.add(
  new THREE.Points(
    cGeo,
    new THREE.PointsMaterial({
      size: 0.07,
      map: dotT,
      color: 0x58ff4a,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  ),
);
