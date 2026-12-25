/** Three woody stems with leaves, close enough to the web to tie it to. */
import * as THREE from 'three';
import { mixPaint, plain } from '../finish';
import { Part, ball, grid, mesh, sweep } from '../geometry';
import { fbm } from '../noise';
import { scene } from '../scene';
import { surface } from '../surface';
import { grainRelief } from '../textures';
import { SIDES, TAU, V3, bell, lerp, makeRng, ramp } from '../utils';

const { rnd, rr, dir } = makeRng(7321);

/* ---------- stems ---------- */

const STEMS = [
  { thick: 0.115, points: [V3(-9, 4.6, -1.2), V3(-5.5, 3.8, -0.4), V3(-3.4, 3.62, -0.02), V3(-0.5, 4.4, 0), V3(2.5, 4.5, -0.2), V3(6, 5.2, -1)] },
  { thick: 0.1, points: [V3(8, -6, -0.8), V3(5.8, -2.5, -0.3), V3(4.5, -0.6, 0), V3(4.55, 2.3, 0), V3(5, 6, -0.5)] },
  { thick: 0.085, points: [V3(-8, -7, -1), V3(-5.3, -4, -0.05), V3(-4.68, -1, 0), V3(-5.5, 1.5, -0.4), V3(-5.9, 2.4, -0.7)] },
].map(({ thick, points }) => ({ thick, curve: new THREE.CatmullRomCurve3(points) }));

const BARK = { deep: plain(0x1d130c), ridge: plain(0x6b523a), lichen: plain(0x8f9f7c), moss: plain(0x3d5a22) };
const SIDED = 40;
const stripes = fbm(19, 9, 4, 31);
const patches = fbm(3, 5, 4, 32);

function addStem(part: Part, { thick, curve }: (typeof STEMS)[number]) {
  const rings = Math.round(curve.getLength() * 20);
  const nodes = Array.from({ length: 9 }, (_, k) => (k + rr(0.3, 0.7)) / 9);
  const bark = (angle: number, t: number) => stripes(angle / TAU, t * 2);
  const radius = (t: number) => thick * (1.12 - 0.35 * t) * (1 + nodes.reduce((sum, at) => sum + 0.28 * bell(t - at, 0.008), 0));
  const g = sweep(curve, radius, { rings, sides: SIDED, section: (a, t) => 0.8 + 0.42 * bark(a, t) });
  let i = 0;
  part.add(g, (_p, n) => {
    // Vertices come ring by ring, in the order `sweep` made them.
    const [t, angle] = [Math.floor(i / SIDED) / rings, ((i % SIDED) / SIDED) * TAU];
    i++;
    const high = ramp(0.34, 0.62, bark(angle, t));
    const patch = patches(angle / TAU, t * 1.7);
    const wood = mixPaint(BARK.deep, BARK.ridge, high);
    const grown = mixPaint(wood, BARK.lichen, 0.85 * ramp(0.56, 0.62, patch));
    return { ...mixPaint(grown, BARK.moss, ramp(0.2, 0.75, n.y) * ramp(0.55, 0.42, patch)), rough: 0.85, open: 0.45 + 0.55 * high };
  });
}

/* ---------- leaves ---------- */

const LEAF = { green: plain(0x2f5b22), young: plain(0x5e7f2a), vein: plain(0x8fa455), rust: plain(0x6b3a1a) };
const SIDE_VEINS = 7;
const blotches = fbm(4, 4, 3, 33);

/** A serrated leaf lying along +X from its stalk, one unit long and facing up. */
function addLeaf(part: Part, place: THREE.Matrix4, age: number) {
  const [curl, fold, seed] = [rr(0.1, 0.32), rr(0.12, 0.35), rnd()];
  /** 1 on a side vein, falling away to either side. */
  const veined = (u: number, side: number) => {
    const along = (u - 0.3 * side) * SIDE_VEINS;
    return bell(along - Math.round(along), 0.1) * ramp(1, 0.75, side) * ramp(0.02, 0.1, u);
  };
  const g = grid(72, 28, (u, v) => {
    const across = 2 * v - 1;
    const side = Math.abs(across);
    const teeth = 1 + 0.09 * (1 - ((u * 17) % 1)) * ramp(0.02, 0.1, u) * side ** 3;
    const width = 0.33 * Math.sin(Math.PI * u ** 0.8) ** 0.8 * teeth;
    const lift = fold * width * side ** 1.4 - 0.014 * veined(u, side) - 0.02 * bell(across, 0.07) + 0.02 * Math.sin(u * 13 + seed * 9) * side ** 2;
    return V3(u, lift - curl * u * u, across * width);
  });
  part.add(
    g,
    (_p, _n, { x: u, y: v }) => {
      const side = Math.abs(2 * v - 1);
      const vein = Math.max(0.9 * bell(side, 0.035), 0.55 * veined(u, side));
      const blade = mixPaint(mixPaint(LEAF.green, LEAF.young, age), LEAF.rust, ramp(0.6, 0.72, blotches(u, v + seed)) * (0.3 + 0.7 * ramp(0.4, 1, side)));
      const tone = mixPaint(blade, LEAF.vein, vein);
      return { ...tone, rough: 0.42, coat: 0.55, relief: 0.35, open: 0.8 + 0.2 * vein };
    },
    place,
  );
}
/** Leaves alternate up the stem and turn their faces to the light. */
function addLeaves(leaves: Part, wood: Part, { curve }: (typeof STEMS)[number], from: number, to: number, count: number) {
  for (let k = 0; k < count; k++) {
    const t = lerp(from, to, (k + rr(0.1, 0.9)) / count);
    const root = curve.getPointAt(t);
    const out = curve.getTangentAt(t).cross(V3(0, 0, 1)).normalize().multiplyScalar(SIDES[k % 2]).add(dir().multiplyScalar(0.45));
    out.z = out.z * 0.5 - 0.25;
    out.normalize();
    const end = root.clone().addScaledVector(out, rr(0.2, 0.36));
    wood.add(sweep(new THREE.QuadraticBezierCurve3(root, root.clone().lerp(end, 0.5).add(V3(0, 0.04, 0)), end), (s) => 0.022 * (1 - 0.5 * s), { rings: 6, sides: 7 }), { ...BARK.moss, rough: 0.6 });
    const face = V3(rr(-0.3, 0.1), 0.55, 0.75).normalize();
    const z = V3().crossVectors(out, face).normalize();
    const size = rr(0.65, 1.15);
    const place = new THREE.Matrix4().makeBasis(out, V3().crossVectors(z, out), z).setPosition(end).scale(V3(size, size, size));
    addLeaf(leaves, place, rnd());
  }
}

const wood = new Part({ rough: 0.8 });
const leaves = new Part();
STEMS.forEach((stem) => addStem(wood, stem));
addLeaves(leaves, wood, STEMS[0], 0.12, 0.92, 11);
addLeaves(leaves, wood, STEMS[1], 0.25, 0.95, 9);
addLeaves(leaves, wood, STEMS[2], 0.25, 1, 8);
// Buds at the tips of the stems.
STEMS.forEach(({ curve, thick }) => wood.add(ball(thick * 0.85, thick * 1.5, thick * 0.85, 12, 14), { ...BARK.ridge, rough: 0.6 }, curve.getPointAt(1)));

mesh(wood.geometry(), surface({ relief: grainRelief }), scene);
mesh(leaves.geometry(), surface({ relief: grainRelief, side: THREE.DoubleSide }), scene);
