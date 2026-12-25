/** Loose stones that the downdraught can knock off the summit. They bounce, fall into the clouds, and are replaced. */
import * as THREE from 'three';
import { CLOUD_Y } from '../clouds';
import { dust } from '../particles';
import { cliffRadius, rockMaterial, stoneGeometry, summitHeight } from '../pinnacle';
import { scene } from '../scene';
import { makeRng, TAU, V3 } from '../utils';

const { rnd, rr } = makeRng(3719);
const COUNT = 26;
const GRAVITY = 9.8;

interface Stone {
  size: number;
  home: THREE.Vector3;
  at: THREE.Vector3;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  turn: THREE.Euler;
  /** Resting, tumbling, or fallen out of sight and waiting to come back. */
  state: 'resting' | 'tumbling' | 'gone';
  wait: number;
  /** 0..1 as it reappears. */
  grown: number;
}

const heightOf = (size: number) => size * 0.6;
const stones: Stone[] = Array.from({ length: COUNT }, () => {
  const a = rnd() * TAU;
  const r = rr(1.2, 2.7);
  const size = rr(0.06, 0.16);
  const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
  const home = V3(x, summitHeight(x, z) + heightOf(size), z);
  return { size, home, at: home.clone(), velocity: V3(), spin: V3(), turn: new THREE.Euler(rnd() * TAU, rnd() * TAU, 0), state: 'resting', wait: 0, grown: 1 };
});
const mesh = new THREE.InstancedMesh(stoneGeometry(rnd, 20, 14), rockMaterial(), COUNT);
mesh.castShadow = mesh.receiveShadow = true;
mesh.frustumCulled = false;
scene.add(mesh);

const v = V3();
export function knockStones(centre: THREE.Vector3, strength: number) {
  for (const stone of stones) {
    if (stone.state !== 'resting') continue;
    const [dx, dz] = [stone.at.x - centre.x, stone.at.z - centre.z];
    const d = Math.hypot(dx, dz);
    if (d >= 4.2 || rnd() >= 0.55 * strength) continue;
    stone.state = 'tumbling';
    stone.velocity.set(dx / d, 0, dz / d).multiplyScalar(rr(2.5, 5.5) * strength).setY(rr(1, 3));
    stone.spin.set(rr(-8, 8), rr(-8, 8), rr(-8, 8));
  }
}

function bounce(stone: Stone) {
  const { at, velocity, size } = stone;
  const r = Math.hypot(at.x, at.z);
  const a = Math.atan2(at.z, at.x);
  const edge = cliffRadius(Math.min(0, at.y), a);
  if (r >= edge) return;
  const ground = summitHeight(at.x, at.z) + heightOf(size);
  if (at.y < 0 && at.y < ground - 0.3) {
    // Against the cliff face: pushed clear, still falling.
    const [c, s] = [Math.cos(a), Math.sin(a)];
    at.x = c * (edge + size);
    at.z = s * (edge + size);
    velocity.x = c * (Math.abs(velocity.x) * 0.5 + 0.6);
    velocity.z = s * (Math.abs(velocity.z) * 0.5 + 0.6);
    if (rnd() < 0.2) dust.emit(at, v.set(0, 0.2, 0), 0.3, 1.2, [0.55, 0.43, 0.34]);
  } else if (at.y < ground) {
    at.y = ground;
    velocity.set(velocity.x * 0.75, Math.abs(velocity.y) * 0.35, velocity.z * 0.75);
    if (velocity.lengthSq() < 0.05 && r < edge - 0.3) {
      stone.state = 'resting';
      stone.home.copy(at);
    }
  }
}
function tumble(stone: Stone, dt: number) {
  const { at, velocity, spin, turn } = stone;
  velocity.y -= GRAVITY * dt;
  at.addScaledVector(velocity, dt);
  bounce(stone);
  turn.set(turn.x + spin.x * dt, turn.y + spin.y * dt, turn.z + spin.z * dt);
  if (at.y < CLOUD_Y - 4) Object.assign(stone, { state: 'gone', wait: rr(8, 20), grown: 0 });
}
function comeBack(stone: Stone, dt: number) {
  stone.wait -= dt;
  if (stone.wait > 0) return;
  stone.state = 'resting';
  stone.at.copy(stone.home);
}

const matrix = new THREE.Matrix4();
const turned = new THREE.Quaternion();
export function updateStones(dt: number) {
  stones.forEach((stone, i) => {
    if (stone.state === 'tumbling') tumble(stone, dt);
    else if (stone.state === 'gone') comeBack(stone, dt);
    else stone.grown = Math.min(1, stone.grown + dt * 0.5);
    mesh.setMatrixAt(i, matrix.compose(stone.at, turned.setFromEuler(stone.turn), v.setScalar(Math.max(1e-4, stone.size * stone.grown))));
  });
  mesh.instanceMatrix.needsUpdate = true;
}
