/**
 * THE TRILOBITE BEETLE (larviform female)
 */
import * as THREE from 'three';
import { DS, lin, clamp, smooth, V3, rr, UP, rnd, TAU } from './utils';
import { scene } from './scene';
import { iriMat } from './iridescence';
import { gridGeo, mesh, bumpy, _q, instanced, HAIR, SPH, SPH_LO, alongZ, orient, alongX } from './helpers';
import { plateT, plateB } from './textures';

export const beetle = new THREE.Group();
scene.add(beetle);
export const body = new THREE.Group();
beetle.add(body);
export const BODY_Y = 0.12;
body.position.y = BODY_Y;
const M = {
  plate: iriMat({
    pat: plateT,
    bump: plateB,
    bumpScale: 0.004,
    hue: 0.04,
    light: 0.5,
    rough: 0.32,
    metal: 0.55,
    side: DS,
  }),
  under: iriMat({ hue: 0.62, light: 0.18, iri: 0.6, rough: 0.5, metal: 0.3, side: DS }),
  tub: iriMat({ hue: 0.06, light: 0.38, iri: 1, rough: 0.3 }),
  head: iriMat({ hue: 0.02, light: 0.42, iri: 0.9, rough: 0.35 }),
  leg: iriMat({ hue: 0.14, light: 0.5, iri: 0.9, rough: 0.4, metal: 0.45 }),
  legD: iriMat({ hue: 0.1, light: 0.28, iri: 0.7, rough: 0.45 }),
  seta: iriMat({ hue: 0.2, light: 0.62, sat: 0.5, iri: 0.5, rough: 0.5 }),
  claw: new THREE.MeshStandardMaterial({ color: lin(0x140c08), roughness: 0.35, metalness: 0.4 }),
};
// a plate surface: u across (−1…1), v along (front 0 … rear 1); arched, with a pointed lateral process
function plateGeo(hw: number, len: number, spine: number, vp: number, kind: string) {
  return gridGeo(30, 16, (u, v) => {
    const s = u * 2 - 1,
      a = Math.abs(s);
    const tooth = spine * Math.pow(Math.max(0, 1 - Math.abs(v - vp) / 0.5), 1.6);
    let half = hw + tooth;
    if (kind === 'pron')
      half = hw * (0.5 + 0.5 * Math.pow(Math.sin(Math.PI * clamp(v * 0.9 + 0.1, 0, 1)), 0.6)) + tooth;
    if (kind === 'tail') half = (hw + tooth) * Math.sqrt(Math.max(0, 1 - Math.pow(v, 2.2) * 0.92));
    const edge = smooth((a - 0.55) / 0.45);
    const y =
      0.12 * Math.pow(Math.max(0, 1 - a * a * 1.6), 1.2) +
      0.012 -
      0.035 * edge +
      0.06 * (tooth / (spine || 1)) * smooth((a - 0.85) / 0.15);
    const z = -v * len + (kind === 'pron' ? 0.12 * (1 - a * a) * (1 - v) : 0);
    return [s * half, y, z];
  });
}
export interface Plate {
  g: THREE.Group;
  baseY: number;
  baseZ: number;
  idx: number;
}
export const plates: Plate[] = [];
export interface PlateSpec {
  hw: number;
  len: number;
  spine: number;
  vp: number;
  kind: string;
}
function addPlate(cfg: PlateSpec, z: number, y: number, idx: number) {
  const g = new THREE.Group();
  g.position.set(0, y, z);
  body.add(g);
  const geo = plateGeo(cfg.hw, cfg.len, cfg.spine, cfg.vp, cfg.kind);
  mesh(geo, M.plate, g);
  const under = mesh(geo, M.under, g, V3(0, -0.035, 0));
  under.scale.set(0.97, 1, 0.97);
  // tubercles: median keel + paramedian rows + lateral warts
  const tl: number[][] = [];
  const rows = [
    [0, 0.03],
    [-0.3, 0.026],
    [0.3, 0.026],
    [-0.62, 0.018],
    [0.62, 0.018],
  ];
  rows.forEach(([s, r]) => {
    const n = cfg.kind === 'pron' ? 4 : 2;
    for (let k = 0; k < n; k++) {
      const v = ((k + 0.5) / n) * 0.85 + 0.05,
        half = cfg.hw * (cfg.kind === 'pron' ? 0.85 : 1),
        x = s * half,
        a = Math.abs(s);
      tl.push(
        V3(
          x,
          0.12 * Math.pow(Math.max(0, 1 - a * a * 1.6), 1.2) + 0.02,
          -v * cfg.len + (cfg.kind === 'pron' ? 0.12 * (1 - a * a) * (1 - v) : 0),
        )
          .toArray()
          .concat([r]),
      );
    }
  });
  const tg = bumpy(1, 0.12),
    im = new THREE.InstancedMesh(tg, M.tub, tl.length),
    m4 = new THREE.Matrix4();
  tl.forEach((p, i) => {
    m4.compose(V3(p[0], p[1], p[2]), _q.identity(), V3(p[3], p[3] * 0.8, p[3] * 1.2));
    im.setMatrixAt(i, m4);
  });
  im.castShadow = true;
  g.add(im);
  // stiff bristles at each lateral process
  [-1, 1].forEach((s) => {
    const tipX = s * (cfg.hw + cfg.spine),
      tipZ = -cfg.vp * cfg.len;
    instanced(
      g,
      HAIR,
      M.seta,
      [0, 1, 2].map((k) => [
        V3(tipX * (0.9 - k * 0.06), 0.02, tipZ + k * 0.04),
        V3(s * 0.8, 0.5, -0.3 + k * 0.2),
        rr(0.06, 0.12),
        0.006,
      ]),
    );
  });
  plates.push({ g, baseY: y, baseZ: z, idx });
  return g;
}
addPlate({ hw: 0.7, len: 0.66, spine: 0.2, vp: 0.62, kind: 'pron' }, 1.3, 0.14, 0);
const N = 8;
for (let i = 0; i < N; i++) {
  const t = i / (N - 1);
  const hw = 0.66 + 0.06 * Math.sin(Math.min(1, i / 2) * Math.PI * 0.5) - 0.06 * Math.max(0, i - 2),
    spine = 0.28 + 0.1 * Math.sin(t * Math.PI) - 0.08 * t;
  addPlate(
    { hw, len: i === N - 1 ? 0.48 : 0.36, spine, vp: i === N - 1 ? 0.25 : 0.72, kind: i === N - 1 ? 'tail' : 'terg' },
    0.72 - i * 0.31,
    0.13 - i * 0.008,
    i + 1,
  );
}
// soft underbody
mesh(SPH, M.under, body, V3(0, -0.0, -0.4), V3(0.42, 0.09, 1.75));

// head: small, retractable under the pronotum
export const headNeck = new THREE.Group();
headNeck.position.set(0, 0, 1.15);
body.add(headNeck);
export const headG = new THREE.Group();
headNeck.add(headG);
mesh(SPH, M.head, headG, null, V3(0.15, 0.085, 0.13));
[-1, 1].forEach((s) => {
  mesh(
    SPH_LO,
    iriMat({ hue: 0.5, light: 0.3, rough: 0.08, metal: 0.7, film: 0.7 }),
    headG,
    V3(s * 0.12, 0.02, 0.06),
    0.035,
  );
  const mg = new THREE.Group();
  mg.position.set(s * 0.05, -0.03, 0.12);
  headG.add(mg);
  mesh(
    alongZ(0.08, (u) => 0.016 * (1 - u) + 0.002, 6, 3),
    M.legD,
    mg,
  ).rotation.y = -s * 0.4;
});
export interface Antenna {
  a: THREE.Group;
  s: number;
}
export const antennae: Antenna[] = [];
[-1, 1].forEach((s) => {
  const a = new THREE.Group();
  a.position.set(s * 0.09, 0.02, 0.11);
  headG.add(a);
  a.rotation.y = s * 0.4;
  let p = a;
  for (let k = 0; k < 6; k++) {
    const j = new THREE.Group();
    j.rotation.x = -0.05;
    p.add(j);
    mesh(
      alongZ(0.045, (u) => 0.016 * (1 - k * 0.1) * (0.8 + 0.2 * Math.sin(u * Math.PI)), 8, 3),
      k % 2 ? M.tub : M.head,
      j,
    );
    const n = new THREE.Group();
    n.position.z = 0.045;
    j.add(n);
    p = n;
  }
  antennae.push({ a, s });
});

// legs: short, mostly hidden under the armour, feet planted on the bark (two-bone IK)
export interface Leg {
  D: LegSpec;
  s: number;
  tro: THREE.Vector3;
  fem: THREE.Group;
  tib: THREE.Group;
  tar: THREE.Group;
  home: THREE.Vector3;
  toe: THREE.Vector3;
  lift: THREE.Vector3;
  target: THREE.Vector3;
  swinging: boolean;
  phase: number;
}
export const legs: Leg[] = [];
export const LOG_R = 3.2,
  logY = (x: number) => Math.sqrt(Math.max(0, LOG_R * LOG_R - x * x)) - LOG_R;
export interface LegSpec {
  hip: number[];
  tro: number[];
  a: number;
  b: number;
  tl: number;
  home: number[];
}
function buildLeg(D: LegSpec, s: number) {
  const hip = V3(s * D.hip[0], D.hip[1], D.hip[2]),
    tro = V3(s * D.tro[0], D.tro[1], D.tro[2]);
  const cg = new THREE.Group();
  body.add(cg);
  orient(cg, hip, tro, UP);
  mesh(
    alongX(hip.distanceTo(tro) + 0.02, (t) => 0.045 * (1 - 0.3 * t) + 0.012, 8, 5),
    M.legD,
    cg,
  );
  const fem = new THREE.Group(),
    tib = new THREE.Group(),
    tar = new THREE.Group();
  body.add(fem, tib, tar);
  mesh(
    alongX(D.a, (t) => 0.032 * (1 - 0.25 * t) + 0.01, 10, 6),
    M.leg,
    fem,
  );
  mesh(
    alongX(D.b, (t) => 0.022 * (1 - 0.3 * t) + 0.006, 8, 6),
    M.leg,
    tib,
  );
  instanced(
    tib,
    HAIR,
    M.seta,
    Array.from({ length: 10 }, () => {
      const x = rnd() * D.b,
        a = rnd() * TAU;
      return [
        V3(x, Math.cos(a) * 0.02, Math.sin(a) * 0.02),
        V3(0.6, Math.cos(a) - 0.4, Math.sin(a)),
        rr(0.02, 0.035),
        0.003,
      ];
    }),
  );
  mesh(
    alongX(D.tl, (u) => 0.014 * (1 - 0.4 * u) + 0.003, 6, 3),
    M.legD,
    tar,
  );
  mesh(
    alongX(0.03, (u) => 0.006 * (1 - u) + 0.001, 5, 3),
    M.claw,
    tar,
    V3(D.tl, 0, 0),
  ).rotation.z = -0.9;
  const home = V3(s * D.home[0], 0, D.home[1]);
  home.y = logY(home.x);
  const L = { D, s, tro, fem, tib, tar, home, toe: home.clone(), lift: V3(), target: V3(), swinging: false, phase: 0 };
  legs.push(L);
  return L;
}
const LEGDEF = [
  { hip: [0.16, 0, 0.95], tro: [0.24, -0.03, 0.98], a: 0.2, b: 0.22, tl: 0.1, home: [0.5, 1.22] },
  { hip: [0.2, 0, 0.5], tro: [0.28, -0.03, 0.5], a: 0.22, b: 0.24, tl: 0.11, home: [0.6, 0.55] },
  { hip: [0.2, 0, 0.08], tro: [0.28, -0.03, 0.05], a: 0.22, b: 0.26, tl: 0.12, home: [0.6, -0.05] },
];
LEGDEF.forEach((D, i) =>
  [-1, 1].forEach((s) => {
    const L = buildLeg(D, s);
    L.phase = (i % 2 === 0) === s < 0 ? 0 : 0.5;
  }),
);
