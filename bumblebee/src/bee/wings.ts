/** Wings: two pairs hooked together, with soft copies spread through the stroke to blur a 200 Hz beat. */
import * as THREE from 'three';
import { grid, group } from '../geometry';
import { membrane, wingBlur } from '../iridescence';
import { wingTextures, type Vein } from '../textures';
import { V3, smooth } from '../utils';
import { sides } from './rig';

type Point = [along: number, across: number];
const thick = (...path: Point[]): Vein => ({ path, width: [9, 5] });
const thin = (...path: Point[]): Vein => ({ path, width: [4.5, 4] });

const fore = wingTextures([
  { path: [[0, 0.93], [0.25, 0.975], [0.6, 0.98], [0.86, 0.93], [1, 0.62]], width: [15, 4] }, // costa
  { path: [[0, 0.8], [0.28, 0.9], [0.52, 0.93]], width: [11, 8] }, // radius
  { path: [[0.5, 0.93], [0.56, 0.945], [0.61, 0.94]], width: [22, 14] }, // pterostigma
  thin([0.56, 0.92], [0.7, 0.76], [0.84, 0.8], [0.88, 0.9]), // marginal cell
  thick([0, 0.7], [0.2, 0.7], [0.42, 0.66]),
  thin([0.42, 0.88], [0.4, 0.78], [0.42, 0.66]),
  thin([0.42, 0.66], [0.55, 0.63], [0.7, 0.62], [0.78, 0.68]),
  thin([0.42, 0.78], [0.54, 0.8], [0.6, 0.86]),
  thin([0.52, 0.79], [0.53, 0.7], [0.51, 0.64]),
  thin([0.62, 0.84], [0.655, 0.74], [0.64, 0.625]),
  thin([0.76, 0.77], [0.775, 0.72], [0.76, 0.66]), // submarginal cells
  thick([0, 0.6], [0.25, 0.46], [0.36, 0.42], [0.52, 0.4], [0.66, 0.38]),
  thin([0.42, 0.66], [0.38, 0.54], [0.36, 0.42]),
  thin([0.55, 0.63], [0.57, 0.52], [0.54, 0.4]),
  thin([0.72, 0.62], [0.72, 0.5], [0.66, 0.38]), // medial cells
  thin([0.36, 0.42], [0.42, 0.32], [0.5, 0.24], [0.54, 0.4]),
  thick([0, 0.45], [0.2, 0.24], [0.42, 0.14]),
  thin([0.23, 0.47], [0.24, 0.34], [0.22, 0.225]),
  { path: [[0, 0.08], [0.4, 0.02], [0.75, 0.03], [0.95, 0.25], [1, 0.5]], width: [5, 3] },
]);
const hind = wingTextures([
  { path: [[0, 0.8], [0.3, 0.94], [0.65, 0.97], [1, 0.6]], width: [14, 4] },
  thick([0, 0.7], [0.3, 0.72], [0.48, 0.66], [0.72, 0.66]),
  thin([0.3, 0.72], [0.4, 0.84], [0.5, 0.94]),
  thick([0, 0.5], [0.3, 0.4], [0.5, 0.34]),
  thin([0.4, 0.69], [0.42, 0.54], [0.4, 0.37]),
  thin([0, 0.3], [0.25, 0.14], [0.4, 0.08]),
  // Hooks that hold the two wings together
  ...Array.from({ length: 9 }, (_, k): Vein => ({ path: [[0.45 + k * 0.014, 0.95], [0.453 + k * 0.014, 0.99]], width: [3, 3] })),
  { path: [[0, 0.1], [0.5, 0.015], [0.9, 0.2], [1, 0.5]], width: [5, 3] },
]);

interface Outline {
  length: number;
  width: number;
  /** Height of the arch that carries the resting wing over the abdomen. */
  arch: number;
  rows: number;
  columns: number;
}
/** Straight along the front, full behind, rounded at the tip, with a fine pleat along the veins. */
function wingShape({ length, width, arch, rows, columns }: Outline) {
  /** Crowds rows towards the tip, where the outline curves fastest. */
  const tipward = (step: number) => 1 - (1 - step) ** 1.6;
  const g = grid(rows, columns, (step, v) => {
    const u = tipward(step);
    const root = 0.2 + 0.8 * smooth(u / 0.55);
    const tip = u > 0.72 ? Math.sqrt(Math.max(0, 1 - ((u - 0.72) / 0.28) ** 2)) : 1;
    const half = 0.5 * width * root * tip;
    const front = width * (0.2 + 0.22 * smooth(u / 0.3) - 0.2 * (1 - tip));
    const pleat = 0.006 * Math.sin(v * 30) * Math.sin(Math.PI * Math.min(1, u * 1.2));
    return V3(u * length, arch * Math.sin(Math.PI * u ** 0.8) + 0.03 * Math.sin(Math.PI * v) + pleat, front - 2 * half * (1 - v));
  });
  const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setX(i, tipward(uv.getX(i)));
  return g;
}
const foreShape = wingShape({ length: 1.6, width: 0.56, arch: 0.13, rows: 60, columns: 24 });
const hindShape = wingShape({ length: 1.12, width: 0.4, arch: 0.1, rows: 40, columns: 18 });

/** Fades the blur in and out with flight. */
export const blurAlpha = { value: 0 };
const clear = { fore: membrane(fore), hind: membrane(hind) };
const blur = wingBlur(blurAlpha);

interface WingSet {
  fp: THREE.Group;
  hp: THREE.Group;
  /** Fixed place in the stroke for a blur copy; the real wing beats instead. */
  ghostPhase: number | null;
}
const GHOSTS = [-0.92, -0.62, -0.31, 0, 0.31, 0.62, 0.92];

function addBlade(parent: THREE.Object3D, at: THREE.Vector3, shape: THREE.BufferGeometry, material: THREE.Material, order: number) {
  const hinge = group(parent, at);
  const blade = new THREE.Mesh(shape, material);
  blade.renderOrder = order;
  hinge.add(blade);
  return hinge;
}
export const wingSets: WingSet[] = sides.flatMap((side) =>
  [null, ...GHOSTS].map((ghostPhase) => {
    const material = ghostPhase === null ? clear : { fore: blur, hind: blur };
    return {
      ghostPhase,
      fp: addBlade(side, V3(0.2, 0.36, 0.82), foreShape, material.fore, 3),
      hp: addBlade(side, V3(0.22, 0.32, 0.6), hindShape, material.hind, 2),
    };
  }),
);
