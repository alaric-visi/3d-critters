/**
 * THE LOG: rotting, mossy bark that scrolls beneath the beetle;
 * slime-mould patches, glowing Mycena, bracket fungi and moss ride on it
 */
import * as THREE from 'three';
import { rnd, rr, TAU, V3, DS, lin, UP } from './utils';
import { ANISO, scene } from './scene';
import { makeCanvas, gridGeo, mesh, SPH_LO, _q } from './helpers';
import { LOG_R, logY } from './beetle';

export const LOG_L = 26;
const barkC = makeCanvas(512, 1024, (g, W, H) => {
  g.fillStyle = '#2a1c12';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 220; i++) {
    g.strokeStyle = `rgba(${rnd() < 0.6 ? '12,8,4' : '70,52,36'},${rr(0.3, 0.7)})`;
    g.lineWidth = rr(1, 5);
    let x = rnd() * W;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y <= H; y += 32) {
      x += rr(-4, 4);
      g.lineTo(x, y);
    }
    g.stroke();
  }
  for (let i = 0; i < 10; i++) {
    const x = rnd() * W,
      y = rnd() * H,
      w = rr(20, 60),
      h = rr(60, 200);
    g.fillStyle = 'rgba(95,70,46,.45)';
    g.beginPath();
    for (let k = 0; k <= 14; k++) {
      const a = (k / 14) * TAU,
        r = 1 + 0.25 * Math.sin(a * 3 + i);
      k
        ? g.lineTo(x + ((Math.cos(a) * w) / 2) * r, y + ((Math.sin(a) * h) / 2) * r)
        : g.moveTo(x + ((Math.cos(a) * w) / 2) * r, y + ((Math.sin(a) * h) / 2) * r);
    }
    g.fill();
  } // peeled bark showing soft wood
  for (let i = 0; i < 45; i++) {
    const x = rnd() * W,
      y = rnd() * H,
      r = rr(15, 60);
    for (let k = 0; k < 60; k++) {
      const a = rnd() * TAU,
        d = rnd() * r;
      g.fillStyle = `rgba(${rnd() < 0.5 ? '34,60,20' : '52,80,28'},${rr(0.25, 0.5)})`;
      g.beginPath();
      g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rr(1.5, 3.5), 0, 7);
      g.fill();
    }
  }
});
export const barkT = new THREE.CanvasTexture(barkC);
barkT.encoding = THREE.sRGBEncoding;
barkT.wrapS = barkT.wrapT = THREE.RepeatWrapping;
barkT.repeat.set(3, LOG_L / 5);
barkT.anisotropy = ANISO;
export const barkB = new THREE.CanvasTexture(barkC);
barkB.wrapS = barkB.wrapT = THREE.RepeatWrapping;
barkB.repeat.copy(barkT.repeat);
const log = new THREE.Mesh(
  new THREE.CylinderGeometry(LOG_R, LOG_R, LOG_L, 72, 1, true),
  new THREE.MeshStandardMaterial({ map: barkT, bumpMap: barkB, bumpScale: 0.05, roughness: 0.92 }),
);
log.rotation.x = Math.PI / 2;
log.position.y = -LOG_R;
log.receiveShadow = true;
scene.add(log);
// forest floor: dark leaf litter
(function () {
  const litC = makeCanvas(512, 512, (g, W, H) => {
    g.fillStyle = '#120c08';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 500; i++) {
      g.fillStyle = `rgba(${[
        [70, 40, 20],
        [50, 35, 15],
        [30, 40, 15],
        [90, 60, 30],
      ][(rnd() * 4) | 0].join(',')},${rr(0.3, 0.8)})`;
      g.save();
      g.translate(rnd() * W, rnd() * H);
      g.rotate(rnd() * TAU);
      g.beginPath();
      g.ellipse(0, 0, rr(6, 18), rr(3, 7), 0, 0, 7);
      g.fill();
      g.restore();
    }
  });
  const t = new THREE.CanvasTexture(litC);
  t.encoding = THREE.sRGBEncoding;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 10);
  const f = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }),
  );
  f.rotation.x = -Math.PI / 2;
  f.position.y = -LOG_R * 1.6;
  scene.add(f);
})();

// props live in log coordinates (angle around the log, z along it) and scroll with the bark
const onLog = (ang: number, z: number, lift = 0) =>
  V3(Math.sin(ang) * (LOG_R + lift), -LOG_R + Math.cos(ang) * (LOG_R + lift), z);
export const props: THREE.Object3D[] = [];
function addProp(obj: THREE.Group, ang: number, z: number, kind: 'slime' | 'myc' | 'br' | 'moss') {
  obj.userData = { ang, z, kind };
  scene.add(obj);
  props.push(obj);
  return obj;
}
// slime mould: a yellow plasmodial network pressed onto the bark
const slimeC = makeCanvas(256, 256, (g, W, H) => {
  g.clearRect(0, 0, W, H);
  const grow = (x: number, y: number, a: number, w: number, d: number) => {
    if (d > 7 || w < 0.6) return;
    const l = rr(14, 30),
      x2 = x + Math.cos(a) * l,
      y2 = y + Math.sin(a) * l;
    g.strokeStyle = `rgba(255,${200 + ((rnd() * 40) | 0)},40,${0.6 + (0.4 * w) / 6})`;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x2, y2);
    g.stroke();
    grow(x2, y2, a + rr(-0.6, 0.6), w * 0.85, d + 1);
    if (rnd() < 0.5) grow(x2, y2, a + rr(-1.4, 1.4), w * 0.6, d + 1);
  };
  for (let k = 0; k < 9; k++) grow(W / 2, H / 2, (k / 9) * TAU + rr(-0.2, 0.2), 6, 0);
  const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, 40);
  gr.addColorStop(0, 'rgba(255,230,70,.9)');
  gr.addColorStop(1, 'rgba(255,220,60,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
});
export const slimeT = new THREE.CanvasTexture(slimeC);
slimeT.encoding = THREE.sRGBEncoding;
function slimePatch() {
  const g = new THREE.Group();
  const w = 1.4;
  const geo = gridGeo(16, 16, (u, v) => {
    const x = (u - 0.5) * w;
    return [x, logY(x) + 0.012, (v - 0.5) * w];
  });
  const m = mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: slimeT,
      transparent: true,
      depthWrite: false,
      side: DS,
      roughness: 0.3,
      emissive: lin(0x6a5208),
      emissiveMap: slimeT,
      emissiveIntensity: 0.8,
    }),
    g,
  );
  m.castShadow = false;
  for (let i = 0; i < 10; i++) {
    const x = rr(-0.4, 0.4),
      z = rr(-0.4, 0.4);
    mesh(
      SPH_LO,
      new THREE.MeshStandardMaterial({ color: lin(0xf2c030), emissive: lin(0x5a3a00), roughness: 0.3 }),
      g,
      V3(x, logY(x) + 0.02, z),
      V3(rr(0.02, 0.05), 0.015, rr(0.02, 0.05)),
    );
  }
  return g;
}
// glowing Mycena cluster
const capMat = new THREE.MeshStandardMaterial({
  color: lin(0x1f5a24),
  emissive: lin(0x22d84a),
  emissiveIntensity: 1.7,
  roughness: 0.5,
  envMapIntensity: 0.2,
});
const stemMat = new THREE.MeshStandardMaterial({
  color: lin(0x2a4a28),
  emissive: lin(0x0e5a1c),
  emissiveIntensity: 0.7,
  roughness: 0.6,
  envMapIntensity: 0.2,
});
function mycena(n: number, s: number) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const h = rr(0.25, 0.6) * s,
      x = rr(-0.18, 0.18) * s,
      z = rr(-0.18, 0.18) * s,
      lean = V3(rr(-0.3, 0.3), 1, rr(-0.3, 0.3)).normalize();
    const st = mesh(
      new THREE.CylinderGeometry(0.012 * s, 0.018 * s, h, 6).translate(0, h / 2, 0),
      stemMat,
      g,
      V3(x, 0, z),
    );
    st.quaternion.setFromUnitVectors(UP, lean);
    const cap = mesh(
      new THREE.SphereGeometry(0.07 * s, 14, 8, 0, TAU, 0, Math.PI * 0.5),
      capMat,
      g,
      V3(x, 0, z).addScaledVector(lean, h),
    );
    cap.scale.y = 1.3;
    cap.quaternion.copy(st.quaternion);
    cap.castShadow = false;
  }
  return g;
}
// bracket fungus shelves
const brC = makeCanvas(256, 128, (g, W, H) => {
  for (let k = 0; k < 12; k++) {
    g.fillStyle = k % 2 ? '#6a3c1a' : '#9a5a24';
    g.fillRect(0, (k / 12) * H, W, H / 12 + 1);
  }
  g.fillStyle = 'rgba(240,220,180,.9)';
  g.fillRect(0, H * 0.94, W, H * 0.06);
});
const brT = new THREE.CanvasTexture(brC);
brT.encoding = THREE.sRGBEncoding;
function bracket(s: number) {
  const g = new THREE.Group();
  for (let k = 0; k < 3; k++) {
    const r = rr(0.35, 0.6) * s * (1 - k * 0.2);
    const geo = gridGeo(16, 8, (u, v) => {
      const a = (u - 0.5) * Math.PI,
        rad = v * r;
      return [Math.sin(a) * rad, -0.15 * v * v * r - 0.04 * (1 - v) * r, Math.cos(a) * rad];
    });
    mesh(geo, new THREE.MeshStandardMaterial({ map: brT, roughness: 0.75, side: DS }), g, V3(0, -k * 0.22 * s, 0));
  }
  return g;
}
const mossMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
function mossClump(s: number) {
  const g = new THREE.Group();
  const n = 420,
    im = new THREE.InstancedMesh(new THREE.ConeGeometry(0.01, 1, 3).translate(0, 0.5, 0), mossMat, n),
    m4 = new THREE.Matrix4(),
    c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU,
      d = Math.sqrt(rnd()) * 0.4 * s;
    _q.setFromUnitVectors(UP, V3(rr(-0.3, 0.3), 1, rr(-0.3, 0.3)).normalize());
    const hh = 0.06 * s * Math.sqrt(Math.max(0, 1 - (d / (0.4 * s)) ** 2));
    m4.compose(V3(Math.cos(a) * d, hh * 0.5, Math.sin(a) * d), _q, V3(1.4, rr(0.06, 0.14) * s, 1.4));
    im.setMatrixAt(i, m4);
    c.set(rnd() < 0.5 ? 0x2e5418 : 0x44702a).convertSRGBToLinear();
    im.setColorAt(i, c);
  }
  g.add(im);
  return g;
}
// place props around the log (scrolling with the bark)
export const glowLights: THREE.PointLight[] = [];
for (let k = 0; k < 3; k++) {
  addProp(slimePatch(), rr(-0.05, 0.05), -LOG_L / 2 + (k * LOG_L) / 3 + 4, 'slime');
}
[
  [0.55, 1],
  [-0.62, 4.5],
  [0.48, 8.5],
  [-0.5, 12.5],
  [0.66, 17],
  [-0.58, 21.5],
].forEach(([a, z], i) => {
  const m = addProp(mycena(7, 1.2), a, z - LOG_L / 2, 'myc');
  if (i < 3) {
    const l = new THREE.PointLight(0x4aff6a, 1.2, 4.5, 2);
    l.position.set(0, 0.3, 0);
    m.add(l);
    glowLights.push(l);
  }
});
[
  [1.15, 3],
  [-1.2, 10],
  [1.2, 15.5],
  [-1.1, 22],
].forEach(([a, z]) => addProp(bracket(1.3), a, z - LOG_L / 2, 'br'));
[
  [0.3, 2],
  [-0.35, 6.5],
  [0.4, 11],
  [-0.28, 16.5],
  [0.32, 20],
  [-0.4, 24],
].forEach(([a, z]) => addProp(mossClump(1), a, z - LOG_L / 2, 'moss'));
export function placeProp(o: THREE.Object3D) {
  const { ang, z, kind } = o.userData;
  o.position.copy(onLog(ang, z));
  o.rotation.set(0, 0, 0);
  if (kind !== 'slime') o.rotation.z = -ang;
  if (kind === 'br') {
    o.position.copy(onLog(ang, z, 0.05));
    o.rotation.set(0, ang > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
  }
}
props.forEach(placeProp);
// spores
export const motes = (() => {
  const N = 240,
    pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = rr(-8, 8);
    pos[i * 3 + 1] = rr(-3, 5);
    pos[i * 3 + 2] = rr(-8, 8);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sp = new THREE.CanvasTexture(
    makeCanvas(32, 32, (x) => {
      const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(190,255,190,1)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr;
      x.fillRect(0, 0, 32, 32);
    }),
  );
  const p = new THREE.Points(
    g,
    new THREE.PointsMaterial({
      size: 0.05,
      map: sp,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.45,
    }),
  );
  scene.add(p);
  return p;
})();

/* lights */
scene.add(new THREE.HemisphereLight(0xffffff, 0x101018, 0.45));
const key = new THREE.DirectionalLight(0xffffff, 1.35);
key.position.set(4, 8, 6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 25 });
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
key.shadow.radius = 3;
scene.add(key);
const rim = new THREE.PointLight(0x33ccff, 1.5, 70);
rim.position.set(-7, 4, -4);
scene.add(rim);
const rim2 = new THREE.PointLight(0xff33aa, 1.3, 70);
rim2.position.set(7, -1, -3);
scene.add(rim2);
const glint = new THREE.PointLight(0xffffff, 1.0, 55);
glint.position.set(2, 6, 9);
scene.add(glint);
