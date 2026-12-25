/** Fallen autumn leaves. The worms glide over them, so each one adds its height to the ground. */
import * as THREE from 'three';
import { attribute, grid, merge, mesh, tint } from '../geometry';
import { scene } from '../scene';
import { leafTextures } from '../textures';
import { TAU, bell, lerp, makeRng, ramp, type Rgb } from '../utils';
import { wet } from '../wet';
import { addCover, onSoil } from './ground';

const { rr, pick } = makeRng(907);

interface Leaf {
  x: number;
  z: number;
  /** Which way the tip points. */
  turn: number;
  length: number;
  width: number;
  /** How far the edges and the tip rise. */
  curl: number;
  tip: number;
  tone: Rgb;
}

const RUST: Rgb = [0.42, 0.105, 0.028];
const GOLD: Rgb = [0.6, 0.31, 0.045];
const BLOOD: Rgb = [0.3, 0.042, 0.026];
const BROWN: Rgb = [0.2, 0.115, 0.045];
const lying: [x: number, z: number, turn: number, length: number, width: number, tone: Rgb][] = [
  [-1.6, 1.2, 0.4, 0.9, 0.5, RUST],
  [1.8, -0.6, 2.1, 0.75, 0.42, GOLD],
  [-0.4, -2.2, -0.7, 1, 0.55, BLOOD],
  [2.6, 2, 1.2, 0.7, 0.4, BROWN],
  [-3, -1, 2.6, 0.85, 0.45, RUST],
  [0.6, 3.2, -1.4, 0.9, 0.5, GOLD],
  [-3.4, 2.8, 0.9, 0.65, 0.38, BLOOD],
  [3.6, -2.8, -0.3, 0.8, 0.46, BROWN],
  [0.5, 0.9, 2.9, 0.42, 0.24, BROWN],
  [-2.1, -3.6, 1.7, 0.6, 0.34, GOLD],
  [4.4, 0.7, 0.5, 0.75, 0.42, RUST],
  [-5.1, 0.6, -1, 0.8, 0.44, GOLD],
  [1.6, 5, 2.3, 0.7, 0.4, BLOOD],
  [-1.7, 5.3, 0.2, 0.8, 0.45, BROWN],
  [2.3, -5, 1, 0.9, 0.5, RUST],
  [-4.3, -4.2, -0.4, 0.75, 0.42, BLOOD],
  [5.8, -3.6, 1.9, 0.85, 0.46, GOLD],
  [5.4, 4.1, -0.8, 0.8, 0.45, RUST],
];
const LEAVES: Leaf[] = lying.map(([x, z, turn, length, width, tone]) => ({ x, z, turn, length, width, tone, curl: rr(0.035, 0.085), tip: rr(0, 0.07) }));

const VEINS = 9;
/** Half the width at `u`, from -1 at the stalk to 1 at the tip, as a fraction of the widest. */
const outline = (u: number) => Math.max(0, 1 - Math.abs(u) ** 2.2) ** 0.8 * (1 - 0.3 * u) * (1 + 0.035 * Math.sin((u + 1) * VEINS * TAU));
/** Height above the soil, `v` running from -1 to 1 across. */
const rise = (leaf: Leaf, u: number, v: number) =>
  0.016 + leaf.curl * v * v + leaf.tip * ramp(0.4, 1, u) + 0.004 * Math.cos((u + 1) * VEINS * Math.PI - Math.abs(v) * 1.6) * ramp(0.05, 0.4, Math.abs(v));

/** The spot `along` the leaf from its middle and `across` it, `lift` above the soil. */
function onLeaf({ x, z, turn }: Leaf, along: number, across: number, lift: number) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return onSoil(x + along * c - across * s, z + along * s + across * c, lift);
}
/** A spot on the blade itself. Both `u` and `v` run from -1 to 1. */
const onBlade = (leaf: Leaf, u: number, v: number) => onLeaf(leaf, u * leaf.length, v * outline(u) * leaf.width, rise(leaf, u, v));

LEAVES.forEach((leaf) => {
  const [c, s] = [Math.cos(leaf.turn), Math.sin(leaf.turn)];
  addCover(leaf.x, leaf.z, leaf.length, (x, z) => {
    const [dx, dz] = [x - leaf.x, z - leaf.z];
    const u = (dx * c + dz * s) / leaf.length;
    const across = (dz * c - dx * s) / leaf.width;
    const half = outline(u);
    return Math.abs(u) < 1 && Math.abs(across) < half ? rise(leaf, u, across / half) : 0;
  });
});

/** Is there room for a burrow here, clear of every leaf? */
export const clearOfLeaves = (x: number, z: number) => LEAVES.every((leaf) => Math.hypot(leaf.x - x, leaf.z - z) > leaf.length + 0.35);

const blade = (leaf: Leaf) => tint(grid(120, 28, (i, j) => onBlade(leaf, i * 2 - 1, 1 - j * 2)), leaf.tone);

/** Stalk, joined to the midrib. */
function stalk(leaf: Leaf) {
  const reach = leaf.length * 0.55;
  const g = grid(14, 6, (t, v) => {
    const a = v * TAU;
    const r = lerp(0.012, 0.018, t) * (1 + 0.8 * bell(t - 1, 0.1));
    const along = -leaf.length * 0.97 - reach * t;
    const across = 0.12 * t * t * leaf.length + Math.cos(a) * r;
    return onLeaf(leaf, along, across, 0.022 + Math.sin(a) * r);
  });
  attribute(g, 'uv', 2, () => [0.5, 0.5]);
  return tint(g, [0.16, 0.07, 0.03]);
}

const { pattern, relief } = leafTextures();
const material = wet(
  {
    name: 'leaf',
    head: 'uniform sampler2D uPattern, uRelief;',
    relief: `
      vec4 bump = texture2D(uRelief, vPlace);
      slope = slopeOf(bump) * 0.75;
      open = 0.45 + 0.55 * smoothstep(0.1, 0.5, bump.b);`,
    paint: `
      vec4 drawn = texture2D(uPattern, vPlace);
      vec3 base = own;
      own *= mix(0.35, 1.05, drawn.g);
      own = mix(own, base * vec3(1.2, 1.1, 0.7), 0.35 * smoothstep(0.55, 0.8, drawn.g));
      own = mix(own, vec3(0.035, 0.02, 0.012), 0.85 * drawn.b);
      own = mix(own * (0.72 + 0.28 * drawn.a), base * 0.5 + vec3(0.05, 0.03, 0.01), 0.65 * drawn.r);
      rough = 0.42;
      through = 0.55;
      film = 0.65;`,
    uniforms: { uPattern: { value: pattern }, uRelief: { value: relief } },
  },
  { vertexColors: true, side: THREE.DoubleSide },
);
mesh(merge(LEAVES.flatMap((leaf) => [blade(leaf), stalk(leaf)])), material, scene);

/** Where beads of rain could sit. */
export const leafPoint = () => onBlade(pick(LEAVES), rr(-0.85, 0.85), rr(-0.8, 0.8));
