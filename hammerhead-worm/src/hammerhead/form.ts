/** The hammerhead's shape, modelled straight: x to its right, y up from the sole, z back from the nose. */
import * as THREE from 'three';
import { attribute, grid } from '../geometry';
import { TAU, V3, bell, lerp, makeRng, ramp, smooth } from '../utils';

const { rnd, rr } = makeRng(5150);

export const LENGTH = 4.4;
/** Where the head joins the neck. */
const NECK_Z = 0.34;
const NECK_WIDTH = 0.105;
/** The edge of the body never thins to nothing. */
const RIM = 0.013;

/** One slice across the animal. Slices through the head curve back at the sides, which is what makes the hammer. */
interface Slice {
  z: number;
  halfWidth: number;
  thick: number;
  /** How sharply the sides are swept back. */
  sweep: number;
}

const HEAD_ROWS = 60;
const BODY_ROWS = 380;
const ROWS = HEAD_ROWS + BODY_ROWS;
const AROUND = 64;
/** The fraction of the head's rows by which it is widest. */
const WIDEST = 0.42;

function headSlice(q: number): Slice {
  const halfWidth = q < WIDEST ? lerp(0.25, 0.36, Math.sin((q / WIDEST) * (TAU / 4))) : lerp(0.36, NECK_WIDTH, smooth((q - WIDEST) / (1 - WIDEST)));
  const front = 1 - Math.min(1, q / 0.4);
  return {
    z: NECK_Z * q,
    halfWidth,
    thick: lerp(0.05, 0.068, q) * Math.sqrt(1 - front * front),
    sweep: lerp(1.55, 1.7, q / WIDEST) * (1 - ramp(0.55, 1, q)),
  };
}
function bodySlice(z: number): Slice {
  const filled = ramp(NECK_Z, 1.35, z);
  const tail = Math.max(0, 1 - Math.max(0, z - 2.5) / (LENGTH - 2.5)) ** 0.72;
  return {
    z,
    halfWidth: lerp(NECK_WIDTH, 0.17, filled) * (1 + 0.09 * bell(z - 2.05, 0.5)) * tail,
    // The feeding tube is folded up in the middle, which swells there.
    thick: (lerp(0.068, 0.088, filled) + 0.014 * bell(z - 2.05, 0.35)) * tail ** 0.85,
    sweep: 0,
  };
}
const sliceAt = (row: number) =>
  row <= HEAD_ROWS ? headSlice((row / HEAD_ROWS) ** 1.6) : bodySlice(lerp(NECK_Z, LENGTH, (row - HEAD_ROWS) / BODY_ROWS));

/** A point on the back at `across`, from -1 at the left edge to 1 at the right. */
function backPoint({ z, halfWidth, thick, sweep }: Slice, across: number) {
  const x = across * halfWidth;
  return V3(x, RIM + thick * Math.max(0, 1 - Math.abs(across) ** 2.4) ** 0.6, z + sweep * x * x);
}
/** The sole: flat, with edges that turn up. */
function solePoint({ z, halfWidth, sweep }: Slice, across: number) {
  const x = across * halfWidth;
  return V3(x, RIM * across ** 6, z + sweep * x * x);
}

export function skinGeometry() {
  const acrossAt = (v: number) => -Math.cos(v * TAU);
  const g = grid(ROWS, AROUND, (u, v) => {
    const slice = sliceAt(u * ROWS);
    return v <= 0.5 ? backPoint(slice, acrossAt(v)) : solePoint(slice, acrossAt(v));
  });
  sealSeam(g);
  const { uv } = g.attributes;
  const around = Float32Array.from({ length: uv.count }, (_, i) => uv.getY(i));
  attribute(g, 'aAcross', 1, (_, i) => [acrossAt(around[i])]);
  // 1 on the back, 0 on the sole.
  attribute(g, 'aBack', 1, (_, i) => [around[i] <= 0.5 ? 1 : 0]);
  return attribute(g, 'uv', 2, ({ x, y, z }) => [x + Math.sign(x) * y, z]);
}

/** The first and last columns lie on top of each other, so they must be lit the same. */
function sealSeam(g: THREE.BufferGeometry) {
  const { normal } = g.attributes;
  for (let i = 0; i <= ROWS; i++) {
    const [a, b] = [i * (AROUND + 1), i * (AROUND + 1) + AROUND];
    const n = V3(normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)).normalize();
    [a, b].forEach((k) => normal.setXYZ(k, n.x, n.y, n.z));
  }
}

interface Spot {
  at: THREE.Vector3;
  /** Straight out from the skin. */
  out: THREE.Vector3;
  across: number;
}
const TINY = 0.02;
function spot(row: number, across: number): Spot {
  const at = backPoint(sliceAt(row), across);
  const along = backPoint(sliceAt(row + 0.3), across).sub(at);
  const over = backPoint(sliceAt(row), across + (across > 0 ? -TINY : TINY)).sub(at);
  const out = along.cross(over).normalize();
  if (out.y < 0) out.negate();
  return { at, out, across };
}

/** Tiny eyes: a fringe round the edge of the head, thinning out down the sides of the neck. */
export const eyeSpots = () => [
  ...Array.from({ length: 64 }, (_, i) => spot(rr(11, 15), lerp(-0.97, 0.97, (i + rr(0.2, 0.8)) / 64))),
  ...Array.from({ length: 22 }, (_, i) => spot(lerp(15, 34, (i >> 1) / 11), (i % 2 ? 1 : -1) * rr(0.9, 0.96))),
  ...Array.from({ length: 64 }, (_, i) => spot(HEAD_ROWS - 6 + 58 * rnd() ** 1.6, (i % 2 ? 1 : -1) * rr(0.74, 0.95))),
];
export const beadSpots = () => Array.from({ length: 130 }, () => spot(rr(HEAD_ROWS * 0.6, ROWS * 0.93), rr(-0.8, 0.8)));

export function eyeGeometry({ at, out, across }: Spot) {
  const size = rr(0.0026, 0.0044);
  const eye = new THREE.SphereGeometry(1, 10, 4, 0, TAU, 0, TAU / 4);
  eye.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), out), V3(size, size * 0.55, size)));
  attribute(eye, 'aAcross', 1, () => [across]);
  // 2 marks an eye.
  attribute(eye, 'aBack', 1, () => [2]);
  return attribute(eye, 'uv', 2, ({ x, z }) => [x, z]);
}
