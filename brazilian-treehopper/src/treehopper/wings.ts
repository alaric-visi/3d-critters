/** Wings: leathery forewings over clear hindwings, with trailing copies for blur while buzzing. */
import * as THREE from 'three';
import { grid, group, mesh } from '../geometry';
import { iriMat, type IriMaterial } from '../iridescence';
import { wingTextures, type Vein } from '../textures';
import { SIDES, V3 } from '../utils';
import { body } from './rig';

const main = (...path: [number, number][]): Vein => ({ path, width: [9, 4] });
const cross = (u0: number, v0: number, u1: number, v1: number): Vein => ({ path: [[u0, v0], [(u0 + u1) / 2 + 0.012, (v0 + v1) / 2], [u1, v1]], width: [3.6, 3.6] });

const forePattern = wingTextures({
  clear: 0.27,
  leathery: 0.3,
  veins: [
    { path: [[0, 0.98], [0.3, 0.985], [0.7, 0.97], [1, 0.72]], width: [15, 7] },
    { path: [[0, 0.02], [0.5, 0.015], [0.8, 0.06], [1, 0.28]], width: [11, 6] },
    main([0, 0.5], [0.3, 0.82], [0.7, 0.9], [1, 0.7]),
    main([0, 0.5], [0.35, 0.66], [0.72, 0.68], [0.98, 0.52]),
    main([0, 0.5], [0.4, 0.48], [0.75, 0.44], [0.98, 0.32]),
    main([0, 0.48], [0.35, 0.32], [0.7, 0.24], [0.95, 0.16]),
    main([0, 0.46], [0.3, 0.18], [0.6, 0.1], [0.82, 0.07]),
    { path: [[0.72, 0.68], [0.85, 0.75], [0.97, 0.63]], width: [5, 3] },
    { path: [[0.75, 0.44], [0.86, 0.45], [0.97, 0.42]], width: [5, 3] },
    { path: [[0.7, 0.24], [0.85, 0.28], [0.96, 0.24]], width: [5, 3] },
    cross(0.55, 0.88, 0.55, 0.68),
    cross(0.72, 0.68, 0.72, 0.45),
    cross(0.62, 0.46, 0.62, 0.26),
    cross(0.8, 0.44, 0.8, 0.26),
    cross(0.86, 0.85, 0.86, 0.75),
    cross(0.42, 0.67, 0.42, 0.48),
    cross(0.34, 0.49, 0.34, 0.32),
    cross(0.93, 0.6, 0.93, 0.44),
    cross(0.5, 0.29, 0.5, 0.13),
    cross(0.9, 0.44, 0.9, 0.26),
    cross(0.75, 0.24, 0.75, 0.08),
  ],
});
const hindPattern = wingTextures({
  clear: 0.2,
  leathery: 0.04,
  veins: [
    ...Array.from({ length: 6 }, (_, k): Vein => ({ path: [[0, 0.5], [0.45, 0.28 + k * 0.09], [1, 0.05 + k * 0.18]], width: [8, 3.5] })),
    { path: [[0, 0.5], [0.3, 0.02], [1, 0.01]], width: [9, 5] },
    { path: [[0, 0.5], [0.3, 0.98], [1, 0.99]], width: [9, 5] },
    cross(0.55, 0.28, 0.57, 0.43),
    cross(0.7, 0.5, 0.68, 0.64),
    cross(0.62, 0.68, 0.64, 0.84),
  ],
});

/** A fine pleat along the veins, so light breaks up across the membrane. */
const pleat = (u: number, v: number) => 0.006 * Math.sin(v * 34) * Math.sin(Math.PI * Math.min(1, u * 1.2));

const FORE = { length: 1.55, width: 0.46 };
/** Crowds rows towards the tip, where the outline curves fastest. */
const tipward = (step: number) => 1 - (1 - step) ** 1.6;
const foreShape = grid(90, 36, (step, v) => {
  const u = tipward(step);
  const root = u < 0.1 ? Math.sin(((u / 0.1) * Math.PI) / 2) ** 0.7 : 1;
  const tip = u > 0.8 ? Math.sqrt(Math.max(0, 1 - ((u - 0.8) / 0.2) ** 2)) : 1;
  const half = 0.5 * FORE.width * Math.max(0.05, root * tip * (1 - 0.15 * u));
  return V3(0.5 * FORE.width - half + 2 * half * v + 0.04 * u, 0.035 * Math.sin(Math.PI * v) - 0.03 * u * u + pleat(u, v), -u * FORE.length);
});
{
  const { uv } = foreShape.attributes;
  for (let i = 0; i < uv.count; i++) uv.setX(i, tipward(uv.getX(i)));
}
const hindShape = grid(48, 24, (u, v) => {
  const half = 0.5 * 0.42 * Math.max(0, Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.05))) ** 0.6;
  return V3(0.21 - half + 2 * half * v, pleat(u, v), -u * 1.05);
});

interface Blade {
  hinge: THREE.Group;
  roll: THREE.Group;
  material: IriMaterial;
}
interface Wing {
  side: number;
  /** Beat delay in radians; ghosts trail the real wing. */
  lag: number;
  ghost: boolean;
  fore: Blade;
  hind: Blade;
}

function addBlade(side: number, at: THREE.Vector3, shape: THREE.BufferGeometry, material: IriMaterial, order: number): Blade {
  const hinge = group(body, at);
  const roll = group(hinge);
  const blade = mesh(shape, material, roll);
  blade.scale.x = side;
  blade.renderOrder = order;
  blade.castShadow = blade.receiveShadow = false;
  return { hinge, roll, material };
}

const foreMaterial = () => iriMat({ membrane: forePattern, hue: 0.04, light: 0.6, iri: 0.9, rough: 0.2, metal: 0.45, env: 1.2, coat: 1.4 });
const hindMaterial = () => iriMat({ membrane: hindPattern, hue: 0.08, light: 0.62, iri: 0.9, rough: 0.16, metal: 0.4, env: 1.2, coat: 1.4 });
/** Real wings share one material each; every ghost layer fades together, so ghosts share another. */
const solid = { fore: foreMaterial(), hind: hindMaterial() };
const faded = { fore: foreMaterial(), hind: hindMaterial() };

const LAG = 0.7;
export const wings: Wing[] = SIDES.flatMap((side) =>
  [0, 1, 2].map((k) => {
    const { fore, hind } = k ? faded : solid;
    return {
      side,
      lag: k * LAG,
      ghost: k > 0,
      fore: addBlade(side, V3(side * 0.1, 0.22, 0.12), foreShape, fore, 3),
      hind: addBlade(side, V3(side * 0.08, 0.16, 0.04), hindShape, hind, 2),
    };
  }),
);
