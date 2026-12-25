/** The sandstone slab the scorpion shelters under, stones, and gravel that has gathered in the cracks. */
import * as THREE from 'three';
import { mold, paint, repeat, reshape } from '../geometry';
import { fbm } from '../noise';
import { scene } from '../scene';
import { surface } from '../surface';
import { grainRelief } from '../textures';
import { TAU, V3, bell, lerp, makeRng, ramp } from '../utils';
import { heightAt } from './clay';

const { rnd, rr, pick } = makeRng(9753);
/** Three.js drops instance colours when a material is shared with uncoloured things, so each use has its own. */
const stoneMaterial = (scale: number) => surface({ relief: { ...grainRelief, scale } });

const lumps = fbm(5, 5, 4, 81);
/** A worn stone: a few flat faces, softened. */
function stone(seed: number, rings: number, sides: number) {
  const { dir, rr: between } = makeRng(seed);
  const faces = Array.from({ length: 9 }, () => ({ n: dir(), d: between(0.62, 0.95) }));
  const g = mold(
    (p) => {
      const cut = Math.log(faces.reduce((sum, { n, d }) => sum + Math.exp(9 * (n.dot(p) - d)), Math.exp(9 * (p.length() - 1)))) / 9;
      return cut * 0.8;
    },
    { centre: V3(), reach: 1.2, rings, sides },
  );
  reshape(g, (p) => p.multiplyScalar(0.94 + 0.16 * lumps(p.x * 0.4 + 0.5, p.y * 0.3 + p.z * 0.4 + 0.5)));
  return paint(g, ({ x, y, z }) => ({
    light: lerp(0.6, 1, lumps(x * 0.7 + 0.2, z * 0.7 + y * 0.5)),
    rough: 0.85,
    // Dust is banked round the foot.
    open: ramp(-0.6, 0.35, y),
  }));
}

/* ---------- the slab ---------- */

const SLAB = { x: -3.6, z: -2.6, turn: 0.5, long: 1.9, tall: 0.3, wide: 1.35 };
/** Layers of sandstone, each worn back by a different amount, with a broken outline. */
function slab() {
  const g = mold(({ x, y, z }) => (Math.hypot(Math.max(0, Math.abs(y) - 0.62), Math.max(0, (Math.abs(x) ** 3 + Math.abs(z) ** 3) ** (1 / 3) - 0.62)) - 0.3) * 0.8, { centre: V3(), reach: 1.8, rings: 110, sides: 150 });
  const layer = (y: number) => lumps(0.5, y * 1.35 + 0.31);
  reshape(g, (p) => {
    const turn = Math.atan2(p.z, p.x) / TAU + 0.5;
    const side = ramp(0.55, 0.85, Math.hypot(p.x, p.z));
    const worn = 0.42 * (lumps(turn * 2, 0.3) - 0.5) + 0.26 * (layer(p.y) - 0.5) + 0.2 * (lumps(turn * 5, p.y * 0.25) - 0.5);
    p.x *= 1 + worn * side;
    p.z *= 1 + worn * side;
    p.y += 0.14 * (lumps(p.x * 0.5 + 0.5, p.z * 0.5 + 0.5) - 0.5) * (1 - 0.4 * side);
    p.set(p.x * SLAB.long, p.y * SLAB.tall, p.z * SLAB.wide);
  });
  paint(g, ({ x, y, z }, n) => {
    const flat = ramp(0.5, 0.9, n.y);
    const band = bell((layer(y / SLAB.tall) * 5) % 1 - 0.5, 0.25);
    const lichen = flat * ramp(0.56, 0.68, lumps(x * 0.45 + 0.1, z * 0.45 + 0.6));
    return {
      hue: lerp(lerp(0.07, 0.045, band), 0.13, lichen),
      sat: lerp(lerp(0.24, 0.32, band), 0.14, lichen),
      light: lerp(0.35 - 0.1 * band * (1 - flat), 0.47, 0.7 * lichen) * lerp(0.8, 1.15, lumps(x * 0.9, z * 0.9)),
      rough: 0.88,
      open: ramp(-SLAB.tall, 0.1, y) * (0.8 + 0.2 * n.y),
    };
  });
  g.deleteAttribute('uv');
  const m = new THREE.Mesh(g, stoneMaterial(0.8));
  m.castShadow = m.receiveShadow = true;
  m.position.set(SLAB.x, heightAt(SLAB.x, SLAB.z) + SLAB.tall * 0.62, SLAB.z);
  m.rotation.set(0.05, SLAB.turn, -0.06);
  scene.add(m);
}
slab();

/* ---------- loose stones ---------- */

const TONES = [0x8d7666, 0x6d5f5a, 0xa58d78, 0x7c6052, 0x5c5558, 0xb5a18d];
/** Further out than this there are stones too big to step over. */
const CLEAR = 5.6;

interface Rock {
  x: number;
  z: number;
  size: number;
}
/** Things to walk round. */
export const OBSTACLES: readonly (Omit<Rock, 'size'> & { r: number })[] = [{ x: SLAB.x, z: SLAB.z, r: 2 }];

function strew(rocks: Rock[], shape: THREE.BufferGeometry) {
  shape.deleteAttribute('uv');
  const tones: THREE.Color[] = [];
  const places = rocks.map(({ x, z, size }) => {
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-0.3, 0.3), rnd() * TAU, rr(-0.3, 0.3)));
    const scale = V3(size * rr(0.95, 1.4), size * rr(0.55, 0.85), size);
    tones.push(new THREE.Color(pick(TONES)).convertSRGBToLinear().multiplyScalar(rr(0.75, 1.1)));
    return new THREE.Matrix4().compose(V3(x, heightAt(x, z) + scale.y * 0.3, z), turn, scale);
  });
  return repeat(shape, stoneMaterial(0.5), places, scene, tones);
}
const around = (least: number, most: number) => {
  const [angle, r] = [rnd() * TAU, lerp(least, most, Math.sqrt(rnd()))];
  return { x: Math.cos(angle) * r, z: Math.sin(angle) * r };
};
const offSlab = ({ x, z }: { x: number; z: number }) => Math.hypot(x - SLAB.x, z - SLAB.z) > 1.7;
/** Of a few places, the lowest: small things roll into the cracks. */
const hollow = () => Array.from({ length: 4 }, () => around(0, 13)).reduce((a, b) => (heightAt(a.x, a.z) < heightAt(b.x, b.z) ? a : b));

[5, 8, 13].forEach((seed) => {
  const pebbles = Array.from({ length: 40 }, () => ({ ...around(1, 14), size: lerp(0.03, 0.085, rnd() ** 2) }));
  const boulders = Array.from({ length: 14 }, () => ({ ...around(CLEAR, 17), size: lerp(0.12, 0.55, rnd() ** 2.4) }));
  strew(boulders.filter(offSlab), stone(seed, 24, 34));
  strew(pebbles.filter(offSlab), stone(seed + 1, 9, 13));
});
const gravel = Array.from({ length: 1300 }, () => ({ ...hollow(), size: lerp(0.007, 0.03, rnd() ** 2) }));
strew(gravel.filter(offSlab), stone(12, 5, 7)).castShadow = false;

