/**
 * THE TARDIGRADE  (water bear: translucent cuticle over visible organs)
 * the body is a soft tube rebuilt each frame around a bending spine (u = 0 tail … 1 head)
 */
import * as THREE from 'three';
import { lin, V3, smooth, lerp, clamp, UP, TAU, rr, rnd } from './utils';
import { scene } from './scene';
import { iriMat, U_TIME } from './iridescence';
import { gridGeo, mesh, CONE, SPH_LO, SPH, sweep, basisFrom } from './helpers';
import { S } from './mossLeaf';
import { bodyT, bodyB, legT } from './textures';

export const M = {
  body: iriMat({
    pat: bodyT,
    bump: bodyB,
    bumpScale: 0.004,
    hue: 0.08,
    light: 0.52,
    rough: 0.3,
    metal: 0.45,
    transparent: true,
    depthWrite: false,
    rimA: 0.55,
    alpha: 0.72,
    glow: 0.05,
    film: 0.7,
  }),
  leg: iriMat({
    pat: legT,
    hue: 0.12,
    light: 0.52,
    rough: 0.3,
    metal: 0.45,
    transparent: true,
    depthWrite: false,
    rimA: 0.55,
    alpha: 0.85,
    glow: 0.05,
    film: 0.7,
  }),
  claw: iriMat({ hue: 0.55, light: 0.68, sat: 0.4, iri: 0.7, rough: 0.2, metal: 0.4, glow: 0.12 }),
  bulb: iriMat({ hue: 0.85, light: 0.5, rough: 0.25, metal: 0.55, glow: 0.1 }),
  stylet: iriMat({ hue: 0.6, light: 0.62, sat: 0.5, iri: 0.8, rough: 0.15, metal: 0.6, glow: 0.12 }),
  cellS: iriMat({ hue: 0.3, light: 0.66, sat: 0.7, iri: 0.8, rough: 0.3, metal: 0.3, glow: 0.22 }),
  mouth: iriMat({ hue: 0.02, light: 0.55, rough: 0.3, metal: 0.4, glow: 0.06 }),
  dark: new THREE.MeshStandardMaterial({ color: lin(0x0a0605), roughness: 0.6 }),
  eye: new THREE.MeshPhysicalMaterial({ color: lin(0x120806), roughness: 0.15, clearcoat: 1 }),
  gut: new THREE.MeshStandardMaterial({ color: lin(0xb89a6a), roughness: 0.55, emissive: 0x000000 }),
};
const tg = new THREE.Group();
scene.add(tg);
const NB = 56,
  NR = 40;
const bodyGeo = gridGeo(NB, NR, () => [0, 0, 0]);
const bodyMesh = mesh(bodyGeo, M.body, tg);
bodyMesh.renderOrder = 3;
bodyMesh.frustumCulled = false;
const gutGeo = gridGeo(36, 18, () => [0, 0, 0]);
export const gutMesh = mesh(gutGeo, M.gut, tg);
gutMesh.frustumCulled = false;
// spine samples
const SP: THREE.Vector3[] = [],
  STn: THREE.Vector3[] = [],
  SS: THREE.Vector3[] = [],
  SU: THREE.Vector3[] = [],
  SR = new Float32Array(NB + 1);
for (let i = 0; i <= NB; i++) {
  SP.push(V3());
  STn.push(V3());
  SS.push(V3());
  SU.push(V3());
}
export const pose = { L: 1.45, y: 0.56, dip: 0, sway: 0, swayPh: 0, tun: 0, roll: 0, pitchFront: 0 };
function radiusAt(u: number, tun: number) {
  const tail = Math.pow(smooth(u / 0.13), 0.55),
    head = lerp(1, 0.34, smooth((u - 0.8) / 0.2));
  let r = (0.52 + 0.05 * Math.sin(Math.PI * u)) * tail * head;
  [0.2, 0.38, 0.56, 0.74].forEach((f) => {
    r *= 1 - 0.07 * Math.exp(-(((u - f) / 0.025) ** 2));
  });
  r *= 1 + 0.012 * Math.sin(u * 120) * (1 + tun * 3);
  const tr =
    0.5 *
    Math.pow(Math.max(0, Math.sin(Math.PI * clamp((u - 0.04) / 0.92, 0, 1))), 0.42) *
    (1 + 0.04 * Math.sin(u * 48)); // the tun: a wrinkled barrel
  return lerp(r, tr, tun);
}
export function spineAt(u: number, out: THREE.Vector3) {
  const L = pose.L * (1 - 0.42 * pose.tun),
    z = (u - 0.5) * 2 * L;
  const dip = pose.dip * Math.pow(smooth((u - 0.5) / 0.5), 2),
    sway = pose.sway * Math.sin(pose.swayPh + u * 2.4) * (u - 0.25);
  return out.set(sway, pose.y - dip + 0.05 * pose.tun * Math.sin(Math.PI * u), z);
}
export function frameAt(u: number, P: THREE.Vector3, Tn: THREE.Vector3 | null, Sd: THREE.Vector3, Up: THREE.Vector3) {
  const i = clamp(u * NB, 0, NB),
    a = Math.floor(Math.min(i, NB - 1)),
    f = i - a;
  P.lerpVectors(SP[a], SP[a + 1], f);
  if (Tn) Tn.lerpVectors(STn[a], STn[a + 1], f).normalize();
  if (Sd) Sd.lerpVectors(SS[a], SS[a + 1], f).normalize();
  if (Up) Up.lerpVectors(SU[a], SU[a + 1], f).normalize();
  return lerp(SR[a], SR[a + 1], f);
}
export function buildBody() {
  for (let i = 0; i <= NB; i++) {
    spineAt(i / NB, SP[i]);
    SR[i] = radiusAt(i / NB, pose.tun);
  }
  for (let i = 0; i <= NB; i++) {
    STn[i].subVectors(SP[Math.min(NB, i + 1)], SP[Math.max(0, i - 1)]).normalize();
    SS[i].crossVectors(UP, STn[i]).normalize();
    SU[i].crossVectors(STn[i], SS[i]).normalize();
    if (pose.roll) {
      SS[i].applyAxisAngle(STn[i], pose.roll);
      SU[i].applyAxisAngle(STn[i], pose.roll);
    }
  }
  const p = bodyGeo.attributes.position;
  for (let i = 0; i <= NB; i++) {
    const R = SR[i];
    for (let j = 0; j <= NR; j++) {
      const a = (j / NR) * TAU,
        c = Math.cos(a),
        s = Math.sin(a),
        wy = s > 0 ? 0.9 : 0.72;
      const k = i * (NR + 1) + j;
      p.setXYZ(
        k,
        SP[i].x + SS[i].x * R * c + SU[i].x * R * s * wy,
        SP[i].y + SS[i].y * R * c + SU[i].y * R * s * wy,
        SP[i].z + SS[i].z * R * c + SU[i].z * R * s * wy,
      );
    }
  }
  p.needsUpdate = true;
  bodyGeo.computeVertexNormals();
  // gut: an inner tube from u .18 to .8
  const gp = gutGeo.attributes.position,
    P = V3(),
    Sd = V3(),
    Up = V3();
  for (let i = 0; i <= 36; i++) {
    const u = 0.18 + (0.62 * i) / 36,
      R =
        frameAt(u, P, null, Sd, Up) *
        0.42 *
        Math.pow(Math.sin((Math.PI * i) / 36), 0.6) *
        (1 + 0.12 * Math.sin(u * 40 + U_TIME.value * 1.5));
    for (let j = 0; j <= 18; j++) {
      const a = (j / 18) * TAU,
        k = i * 19 + j;
      gp.setXYZ(
        k,
        P.x + Sd.x * R * Math.cos(a) + Up.x * R * Math.sin(a) * 0.8,
        P.y - 0.04 + Sd.y * R * Math.cos(a) + Up.y * R * Math.sin(a) * 0.8,
        P.z + Sd.z * R * Math.cos(a) + Up.z * R * Math.sin(a) * 0.8,
      );
    }
  }
  gp.needsUpdate = true;
  gutGeo.computeVertexNormals();
}
// head: mouth cone with peribuccal lamellae, stylets, buccal tube; pharyngeal bulb; eyespots
export const head = new THREE.Group();
tg.add(head);
mesh(new THREE.CylinderGeometry(0.1, 0.17, 0.16, 24, 1, true).rotateX(Math.PI / 2), M.mouth, head, V3(0, 0, 0.02));
mesh(new THREE.TorusGeometry(0.1, 0.03, 10, 24), M.mouth, head, V3(0, 0, 0.1));
mesh(new THREE.CircleGeometry(0.07, 20), M.dark, head, V3(0, 0, 0.105));
const lamellae: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
for (let k = 0; k < 10; k++) {
  const a = (k / 10) * TAU,
    l = mesh(CONE, M.mouth, head, V3(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.1), V3(0.025, 0.07, 0.018));
  l.rotation.set(Math.PI / 2, 0, 0);
  l.rotateOnWorldAxis(V3(0, 0, 1), a);
  lamellae.push(l);
}
[
  [0.14, 0.06],
  [-0.14, 0.06],
  [0, 0.15],
  [0.1, -0.1],
  [-0.1, -0.1],
].forEach(([x, y]) => mesh(SPH_LO, M.mouth, head, V3(x, y, 0.05), 0.03)); // sensory papillae
export const stylets = new THREE.Group();
head.add(stylets);
[-1, 1].forEach((s) => {
  const st = mesh(
    new THREE.CylinderGeometry(0.006, 0.016, 0.62, 6).rotateX(Math.PI / 2),
    M.stylet,
    stylets,
    V3(s * 0.03, 0, -0.25),
  );
  st.rotation.y = -s * 0.05;
  mesh(CONE, M.stylet, stylets, V3(s * 0.026, 0, 0.06), V3(0.008, 0.06, 0.008)).rotation.x = Math.PI / 2;
});
export const buccal = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 8, 1, true).translate(0, 0.5, 0), M.stylet, tg);
buccal.renderOrder = 1;
export const bulb = new THREE.Group();
tg.add(bulb);
mesh(SPH, M.bulb, bulb, null, V3(0.12, 0.11, 0.16));
for (let k = 0; k < 3; k++) {
  const a = (k / 3) * TAU;
  mesh(SPH_LO, M.stylet, bulb, V3(Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0), V3(0.025, 0.025, 0.09));
} // placoids
export const eyes = [-1, 1].map((s) => mesh(SPH, M.eye, tg, null, 0.045));
// storage cells drifting in the body cavity
export const NSC = 56,
  scParams: [number, number, number, number, number][] = [];
for (let i = 0; i < NSC; i++) scParams.push([rr(0.12, 0.82), rnd() * TAU, rr(0.3, 0.7), rr(0.03, 0.055), rnd() * TAU]);
export const storage = new THREE.InstancedMesh(SPH_LO, M.cellS, NSC);
storage.frustumCulled = false;
tg.add(storage);

// legs: telescopic lobopods (tube along a bezier rebuilt each frame) with two double claws
export interface Leg {
  u: number;
  s: number;
  li: number;
  iv: boolean;
  geo: THREE.BufferGeometry;
  foot: THREE.Group;
  claws: THREE.Group[];
  toe: THREE.Vector3;
  lift: THREE.Vector3;
  target: THREE.Vector3;
  step: number;
  group: number;
  grip: number;
  home: THREE.Vector3;
  wig: number;
}
export const LEGS: Leg[] = [];
const NLU = 12,
  NLV = 14;
const clawGeo = (() => {
  const a = sweep(
    [V3(0, 0, 0), V3(0, 0.05, 0.06), V3(0, 0.04, 0.14), V3(0, -0.035, 0.18)],
    (t) => 0.024 * (1 - 0.85 * t) + 0.003,
    14,
    6,
  );
  const b = sweep(
    [V3(0, 0.02, 0.03), V3(0, 0.07, 0.07), V3(0, 0.05, 0.11)],
    (t) => 0.014 * (1 - 0.8 * t) + 0.002,
    10,
    5,
  );
  const pos = [...Array.from(a.attributes.position.array), ...Array.from(b.attributes.position.array)],
    nor = [...Array.from(a.attributes.normal.array), ...Array.from(b.attributes.normal.array)],
    off = a.attributes.position.count;
  const idx = [...Array.from(a.index!.array), ...Array.from(b.index!.array, (i) => i + off)];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
})();
[
  [0.7, -1, 0.0],
  [0.53, -1, 0.0],
  [0.36, -1, 0.0],
  [0.1, -1, 1],
].forEach(([u, _, iv], li) =>
  [-1, 1].forEach((s) => {
    const geo = gridGeo(NLU, NLV, () => [0, 0, 0]);
    const m = mesh(geo, M.leg, tg);
    m.renderOrder = 4;
    m.frustumCulled = false;
    const foot = new THREE.Group();
    tg.add(foot);
    const claws: THREE.Group[] = [];
    [-0.055, -0.02, 0.02, 0.055].forEach((cx, k) => {
      const g = new THREE.Group();
      g.position.set(cx, 0, 0);
      g.rotation.y = cx * 2.2;
      foot.add(g);
      mesh(clawGeo, M.claw, g, null, 1.3);
      claws.push(g);
    });
    LEGS.push({
      u,
      s,
      li,
      iv: !!iv,
      geo,
      foot,
      claws,
      toe: V3(),
      lift: V3(),
      target: V3(),
      step: -1,
      group: (li + (s > 0 ? 0 : 1)) % 2,
      grip: 1,
      home: V3(),
      wig: rnd() * TAU,
    });
  }),
);
export const _P = V3(),
  _Tn = V3(),
  _Sd = V3(),
  _Up = V3(),
  _h = V3(),
  _k = V3(),
  _a = V3(),
  _t = V3(),
  _tmp = V3(),
  _tmp2 = V3();
function legHip(L: Leg, out: THREE.Vector3) {
  const R = frameAt(L.u, _P, _Tn, _Sd, _Up),
    ang = L.iv ? -0.55 : -0.85;
  return out
    .copy(_P)
    .addScaledVector(_Sd, L.s * Math.cos(ang) * R * 0.82)
    .addScaledVector(_Up, Math.sin(ang) * R * 0.7);
}
export function legHome(L: Leg, out: THREE.Vector3) {
  legHip(L, out);
  out.x += L.s * (L.iv ? 0.24 : 0.3);
  out.z += L.iv ? -0.42 : L.li === 0 ? 0.12 : 0;
  out.y = S(out.x);
  return out;
}
export function buildLeg(L: Leg, ext: number) {
  legHip(L, _h);
  const p = L.geo.attributes.position;
  // retracted legs fold back into the body
  _a.lerpVectors(_h, L.toe, ext);
  _a.y = lerp(_h.y, L.toe.y, ext) + 0.05 * ext;
  _k.lerpVectors(_h, _a, 0.5).add(_tmp.set(L.s * 0.1 * ext, 0.12 * ext, 0));
  const rs = lerp(0.35, 1, ext);
  for (let i = 0; i <= NLU; i++) {
    const t = i / NLU,
      u = 1 - t;
    _P.set(
      u * u * _h.x + 2 * u * t * _k.x + t * t * _a.x,
      u * u * _h.y + 2 * u * t * _k.y + t * t * _a.y,
      u * u * _h.z + 2 * u * t * _k.z + t * t * _a.z,
    );
    _Tn
      .set(
        2 * u * (_k.x - _h.x) + 2 * t * (_a.x - _k.x),
        2 * u * (_k.y - _h.y) + 2 * t * (_a.y - _k.y),
        2 * u * (_k.z - _h.z) + 2 * t * (_a.z - _k.z),
      )
      .normalize();
    _Sd.crossVectors(_Tn, UP);
    if (_Sd.lengthSq() < 1e-6) _Sd.set(1, 0, 0);
    _Sd.normalize();
    _Up.crossVectors(_Sd, _Tn);
    const R = (0.16 - 0.05 * t + 0.012 * Math.sin(t * Math.PI * 6)) * rs;
    for (let j = 0; j <= NLV; j++) {
      const a = (j / NLV) * TAU,
        k = i * (NLV + 1) + j;
      p.setXYZ(
        k,
        _P.x + (_Sd.x * Math.cos(a) + _Up.x * Math.sin(a)) * R,
        _P.y + (_Sd.y * Math.cos(a) + _Up.y * Math.sin(a)) * R,
        _P.z + (_Sd.z * Math.cos(a) + _Up.z * Math.sin(a)) * R,
      );
    }
  }
  p.needsUpdate = true;
  L.geo.computeVertexNormals();
  // the foot and claws: facing forward (back for leg IV), hooks dug in during stance
  _t.set(L.s * 0.25, 0, L.iv ? -1 : 1).normalize();
  basisFrom(L.foot, _tmp.copy(_a).add(_tmp2.set(0, -0.06 * ext, 0)), _t, UP);
  L.foot.scale.setScalar(Math.max(0.001, ext));
  L.claws.forEach((c, k) => {
    c.rotation.x = lerp(-0.7, 0.32, L.grip) + 0.05 * Math.sin(k);
  });
}
