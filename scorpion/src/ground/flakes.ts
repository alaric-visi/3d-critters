/** Loose curls of dried mud that skitter away from feet. */
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grid, paint, repeat } from '../geometry';
import { scene } from '../scene';
import { surface } from '../surface';
import { grainRelief } from '../textures';
import { TAU, V3, bell, lerp, makeRng, tint } from '../utils';
import { groundNormal, heightAt } from './clay';
import { OBSTACLES } from './stones';

const { rnd, rr } = makeRng(6420);

const CLAY = tint(0x93806f);
/** A thin five-sided chip about one unit across, curling up at its edges. */
function chip(curl: number) {
  const outline = (a: number) => 0.8 + 0.1 * Math.cos(5 * a + 0.5) + 0.09 * Math.cos(2 * a + 1) + 0.05 * Math.cos(9 * a);
  const face = (up: 1 | -1) =>
    grid(
      5,
      16,
      (t, v) => {
        const a = up * v * TAU;
        const r = t * outline(a);
        const [x, z] = [r * Math.sin(a), r * Math.cos(a)];
        return V3(x, curl * (0.4 * x * x + 0.22 * z * z) + up * 0.045 * Math.sqrt(1 - t ** 6), z);
      },
      { closed: true },
    );
  return paint(BufferGeometryUtils.mergeBufferGeometries([face(1), face(-1)]), ({ x, z }) => ({ ...CLAY, light: CLAY.light * (0.85 + 0.3 * bell(Math.hypot(x, z) - 0.85, 0.2)), rough: 0.92, relief: 0.8 }));
}

interface Flake {
  x: number;
  z: number;
  /** Height above the clay. */
  up: number;
  vx: number;
  vz: number;
  vUp: number;
  turn: number;
  spin: number;
  lean: THREE.Quaternion;
  scale: THREE.Vector3;
}
const inTheWay = (x: number, z: number) => OBSTACLES.some((o) => Math.hypot(o.x - x, o.z - z) < o.r);
function makeFlake(): Flake {
  const [angle, r, size] = [rnd() * TAU, lerp(0.8, 8, Math.sqrt(rnd())), rr(0.05, 0.13)];
  const [x, z] = [Math.cos(angle) * r, Math.sin(angle) * r];
  if (inTheWay(x, z)) return makeFlake();
  return { x, z, up: 0, vx: 0, vz: 0, vUp: 0, turn: rnd() * TAU, spin: 0, lean: new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-0.2, 0.2), 0, rr(-0.2, 0.2))), scale: V3(size, size, size * rr(0.6, 1.1)) };
}

const UP = V3(0, 1, 0);
const [at, normal, tip, spun, matrix] = [V3(), V3(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Matrix4()];
function place({ x, z, up, turn, lean, scale }: Flake) {
  tip.setFromUnitVectors(UP, groundNormal(x, z, 0.06, normal));
  spun.setFromAxisAngle(UP, turn);
  return matrix.compose(at.set(x, heightAt(x, z) + 0.05 * scale.x + up, z), tip.multiply(spun).multiply(lean), scale);
}

const piles = [0.7, 1.5].map((curl) => {
  const flakes = Array.from({ length: 65 }, makeFlake);
  const mesh = repeat(chip(curl), surface({ relief: { ...grainRelief, scale: 0.35 } }), flakes.map((f) => place(f).clone()), scene);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return { flakes, mesh };
});

const resting = (f: Flake) => f.up === 0 && f.vUp === 0 && Math.abs(f.vx) + Math.abs(f.vz) + Math.abs(f.spin) < 1e-3;

/** Pushes flakes within `reach` of a point away from it. */
export function nudgeFlakes(x: number, z: number, reach: number, force: number) {
  piles.forEach(({ flakes }) =>
    flakes.forEach((f) => {
      const [dx, dz] = [f.x - x, f.z - z];
      const far = Math.hypot(dx, dz);
      if (far > reach || far < 1e-4) return;
      const k = force * (1 - far / reach);
      f.vx += (dx / far) * k;
      f.vz += (dz / far) * k;
      f.spin += rr(-8, 8) * k;
      f.vUp = Math.max(f.vUp, k * 0.9);
    }),
  );
}

function slide(f: Flake, dt: number) {
  const drag = Math.exp(-dt * (f.up > 0 ? 0.5 : 7));
  f.x += f.vx * dt;
  f.z += f.vz * dt;
  f.turn += f.spin * dt;
  f.vx *= drag;
  f.vz *= drag;
  f.spin *= Math.exp(-dt * 5);
  f.vUp -= dt * 6;
  f.up += f.vUp * dt;
  if (f.up <= 0) f.up = f.vUp = 0;
}

export function moveFlakes(dt: number) {
  piles.forEach(({ flakes, mesh }) =>
    flakes.forEach((f, i) => {
      if (resting(f)) return;
      slide(f, dt);
      mesh.setMatrixAt(i, place(f));
      mesh.instanceMatrix.needsUpdate = true;
    }),
  );
}
