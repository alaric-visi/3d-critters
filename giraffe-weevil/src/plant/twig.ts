/** The twig the leaves hang from: bark, lichen, moss and leaf stalks. */
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ball, grid, mesh, sweep } from '../geometry';
import { addHair, type Hair } from '../hair';
import { cells, fbm } from '../noise';
import { scene } from '../scene';
import { heightField, paintTexture, reliefTexture } from '../textures';
import { TAU, V3, bell, clamp, lerp, makeRng, mix, ramp, smooth, type Rgb } from '../utils';
import { neighbours } from './leaves';

const rng = makeRng(1618);
const { rnd, rr } = rng;

/** Texture runs along the twig in u and around it in v. */
function barkTextures() {
  const w = 1024;
  const h = 512;
  const fibre = fbm(4, 26, 4, 1);
  const streak = fbm(10, 90, 2, 71);
  const warp = fbm(7, 5, 3, 3);
  const region = fbm(6, 4, 4, 14);
  const pore = cells(14, 16, 6);
  const lobes = cells(46, 24, 19);
  const crumbs = fbm(160, 80, 2, 64);
  const fibres = heightField(w, h, (u, v) => 0.7 * fibre(u, v) + 0.3 * streak(u, v));
  const patch = heightField(w, h, (u, v) => {
    const bend = warp(u, v) * 0.16;
    return region(u + bend, v + bend);
  });
  const pores = heightField(w, h, (u, v) => ramp(0.16, 0.07, pore.near(u, v)));
  /** Lichen: rounded lobes that break up towards the edge of each patch. Most bark is out of its reach. */
  const lobe = heightField(w, h, (u, v, i) => (patch[i] > 0.51 ? lobes.near(u, v) : 1));
  const lichen = lobe.map((d, i) => ramp(0.575, 0.65, patch[i] + 0.09 * (0.4 - d)));
  const crumb = heightField(w, h, (u, v, i) => lichen[i] && crumbs(u, v));
  const height = heightField(w, h, (_u, _v, i) =>
    lerp(1.1 * fibres[i] + 0.35 * pores[i] - 0.25 * bell(pores[i] - 0.95, 0.12), 0.75 + 0.35 * crumb[i] - 0.25 * lobe[i], lichen[i]),
  );
  const colour = paintTexture(w, h, (_u, _v, i) => {
    let c = mix([0.1, 0.06, 0.035], [0.42, 0.29, 0.18], clamp((fibres[i] - 0.28) * 2.3, 0, 1));
    c = mix(c, [0.22, 0.27, 0.1], ramp(0.5, 0.34, patch[i]) * 0.7);
    c = mix(c, [0.6, 0.5, 0.36], pores[i] * 0.7);
    c = mix(c, mix([0.2, 0.3, 0.22], [0.5, 0.58, 0.42], crumb[i]), lichen[i] * 0.85);
    return [...c, 1];
  });
  colour.encoding = THREE.sRGBEncoding;
  return { colour, relief: reliefTexture(height, w, h, 3, (i) => clamp(0.3 + height[i], 0, 1), () => 1) };
}

/** Standard lighting with relief whose blue channel says how open each point is. */
function barkMaterial() {
  const { colour, relief } = barkTextures();
  const m = new THREE.MeshStandardMaterial({ map: colour, normalMap: relief, roughness: 0.85, envMapIntensity: 0.5 });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_maps>',
        `vec4 bumps = texture2D(normalMap, vUv);
        normal = perturbNormal2Arb(-vViewPosition, normal, vec3((bumps.xy * 2.0 - 1.0) * normalScale, 1.0), faceDirection);`,
      )
      .replace(
        '#include <aomap_fragment>',
        `reflectedLight.indirectDiffuse *= bumps.b;
        reflectedLight.indirectSpecular *= bumps.b;`,
      );
  };
  return m;
}

const RADIUS = 0.12;
const LENGTH = 18.4;
/** Where the working leaf's stalk leaves the twig. */
const WORK_JOINT = V3(0, -0.3, -0.35);
const path = new THREE.CatmullRomCurve3([V3(-9, -0.9, -0.6), V3(-3, -0.45, -0.4), WORK_JOINT, V3(3, -0.4, -0.3), V3(9, -1.1, -0.5)]);
/** Fractions along the twig where a leaf joins; the wood swells there. */
const joints = [WORK_JOINT, ...neighbours.map(({ frame }) => frame.position)].map(({ x }) => (x + 9) / 18);
const lumps = fbm(40, 4, 3, 40);
const radiusAt = (t: number, angle: number) =>
  RADIUS * (0.9 + 0.28 * (lumps(t, angle / TAU) - 0.5) + 0.32 * Math.max(...joints.map((at) => bell(t - at, 0.007))) + 0.12 * bell(((t * 23) % 1) - 0.5, 0.05));

const frames = path.computeFrenetFrames(1, false);
/** A point on the bark; the twig is nearly straight, so one frame serves it all. */
const onBark = (t: number, angle: number, lift = 0) => {
  const out = V3().addScaledVector(frames.normals[0], Math.cos(angle)).addScaledVector(frames.binormals[0], -Math.sin(angle));
  return { out, point: path.getPointAt(clamp(t, 0, 1)).addScaledVector(out, radiusAt(t, angle) + lift) };
};

const bark = grid(420, 26, (t, v) => onBark(t, v * TAU).point);
const { uv } = bark.attributes;
const REPEATS = Math.round(LENGTH / (2 * TAU * RADIUS));
for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * REPEATS);
mesh(bark, barkMaterial(), scene);

/* ---------- stalks ---------- */

const GREEN: Rgb = [0.2, 0.3, 0.09];
const RED: Rgb = [0.34, 0.1, 0.06];
/** Shades a stalk from ruddy where it joins the twig to green under the blade. */
function tinted(g: THREE.BufferGeometry, from: number, to: number) {
  const { position } = g.attributes;
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const c = mix(RED, GREEN, smooth((position.getZ(i) - from) / (to - from)));
    colours.set(c.map((x) => x ** 2.2), i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return g;
}
/** A stalk that carries on beneath the blade as its midrib. */
const stalk = (points: THREE.Vector3[]) =>
  tinted(sweep(new THREE.CatmullRomCurve3(points), (t) => 0.044 * (1 - 0.88 * smooth(t * 1.05)) + 0.02 * bell(t, 0.06), { rings: 48, sides: 14 }), -0.2, 0.8);
const underBlade = [V3(0, -0.036, 0.12), V3(0, -0.024, 0.6), V3(0, -0.006, 1.5)];
const stalks = [
  stalk([WORK_JOINT, V3(0, -0.13, -0.2), V3(0, -0.045, 0), ...underBlade]),
  ...neighbours.map(({ frame }) => {
    frame.updateMatrixWorld();
    return stalk([V3(0, -0.05, -0.12), V3(0, -0.04, 0), ...underBlade]).applyMatrix4(frame.matrixWorld);
  }),
];
/** Folded buds beside each joint. */
const buds = joints.flatMap((t) =>
  [0.9, 2.4].map((angle) => {
    const { point, out } = onBark(t + rr(-0.004, 0.004), angle * rr(0.8, 1.2));
    const turn = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), out.add(V3(rr(-0.6, 0.6), 0.5, 0)).normalize());
    const bud = tinted(ball(0.026, 0.026, 0.07, 14, 14), 0.1, -0.05);
    return bud.applyMatrix4(new THREE.Matrix4().compose(point, turn, V3(1, 1, 1)));
  }),
);
mesh(
  BufferGeometryUtils.mergeBufferGeometries([...stalks, ...buds]),
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, envMapIntensity: 0.7 }),
  scene,
);

/* ---------- moss ---------- */

const cushions = Array.from({ length: 26 }, () => ({ t: rr(0.2, 0.8), angle: rnd() * TAU, size: rr(0.05, 0.15) }));
const moss: Hair[] = cushions.flatMap(({ t, angle, size }) =>
  Array.from({ length: 150 }, () => {
    const r = Math.sqrt(rnd()) * size;
    const a = rnd() * TAU;
    const { point, out } = onBark(t + (Math.sin(a) * r * 1.6) / LENGTH, angle + (Math.cos(a) * r) / RADIUS, -0.004);
    return { root: point, dir: out.add(rng.dir().multiplyScalar(0.55)), length: 0.055 * (1 - 0.6 * (r / size) ** 2) * rr(0.7, 1.2), radius: 0.0036 };
  }),
);
addHair(scene, moss, { hue: 0.24, sat: 0.6, light: 0.36, iri: 0, drift: false, sway: 0.05, curl: 0.3 });

/** Wisps of lichen that hang from the underside. */
const beards: Hair[] = Array.from({ length: 34 }, () => rr(0.15, 0.85)).flatMap((t) =>
  Array.from({ length: 14 }, () => {
    const { point } = onBark(t + rr(-0.003, 0.003), 0);
    point.y = path.getPointAt(clamp(t, 0, 1)).y - RADIUS * 0.8;
    return { root: point, dir: V3(rr(-0.35, 0.35), -1, rr(-0.35, 0.35)), length: rr(0.08, 0.3), radius: 0.003 };
  }),
);
addHair(scene, beards, { hue: 0.25, sat: 0.18, light: 0.55, iri: 0, drift: false, sway: 0.25, curl: 0.4 });
