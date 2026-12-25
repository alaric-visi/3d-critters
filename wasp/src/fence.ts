/**
 * THE FENCE: weathered rail between two posts; scrape marks paint into the rail
 */
import * as THREE from 'three';
import { rnd, rr, TAU, lin, V3, UP } from './utils';
import { ANISO, scene } from './scene';
import { makeCanvas, mesh, _q } from './helpers';

const RAIL = { W: 1.7, H: 0.55, L: 9 };
function woodCanvas(w: number, h: number, vertical?: boolean) {
  return makeCanvas(w, h, (g, W, H) => {
    g.fillStyle = '#4a453e';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 220; i++) {
      const c = rnd();
      g.strokeStyle = c < 0.6 ? `rgba(28,24,20,${rr(0.15, 0.4)})` : `rgba(130,122,110,${rr(0.08, 0.2)})`;
      g.lineWidth = rr(0.6, 2.5);
      const x = rnd() * W;
      g.beginPath();
      g.moveTo(x, 0);
      for (let y = 0; y <= H; y += H / 24)
        g.lineTo(x + Math.sin(y * 0.004 + i) * 14 + Math.sin(y * 0.02 + i * 3) * 3, y);
      g.stroke();
    }
    for (let i = 0; i < 14; i++) {
      g.strokeStyle = 'rgba(20,18,16,.8)';
      g.lineWidth = rr(1.5, 4);
      const x = rnd() * W,
        y = rnd() * H,
        l = rr(H * 0.05, H * 0.3);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + rr(-6, 6), y + l);
      g.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const x = rnd() * W,
        y = rnd() * H,
        r = rr(8, 20);
      const gr = g.createRadialGradient(x, y, 0, x, y, r * 2.5);
      gr.addColorStop(0, 'rgba(30,22,16,.9)');
      gr.addColorStop(0.4, 'rgba(60,50,40,.5)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(x, y, r, r * 2.5, 0, 0, 7);
      g.fill();
    }
    for (let i = 0; i < 34; i++) {
      const x = rnd() * W,
        y = rnd() * H,
        r = rr(5, 18),
        col = rnd() < 0.6 ? '150,168,105' : '200,175,80';
      for (let k = 0; k < 14; k++) {
        const a = rnd() * TAU,
          d = rnd() * r;
        g.fillStyle = `rgba(${col},${rr(0.2, 0.45)})`;
        g.beginPath();
        g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rr(1.5, r * 0.45), 0, 7);
        g.fill();
      }
    }
  });
}
// the top of the rail is a live canvas: x across, y along the length
const topC = woodCanvas(512, 2048);
(function () {
  const g = topC.getContext('2d')!;
  for (let i = 0; i < 9; i++) {
    const x = rr(0.25, 0.75) * 512,
      y = rr(0.1, 0.9) * 2048,
      l = rr(60, 260);
    g.strokeStyle = 'rgba(190,175,145,.5)';
    g.lineWidth = rr(5, 8);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + rr(-12, 12), y + l);
    g.stroke();
  }
})();
export const topT = new THREE.CanvasTexture(topC);
topT.encoding = THREE.sRGBEncoding;
topT.anisotropy = ANISO;
const sideT = new THREE.CanvasTexture(woodCanvas(256, 1024));
sideT.encoding = THREE.sRGBEncoding;
sideT.wrapS = sideT.wrapT = THREE.RepeatWrapping;
sideT.anisotropy = ANISO;
const sideMat = new THREE.MeshStandardMaterial({
  map: sideT,
  bumpMap: sideT,
  bumpScale: 0.02,
  roughness: 0.92,
  envMapIntensity: 0.4,
});
const topMat = new THREE.MeshStandardMaterial({
  map: topT,
  bumpMap: topT,
  bumpScale: 0.015,
  roughness: 0.9,
  envMapIntensity: 0.4,
});
const fence = new THREE.Group();
scene.add(fence);
const rail = new THREE.Mesh(new THREE.BoxGeometry(RAIL.W, RAIL.H, RAIL.L), [
  sideMat,
  sideMat,
  topMat,
  sideMat,
  sideMat,
  sideMat,
]);
rail.position.y = -RAIL.H / 2;
rail.castShadow = rail.receiveShadow = true;
fence.add(rail);
[-1, 1].forEach((s) => {
  const post = new THREE.Mesh(new THREE.BoxGeometry(1.4, 14, 1.4), sideMat);
  post.position.set(0, -6.4, s * (RAIL.L / 2 + 0.5));
  post.castShadow = post.receiveShadow = true;
  fence.add(post);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.0, 0.5, 4), sideMat);
  cap.position.set(0, 0.85, s * (RAIL.L / 2 + 0.5));
  cap.rotation.y = Math.PI / 4;
  fence.add(cap);
  const nail = mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 0.04, 12),
    new THREE.MeshStandardMaterial({ color: lin(0x6a3a1c), roughness: 0.7, metalness: 0.6 }),
    fence,
    V3(0.71, -0.25, s * (RAIL.L / 2 + 0.5)),
  );
  nail.rotation.z = Math.PI / 2;
  const streak = mesh(
    new THREE.PlaneGeometry(0.12, 1.2),
    new THREE.MeshStandardMaterial({ color: lin(0x5a2a10), roughness: 0.9, transparent: true, opacity: 0.5 }),
    fence,
    V3(0.705, -0.9, s * (RAIL.L / 2 + 0.5)),
  );
  streak.rotation.y = Math.PI / 2;
});
// tall grass silhouettes beyond the fence
(function () {
  const N = 600,
    im = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.03, 1, 4).translate(0, 0.5, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
      N,
    ),
    m4 = new THREE.Matrix4(),
    c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const x = rr(-9, 9),
      z = rr(-12, 12);
    if (Math.abs(x) < 1.6) continue;
    _q.setFromUnitVectors(UP, V3(rr(-0.25, 0.25), 1, rr(-0.25, 0.25)).normalize());
    m4.compose(V3(x, -4.5, z), _q, V3(1, rr(2.5, 5.5), 1));
    im.setMatrixAt(i, m4);
    c.set(rnd() < 0.5 ? 0x2a3a1e : 0x3a4a28).convertSRGBToLinear();
    im.setColorAt(i, c);
  }
  scene.add(im);
})();
// rail-space painting helpers
export function paintScrape(worldPt: THREE.Vector3, prevPt: THREE.Vector3) {
  const l = rail.worldToLocal(worldPt.clone()),
    p = rail.worldToLocal(prevPt.clone());
  if (Math.abs(l.x) > RAIL.W / 2 - 0.05 || Math.abs(l.z) > RAIL.L / 2) return;
  const X = (v: THREE.Vector3) => ((v.x + RAIL.W / 2) / RAIL.W) * 512,
    Y = (v: THREE.Vector3) => ((v.z + RAIL.L / 2) / RAIL.L) * 2048;
  const g = topC.getContext('2d')!;
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(200,184,150,.6)';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(X(p), Y(p));
  g.lineTo(X(l), Y(l));
  g.stroke();
  g.strokeStyle = 'rgba(235,224,200,.35)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(X(p) + 1.5, Y(p));
  g.lineTo(X(l) + 1.5, Y(l));
  g.stroke();
  topPaint.dirty = true;
}
export const topPaint = { dirty: false }; // set when a scrape mark is painted; flushed to the GPU by the behaviour step
export const motes = (() => {
  const N = 200,
    pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = rr(-8, 8);
    pos[i * 3 + 1] = rr(-3, 6);
    pos[i * 3 + 2] = rr(-8, 8);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sp = new THREE.CanvasTexture(
    makeCanvas(32, 32, (x) => {
      const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,240,220,1)');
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
      opacity: 0.5,
    }),
  );
  scene.add(p);
  return p;
})();

/* lights */
scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x1a1030, 0.55));
const key = new THREE.DirectionalLight(0xfff0dc, 1.6);
key.position.set(4, 8, 5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 25 });
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
key.shadow.radius = 3;
scene.add(key);
const rim = new THREE.PointLight(0x33ccff, 2.0, 70);
rim.position.set(-6, 3, -4);
scene.add(rim);
const rim2 = new THREE.PointLight(0xff33aa, 1.1, 70);
rim2.position.set(6, 0, -3);
scene.add(rim2);
const glint = new THREE.PointLight(0xffffff, 1.0, 45);
glint.position.set(2, 4, 8);
scene.add(glint);
