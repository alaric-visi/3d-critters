/**
 * THE WASP
 */
import * as THREE from 'three';
import { DS, lin, V3, rr, lerp, clamp, UP, rnd, TAU } from './utils';
import { scene } from './scene';
import { iriMat } from './iridescence';
import { mesh, SPH, SPH_LO, instanced, HAIR, randDir, alongZ, gridGeo, CONE, orient, alongX } from './helpers';
import { tergT, sternT, faceT, eyeT, eyeB, foreT, hindT } from './textures';

export const wasp = new THREE.Group();
scene.add(wasp);
export const body = new THREE.Group();
wasp.add(body);
wasp.scale.setScalar(0.5);
const leftSide = new THREE.Group();
leftSide.scale.x = -1;
body.add(leftSide);
const sides = [body, leftSide];

const M = {
  dark: iriMat({ hue: 0.62, light: 0.22, iri: 1, rough: 0.2, metal: 0.65 }),
  bright: iriMat({ hue: 0.04, light: 0.55, iri: 1, rough: 0.24, metal: 0.55 }),
  terg: iriMat({ pat: tergT, hue: 0.62, light: 0.5, rough: 0.2, metal: 0.6, side: DS }),
  stern: iriMat({ pat: sternT, hue: 0.62, light: 0.5, rough: 0.3, side: DS }),
  face: iriMat({ pat: faceT, hue: 0.62, light: 0.55, rough: 0.26 }),
  eye: iriMat({
    pat: eyeT,
    bump: eyeB,
    bumpScale: 0.0015,
    hue: 0.5,
    light: 0.35,
    rough: 0.08,
    metal: 0.7,
    env: 1.8,
    film: 0.7,
  }),
  leg: iriMat({ hue: 0.06, light: 0.5, iri: 0.9, rough: 0.3, metal: 0.5 }),
  legD: iriMat({ hue: 0.66, light: 0.24, iri: 0.8, rough: 0.3 }),
  ant: iriMat({ hue: 0.66, light: 0.24, iri: 0.8, rough: 0.3 }),
  antB: iriMat({ hue: 0.1, light: 0.5, iri: 0.8, rough: 0.3 }),
  seta: iriMat({ hue: 0.1, light: 0.6, sat: 0.5, iri: 0.5, rough: 0.5 }),
  claw: new THREE.MeshStandardMaterial({ color: lin(0x140c08), roughness: 0.3, metalness: 0.4 }),
  ocel: new THREE.MeshStandardMaterial({
    color: lin(0xffe0a0),
    emissive: lin(0x553311),
    roughness: 0.15,
    metalness: 0.3,
  }),
  pulp: new THREE.MeshStandardMaterial({ color: lin(0xb8ab98), roughness: 0.95 }),
};

// mesosoma: pronotal collar, mesoscutum, scutellum, metanotum, propodeum
const thor = new THREE.Group();
body.add(thor);
mesh(SPH, M.dark, thor, V3(0, 0.04, 0.86), V3(0.24, 0.22, 0.32));
{
  const col = mesh(new THREE.TorusGeometry(0.175, 0.026, 10, 28, Math.PI * 1.2), M.bright, thor, V3(0, 0.04, 1.07));
  col.rotation.set(0, 0, -Math.PI * 0.1);
  col.scale.z = 0.7;
} // pronotal collar
mesh(SPH, M.dark, thor, V3(0, 0.02, 1.08), V3(0.17, 0.16, 0.08));
mesh(SPH, M.dark, thor, V3(0, 0.16, 0.58), V3(0.13, 0.07, 0.09)); // scutellum
[-1, 1].forEach((s) => mesh(SPH_LO, M.bright, thor, V3(s * 0.06, 0.215, 0.6), V3(0.04, 0.012, 0.035))); // scutellar spots
mesh(SPH, M.bright, thor, V3(0, 0.12, 0.49), V3(0.1, 0.04, 0.04)); // metanotal band
mesh(SPH, M.dark, thor, V3(0, 0.0, 0.42), V3(0.19, 0.17, 0.13)); // propodeum
[-1, 1].forEach((s) => {
  mesh(SPH_LO, M.bright, thor, V3(s * 0.12, 0.02, 0.4), V3(0.04, 0.07, 0.04));
  mesh(SPH_LO, M.bright, thor, V3(s * 0.21, -0.02, 0.82), V3(0.03, 0.06, 0.09));
});
instanced(
  thor,
  HAIR,
  M.seta,
  Array.from({ length: 260 }, () => {
    const d = randDir();
    return [V3(d.x * 0.24, 0.04 + d.y * 0.22, 0.86 + d.z * 0.32), d.clone().add(V3(0, 0.3, 0)), rr(0.02, 0.05), 0.003];
  }),
);
// petiole & gaster
mesh(
  alongZ(0.14, (u) => 0.055 + 0.02 * Math.sin(Math.PI * u), 10, 6),
  M.dark,
  body,
  V3(0, -0.01, 0.24),
);
export const gaster = new THREE.Group();
gaster.position.set(0, -0.02, 0.26);
body.add(gaster);
export const gSegs: THREE.Group[] = [];
function shellGeo(rx0: number, ry0: number, rx1: number, ry1: number, len: number, a0: number, a1: number) {
  return gridGeo(6, 28, (s, q) => {
    const a = lerp(a0, a1, q),
      rx = lerp(rx0, rx1, s),
      ry = lerp(ry0, ry1, s);
    return [rx * Math.sin(a), ry * Math.cos(a), -s * len];
  });
}
const GB = [0.07, 0.25, 0.32, 0.335, 0.3, 0.23, 0.13];
[
  [0.0, 0.3],
  [-0.28, 0.32],
  [-0.58, 0.33],
  [-0.88, 0.3],
  [-1.16, 0.27],
  [-1.42, 0.22],
].forEach(([z, len], i) => {
  const w0 = GB[i] * (i ? 0.94 : 1),
    w1 = GB[i + 1] * 1.02;
  const g = new THREE.Group();
  g.position.set(0, -0.02 - i * 0.018, z);
  gaster.add(g);
  gSegs.push(g);
  mesh(shellGeo(w0, w0 * 0.92, w1, w1 * 0.92, len + 0.03, -1.8, 1.8), M.terg, g);
  mesh(shellGeo(w0 * 0.96, w0 * 0.82, w1 * 0.97, w1 * 0.84, len + 0.02, Math.PI - 1.4, Math.PI + 1.4), M.stern, g);
  mesh(SPH_LO, M.legD, g, V3(0, 0, -len * 0.5), V3(Math.min(w0, w1) * 0.92, Math.min(w0, w1) * 0.82, len * 0.52));
});
export const sting = mesh(
  alongZ(0.18, (u) => 0.022 * (1 - u) + 0.001, 6, 4),
  M.claw,
  gaster,
  V3(0, -0.1, -1.62),
);
sting.rotation.x = Math.PI;

// head: emarginate (kidney) eyes wrapping the antennal sockets, ocelli, patterned face, toothed mandibles
export const head = new THREE.Group();
head.position.set(0, 0.02, 1.26);
head.rotation.x = 0.5;
body.add(head);
mesh(SPH, M.dark, head, null, V3(0.19, 0.17, 0.12));
mesh(SPH, M.face, head, V3(0, -0.06, 0.07), V3(0.12, 0.12, 0.07));
[-1, 1].forEach((s) => {
  const eg = SPH.clone(),
    pa = eg.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const y = pa.getY(i),
      z = pa.getZ(i);
    pa.setX(i, pa.getX(i) - s * 0.55 * Math.exp(-((y - 0.25) ** 2) / 0.08) * Math.max(0, z));
  }
  eg.computeVertexNormals();
  const e = mesh(eg, M.eye, head, V3(s * 0.14, 0.0, 0.02), V3(0.07, 0.15, 0.1));
  e.rotation.y = s * 0.3;
  mesh(
    SPH_LO,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, envMapIntensity: 2 }),
    head,
    V3(s * 0.17, 0.06, 0.08),
    0.012,
  );
  mesh(SPH_LO, M.bright, head, V3(s * 0.1, 0.07, 0.1), V3(0.025, 0.035, 0.02)); // yellow eye notch fill
});
(
  [
    [-0.035, 0.13, 0.06],
    [0.035, 0.13, 0.06],
    [0, 0.15, 0.09],
  ] as const
).forEach((p) => mesh(SPH_LO, M.ocel, head, V3(...p), 0.014));
export interface Mandible {
  mg: THREE.Group;
  s: number;
}
export const mandibles: Mandible[] = [];
[-1, 1].forEach((s) => {
  const mg = new THREE.Group();
  mg.position.set(s * 0.06, -0.15, 0.08);
  head.add(mg);
  const mm = mesh(SPH, M.bright, mg, V3(-s * 0.025, -0.02, 0.01), V3(0.045, 0.03, 0.035));
  mm.rotation.z = s * 0.4;
  instanced(
    mg,
    CONE,
    M.claw,
    [0, 1, 2, 3].map((k) => [
      V3(-s * (0.03 + k * 0.014), -0.035 - k * 0.004, 0.015),
      V3(-s * 0.3, -1, 0.2),
      0.02,
      0.007,
    ]),
  );
  mandibles.push({ mg, s });
});
export const pulp = mesh(new THREE.IcosahedronGeometry(1, 2), M.pulp, head, V3(0, -0.21, 0.1), 0.001);
// antennae: scape, pedicel, 11 flagellomeres with a curled tip
export interface Antenna {
  r: THREE.Group;
  fl: THREE.Group;
  J: THREE.Group[];
  s: number;
}
export const antennae: Antenna[] = [];
[-1, 1].forEach((s) => {
  const r = new THREE.Group();
  r.position.set(s * 0.045, 0.05, 0.1);
  head.add(r);
  r.rotation.set(-1.0, s * 0.3, 0);
  mesh(
    alongZ(0.15, (u) => 0.017 * (1 - 0.2 * u), 8, 4),
    M.antB,
    r,
  );
  const fl = new THREE.Group();
  fl.position.z = 0.15;
  r.add(fl);
  fl.rotation.set(1.1, s * 0.3, 0);
  let p = fl;
  const J: THREE.Group[] = [];
  for (let k = 0; k < 12; k++) {
    const j = new THREE.Group();
    j.userData.b = k > 8 ? 0.18 : 0.03;
    j.rotation.x = j.userData.b;
    p.add(j);
    mesh(
      alongZ(0.045, (u) => 0.014 * (k > 3 && k < 10 ? 1.1 : 0.9) * (0.85 + 0.15 * Math.sin(u * Math.PI)), 6, 3),
      M.ant,
      j,
    );
    const n = new THREE.Group();
    n.position.z = 0.045;
    j.add(n);
    p = n;
    J.push(j);
  }
  antennae.push({ r, fl, J, s });
});

// wings: folded lengthwise at rest (as vespids do), ghost copies blur the beat in flight
function wingGeo(L: number, W: number) {
  return gridGeo(30, 10, (u, v) => {
    const env =
      Math.pow(Math.sin(Math.PI * clamp(u * 1.04 + 0.05, 0, 1)), 0.55) *
      (1 - 0.2 * u) *
      (u < 0.08 ? (u / 0.08) * 0.7 + 0.3 : 1);
    const hw = 0.5 * W * env;
    return [u * L, 0, 0.04 * u - hw + 2 * hw * v];
  });
}
const FW = wingGeo(1.65, 0.5),
  HWg = wingGeo(1.25, 0.36);
export interface WingSet {
  fp: THREE.Group;
  hp: THREE.Group;
  fm: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  hm: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  gp: number | null;
  a: number;
}
export const wingSets: WingSet[] = [];
const GHOSTS = [-0.85, -0.35, 0.2, 0.7];
sides.forEach((p) => {
  [null, ...GHOSTS].forEach((gp) => {
    const a = gp === null ? 1 : 0.3;
    const fp = new THREE.Group();
    fp.position.set(0.14, 0.22, 0.86);
    p.add(fp);
    const fm = new THREE.Mesh(
      FW,
      iriMat({
        pat: foreT,
        hue: 0.08,
        light: 0.6,
        rough: 0.12,
        metal: 0.35,
        side: DS,
        transparent: true,
        depthWrite: false,
        alpha: a,
        film: 0.8,
        env: 1.8,
      }),
    );
    fm.renderOrder = 3;
    fp.add(fm);
    const hp = new THREE.Group();
    hp.position.set(0.15, 0.18, 0.68);
    p.add(hp);
    const hm = new THREE.Mesh(
      HWg,
      iriMat({
        pat: hindT,
        hue: 0.1,
        light: 0.6,
        rough: 0.12,
        metal: 0.35,
        side: DS,
        transparent: true,
        depthWrite: false,
        alpha: a,
        film: 0.8,
      }),
    );
    hm.renderOrder = 2;
    hp.add(hm);
    wingSets.push({ fp, hp, fm, hm, gp, a });
  });
  mesh(SPH, M.bright, p, V3(0.16, 0.2, 0.9), V3(0.045, 0.03, 0.07)); // tegula
});

// legs (two-bone IK; feet placed in world space on the rail)
export interface Leg {
  D: LegSpec;
  s: number;
  tro: THREE.Vector3;
  fem: THREE.Group;
  tib: THREE.Group;
  tar: THREE.Group;
  home: THREE.Vector3;
  air: THREE.Vector3;
  toeW: THREE.Vector3;
  lift: THREE.Vector3;
  target: THREE.Vector3;
  step: number;
  group: number;
}
export const legs: Leg[] = [];
export interface LegSpec {
  hip: number[];
  tro: number[];
  a: number;
  b: number;
  tl: number;
  home: number[];
  airT: number[];
  bend: number[];
}
function buildLeg(D: LegSpec, s: number) {
  const hip = V3(s * D.hip[0], D.hip[1], D.hip[2]),
    tro = V3(s * D.tro[0], D.tro[1], D.tro[2]);
  const cg = new THREE.Group();
  body.add(cg);
  orient(cg, hip, tro, UP);
  mesh(
    alongX(hip.distanceTo(tro) + 0.02, (t) => 0.04 * (1 - 0.3 * t) + 0.01, 8, 5),
    M.legD,
    cg,
  );
  const fem = new THREE.Group(),
    tib = new THREE.Group(),
    tar = new THREE.Group();
  body.add(fem, tib, tar);
  mesh(
    alongX(D.a, (t) => 0.028 * Math.sin(Math.PI * (0.08 + 0.86 * t)) ** 0.4 * (1 - 0.2 * t) + 0.008, 10, 8),
    M.legD,
    fem,
  );
  mesh(
    alongX(D.b, (t) => 0.018 * (1 - 0.2 * t) + 0.006, 8, 8),
    M.leg,
    tib,
  );
  instanced(tib, CONE, M.claw, [
    [V3(D.b * 0.97, -0.01, 0.008), V3(1, -0.4, 0.3), 0.06, 0.006],
    [V3(D.b * 0.97, -0.01, -0.008), V3(1, -0.4, -0.3), 0.05, 0.005],
  ]);
  instanced(
    tib,
    HAIR,
    M.seta,
    Array.from({ length: 16 }, () => {
      const x = rnd() * D.b,
        a = rnd() * TAU;
      return [
        V3(x, Math.cos(a) * 0.018, Math.sin(a) * 0.018),
        V3(0.8, Math.cos(a), Math.sin(a)),
        rr(0.015, 0.03),
        0.002,
      ];
    }),
  );
  let x = 0;
  [0.38, 0.18, 0.14, 0.12, 0.18].forEach((f, k) => {
    const L = D.tl * f;
    mesh(
      alongX(L, (u) => 0.012 * (1 - k * 0.07) * (0.8 + 0.2 * u), 6, 3),
      M.leg,
      tar,
      V3(x, 0, 0),
    );
    x += L;
  });
  [-1, 1].forEach((cs) => {
    const c = mesh(
      alongX(0.035, (u) => 0.006 * (1 - u) + 0.0008, 5, 3),
      M.claw,
      tar,
      V3(x, 0, cs * 0.006),
    );
    c.rotation.set(0, cs * 0.4, -1.0);
  });
  const L = {
    D,
    s,
    tro,
    fem,
    tib,
    tar,
    home: V3(s * D.home[0], D.home[1], D.home[2]),
    air: V3(s * D.airT[0], D.airT[1], D.airT[2]),
    toeW: V3(),
    lift: V3(),
    target: V3(),
    step: -1,
    group: 0,
  };
  legs.push(L);
  return L;
}
const LEGDEF = [
  {
    hip: [0.08, -0.16, 1.0],
    tro: [0.13, -0.2, 1.04],
    a: 0.36,
    b: 0.36,
    tl: 0.24,
    home: [0.42, -0.62, 1.5],
    airT: [0.18, -0.5, 1.25],
    bend: [0.5, 1, 0.3],
  },
  {
    hip: [0.12, -0.18, 0.78],
    tro: [0.18, -0.22, 0.76],
    a: 0.4,
    b: 0.4,
    tl: 0.27,
    home: [0.62, -0.62, 0.75],
    airT: [0.24, -0.6, 0.55],
    bend: [0.5, 1, 0],
  },
  {
    hip: [0.12, -0.16, 0.56],
    tro: [0.18, -0.2, 0.5],
    a: 0.46,
    b: 0.52,
    tl: 0.3,
    home: [0.52, -0.62, -0.05],
    airT: [0.2, -0.85, -0.2],
    bend: [0.4, 1, -0.4],
  },
];
LEGDEF.forEach((D, i) =>
  [-1, 1].forEach((s) => {
    const L = buildLeg(D, s);
    L.group = (i % 2 === 0) === s < 0 ? 0 : 1;
  }),
);
