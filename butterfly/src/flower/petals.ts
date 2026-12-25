/** Drooping petals: pleated, notched at the tip, and thin enough for light to pass through. */
import * as THREE from 'three';
import { grid, mesh, merge, paint } from '../geometry';
import { surface } from '../surface';
import { petalTextures } from '../textures';
import { TAU, V3, bell, lerp, makeRng, ramp } from '../utils';
import { flower } from './rig';

const { rnd, rr } = makeRng(616);

interface PetalPlan {
  length: number;
  width: number;
  /** How far the tip has fallen, in radians. */
  droop: number;
  /** Sideways curl of the whole petal, and its roll about its own length. */
  sweep: number;
  roll: number;
  /** Starting point for ripples along the edge. */
  phase: number;
  rows: number;
  columns: number;
}

const petalPlan = (rows: number, columns: number): PetalPlan => ({
  length: rr(1.32, 1.55),
  width: rr(0.165, 0.2),
  droop: rr(0.8, 1.08),
  sweep: rr(-0.1, 0.1),
  roll: rr(-0.35, 0.35),
  phase: rnd() * TAU,
  rows,
  columns,
});

/** Grows along +X from the edge of the cone. */
function petalShape({ length, width, droop, sweep, roll, phase, rows, columns }: PetalPlan) {
  // Walk along the midrib first, turning steadily downwards.
  const spine = [V3()];
  for (let i = 1; i <= rows; i++) {
    const fall = -0.2 - droop * (i / rows) ** 2;
    spine.push(spine[i - 1].clone().add(V3((Math.cos(fall) * length) / rows, (Math.sin(fall) * length) / rows)));
  }
  return grid(rows, columns, (u, v) => {
    const i = Math.round(u * rows);
    // Runs right to left, so the upper side is the front.
    const across = 1 - v * 2;
    const half = width * lerp(0.34, 1, ramp(0, 0.38, u)) * Math.sqrt(1 - 0.72 * ramp(0.8, 1, u) ** 2) * (1 - 0.12 * u);
    // Three blunt teeth at the tip.
    const tooth = ramp(0.86, 1, u) * (0.05 * Math.sin(across * Math.PI * 1.5) ** 2 - 0.07 * across * across);
    const fall = -0.2 - droop * u * u;
    const side = across * half;
    // A shallow gutter with two raised pleats and a ripple along each edge.
    const pleats = 0.013 * (bell(across - 0.33, 0.17) + bell(across + 0.33, 0.17)) * ramp(0, 0.2, u);
    const lift = 0.05 * across * across * (1 - 0.6 * u) - pleats + 0.016 * Math.sin(u * 15 + phase + across) * across * across * ramp(0.1, 0.5, u) + side * Math.sin(roll * u);
    const at = spine[i].clone();
    at.x += Math.cos(fall) * tooth - Math.sin(fall) * lift;
    at.y += Math.sin(fall) * tooth + Math.cos(fall) * lift;
    at.z = side * Math.cos(roll * u) + sweep * u * u;
    return at;
  });
}

/** A skirt of petals, every other one tucked beneath its neighbours. */
export function petalSkirt(count: number, rows: number, columns: number) {
  const petals = Array.from({ length: count }, (_, k) => {
    const under = k % 2;
    const place = new THREE.Matrix4()
      .makeRotationY((k / count) * TAU + rr(-0.05, 0.05))
      .multiply(new THREE.Matrix4().makeTranslation(0.41, -0.2 - 0.028 * under, 0));
    const shade = rr(0.86, 1);
    return paint(petalShape(petalPlan(rows, columns)), ({ x }) => ({ light: shade, glow: 0.62, rough: 0.5, coat: 0.12, open: lerp(0.45, 1, ramp(0, 0.35, x)) })).applyMatrix4(place);
  });
  return merge(petals);
}

const { colour, relief } = petalTextures();
export const petalMaterial = surface({ map: colour, mapRelief: relief, side: THREE.DoubleSide, env: 0.7 });
const SKIRT = { petals: 17, rows: 44, columns: 14 };
export const skirt = petalSkirt(SKIRT.petals, SKIRT.rows, SKIRT.columns);
mesh(skirt, petalMaterial, flower);
