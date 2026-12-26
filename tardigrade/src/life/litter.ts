/** Things too small to be moved: bacteria and fungal threads, drawn as one mesh that the graphics chip lays on the leaf. */
import * as THREE from 'three';
import { ball, merge, paint, sweep } from '../geometry';
import { PERIOD, SHAPE_GLSL } from '../leaf/shape';
import { onQuality } from '../quality';
import { scene } from '../scene';
import { surface } from '../surface';
import { TAU, V3, clamp, makeRng, type Rgb } from '../utils';
import { uScroll } from '../world';

const { rnd, rr, pick } = makeRng(6067);

/** Shapes are given as x, height above the leaf, and distance from the anchor, which is a place along the leaf. */
const placed = (g: THREE.BufferGeometry, anchor: number, tone: Rgb) => {
  paint(g, 'aAnchor', 1, () => [anchor]);
  return paint(g, 'aTone', 3, () => tone);
};

const BACTERIA: Rgb[] = [
  [0.2, 0.26, 0.22],
  [0.3, 0.2, 0.11],
  [0.14, 0.23, 0.28],
];
function patch() {
  const [x, s, tone] = [rr(-4.4, 4.4), rnd() * PERIOD, pick(BACTERIA)];
  return Array.from({ length: 11 }, () => {
    const long = rr(0.02, 0.042);
    const rod = ball(V3(0.0095, 0.0095, long), 6, 7, (n) => 1 + 0.25 * (1 - n.z * n.z)).rotateY(rnd() * Math.PI);
    return placed(rod.translate(x + rr(-0.25, 0.25), 0.032, rr(-0.25, 0.25)), s, tone);
  });
}

const THREAD: Rgb = [0.24, 0.21, 0.16];
function thread() {
  const s = rnd() * PERIOD;
  let heading = rr(0, TAU);
  let at = V3(rr(1.3, 4.2) * (rnd() < 0.5 ? -1 : 1), 0.04, 0);
  const points = [at];
  for (let i = 0; i < 9; i++) {
    heading += rr(-0.55, 0.55);
    at = V3(clamp(at.x + Math.sin(heading) * 0.3, -4.8, 4.8), rr(0.035, 0.12), at.z + Math.cos(heading) * 0.3);
    points.push(at);
  }
  const branch = [points[4], points[4].clone().add(V3(rr(-0.3, 0.3), 0.06, 0.2)), points[4].clone().add(V3(rr(-0.6, 0.6), 0.1, 0.55))];
  return [placed(sweep(points, () => 0.011, 70, 6), s, THREAD), placed(sweep(branch, () => 0.008, 20, 5), s, THREAD)];
}

// Shuffled together, so that drawing fewer thins everything evenly.
const pieces = Array.from({ length: 46 }, (_, i) => (i % 3 === 0 ? [...patch(), ...thread()] : patch())).flat();
const geometry = merge(pieces);
const mesh = new THREE.Mesh(
  geometry,
  surface({
    varyings: 'varying vec3 vTone;',
    vertexHead: `${SHAPE_GLSL} attribute float aAnchor; attribute vec3 aTone;`,
    shape: `
      float s = aAnchor + position.z, z = leafZ(aAnchor) + position.z;
      transformed = vec3(position.x, leafHeight(vec2(position.x, s)) + position.y * inView(z), z);`,
    vertex: 'vTone = aTone;',
    paint: `
      own = vTone;
      glow = own * (0.1 + 0.35 * pow(1.0 - facing, 2.0));
      through = 0.6; film = 0.5; dazzle = 0.4; rough = 0.35;`,
    uniforms: { uScroll },
  }),
);
mesh.frustumCulled = false;
mesh.receiveShadow = true;
scene.add(mesh);
onQuality(({ life }) => geometry.setDrawRange(0, Math.floor((geometry.index!.count * life) / 3) * 3));
