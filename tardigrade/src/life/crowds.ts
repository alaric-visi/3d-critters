/** Small life and grit that lies loose on the leaf, and is nudged aside by passing feet. */
import * as THREE from 'three';
import { ball, merge, pointed, sweep } from '../geometry';
import { PERIOD, heightAt, inView, normalAt, zOf } from '../leaf/shape';
import { onQuality } from '../quality';
import { scene } from '../scene';
import { surface } from '../surface';
import { TAU, UP, V3, makeRng } from '../utils';
import { uWet } from '../world';

const { rnd, rr } = makeRng(8803);

interface Drifter {
  x: number;
  s: number;
  vx: number;
  vs: number;
  turn: number;
  size: THREE.Vector3;
  /** Rough radius, for being pushed. */
  radius: number;
  /** Diatoms creep about by themselves. */
  glide: number;
}
interface Crowd {
  mesh: THREE.InstancedMesh;
  drifters: Drifter[];
}

/** The strip where the animal walks is kept clear of anything big. */
const LANE = 1.25;
const somewhere = (clearance: number) => {
  const x = rr(clearance, 4.3) * (rnd() < 0.5 ? -1 : 1);
  return { x, s: rnd() * PERIOD };
};

interface Kind {
  count: number;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  radius: number;
  size: () => THREE.Vector3;
  glide?: () => number;
  clearance?: number;
}
function gather({ count, geometry, material, radius, size, glide = () => 0, clearance = LANE }: Kind): Crowd {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  onQuality(({ life }) => (mesh.count = Math.ceil(count * life)));
  const drifters = Array.from({ length: count }, () => {
    const s = size();
    return { ...somewhere(clearance), vx: 0, vs: 0, turn: rnd() * TAU, size: s, radius: radius * Math.max(s.x, s.z), glide: glide() };
  });
  return { mesh, drifters };
}

const evenly = (a: number, b: number) => () => V3(1, 1, 1).multiplyScalar(rr(a, b));
const living = (paint: string) =>
  surface({
    varyings: 'varying vec3 vRest;',
    vertex: 'vRest = position;',
    head: 'uniform float uWet;',
    paint: `film = mix(0.4, 1.2, uWet); through = 0.5; ${paint}`,
    uniforms: { uWet },
  });

/** Boat-shaped glass box: ribs either side of a slit, golden plates inside. */
const diatom: Kind = {
  count: 26,
  geometry: ball(V3(0.075, 0.052, 0.21), 30, 20, (n) => 0.86 + 0.14 * Math.abs(n.y)).translate(0, 0.045, 0),
  radius: 0.14,
  size: evenly(0.75, 1.25),
  glide: () => rr(-0.05, 0.05),
  material: living(
    `
    float blur = fwidth(vRest.z) * 190.0;
    float ribs = 0.5 + 0.5 * sin(vRest.z * 190.0) * smoothstep(3.0, 0.8, blur);
    float across = abs(vRest.x) / 0.075;
    float slit = smoothstep(0.1, 0.05, across) * smoothstep(0.012, 0.024, abs(vRest.z)) * step(0.045, vRest.y);
    float side = smoothstep(0.14, 0.26, across);
    float plate = smoothstep(0.2, 0.34, across) * smoothstep(0.17, 0.13, abs(vRest.z));
    own = mix(vec3(0.42, 0.36, 0.24), vec3(0.5, 0.24, 0.035), plate) * (0.6 + 0.55 * mix(1.0, ribs, side));
    own = mix(own, vec3(0.1, 0.05, 0.015), slit);
    open = 0.65 + 0.35 * mix(1.0, ribs, side);
    glow = own * 0.2 + hueColour(0.55 + 0.5 * facing + uTime * 0.02, 0.8, 0.55) * 0.3 * pow(1.0 - facing, 2.5);
    rough = 0.16;`,
  ),
};

/** Crescent of clear wall round a ridged green core. */
const desmid: Kind = {
  count: 9,
  geometry: sweep([V3(-0.34, 0.06, 0.15), V3(-0.17, 0.065, 0.03), V3(0, 0.07, -0.01), V3(0.17, 0.065, 0.03), V3(0.34, 0.06, 0.15)], pointed(0.066, 0.42), 40, 20),
  radius: 0.25,
  size: evenly(0.75, 1.3),
  material: living(
    `
    float along = abs(vRest.x) / 0.34;
    float core = smoothstep(0.9, 0.8, along) * smoothstep(0.02, 0.06, along);
    float ridge = 0.5 + 0.5 * sin((vRest.y - 0.06 + 0.7 * (vRest.z - 0.01 - 1.2 * vRest.x * vRest.x)) * 210.0);
    own = mix(vec3(0.24, 0.34, 0.2), mix(vec3(0.02, 0.17, 0.02), vec3(0.12, 0.45, 0.05), ridge), core);
    float dots = smoothstep(0.03, 0.015, abs(fract(along * 6.0) - 0.5) * 0.17 + abs(vRest.y - 0.09));
    own = mix(own, vec3(0.45, 0.62, 0.2), 0.6 * dots * core);
    glow = own * (0.25 + 0.35 * pow(1.0 - facing, 2.0));
    rough = 0.15;`,
  ),
};

const colonyOf = (cells: number) =>
  merge(
    Array.from({ length: cells }, (_, i) => {
      const a = i * 2.4;
      const r = 0.052 * Math.sqrt(i);
      const size = rr(0.044, 0.062);
      return ball(V3(size, size * 0.92, size), 10, 14).translate(Math.cos(a) * r, size * 0.85 + (i % 3 === 1 ? 0.03 : 0), Math.sin(a) * r);
    }),
  );
const alga = living(
  `
  vec4 grain = texture2D(uRelief, vRest.xz * 3.1 + vRest.y * 2.0);
  own = mix(vec3(0.035, 0.2, 0.03), vec3(0.2, 0.5, 0.07), smoothstep(0.3, 0.75, grain.a));
  open = 0.55 + 0.45 * smoothstep(0.0, 0.05, vRest.y);
  glow = own * (0.22 + 0.5 * pow(1.0 - facing, 2.0));
  rough = 0.2;`,
);
const colonies: Kind[] = [4, 7, 13].map((cells) => ({ count: 13, geometry: colonyOf(cells), material: alga, radius: 0.06 + 0.03 * Math.sqrt(cells), size: evenly(0.7, 1.2), clearance: 0.9 }));

/** Quartz: a ball cut by flat faces, a little worn. */
function crystal() {
  const faces = Array.from({ length: 15 }, () => ({ way: V3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize(), at: rr(0.62, 0.85) }));
  return ball(V3(1, 1, 1), 26, 36, (n) => Math.pow(faces.reduce((sum, { way, at }) => sum + Math.pow(Math.max(0, n.dot(way)) / at, 26), 0.02), -1 / 26));
}
const quartz = living(
  `
  vec4 grain = texture2D(uRelief, vRest.xy * 0.6 + vRest.z * 0.4);
  own = mix(vec3(0.34, 0.36, 0.34), vec3(0.55, 0.42, 0.26), smoothstep(0.45, 0.75, grain.a));
  // Cracks and bubbles inside, seen through the surface.
  float flaw = smoothstep(0.62, 0.8, texture2D(uRelief, vRest.yz * 0.8 + 0.25 * normal.xy).b);
  own *= 0.55 + 0.5 * flaw;
  glow = own * 0.12 + vec3(0.05, 0.09, 0.09) * pow(1.0 - facing, 2.0);
  through = 0.8; film = 1.5; rough = 0.14;`,
);
const grains: Kind[] = [0, 1].map(() => ({
  count: 9,
  geometry: crystal(),
  material: quartz,
  radius: 0.8,
  size: () => V3(1, rr(0.6, 0.85), rr(0.8, 1.2)).multiplyScalar(rr(0.12, 0.27)),
  clearance: 1.6,
}));

const crowds = [diatom, desmid, ...colonies, ...grains].map(gather);

const [at, up, size] = [V3(), V3(), V3()];
const [lay, spin] = [new THREE.Quaternion(), new THREE.Quaternion()];
const matrix = new THREE.Matrix4();

export function moveCrowds(dt: number, t: number) {
  const drag = Math.exp(-4 * dt);
  for (const { mesh, drifters } of crowds) {
    drifters.slice(0, mesh.count).forEach((d, i) => {
      d.vx *= drag;
      d.vs *= drag;
      const glide = uWet.value > 0.5 ? d.glide * Math.sin(t * 0.2 + d.turn) : 0;
      d.x += (d.vx + glide * Math.sin(d.turn)) * dt;
      d.s += (d.vs + glide * Math.cos(d.turn)) * dt;
      at.set(d.x, heightAt(d.x, d.s), zOf(d.s));
      lay.setFromUnitVectors(UP, normalAt(d.x, d.s, up)).multiply(spin.setFromAxisAngle(UP, d.turn));
      mesh.setMatrixAt(i, matrix.compose(at, lay, size.copy(d.size).multiplyScalar(Math.max(1e-4, inView(at.z)))));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Pushes things away from a foot that has just come down. */
export function nudge(x: number, s: number, reach: number, force: number) {
  for (const { drifters } of crowds)
    for (const d of drifters) {
      const dx = d.x - x;
      const dz = zOf(d.s) - zOf(s);
      const apart = Math.hypot(dx, dz);
      const limit = reach + d.radius;
      if (apart >= limit || apart < 1e-4) continue;
      const push = (force * (1 - apart / limit)) / apart;
      d.vx += dx * push;
      d.vs += dz * push;
    }
}
