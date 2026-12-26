/**
 * MESHER
 * Turns a function that gives the distance to a surface (negative inside) into an even mesh, by surface nets: one
 * vertex in every grid cell the surface passes through, then nudged exactly onto it.
 */
import * as THREE from 'three';
import { clamp } from '../utils';

type Distance = (x: number, y: number, z: number) => number;
type Triple = readonly [number, number, number];

const BLOCK = 8;
/** Distances are estimates, so look this many times further than they say before skipping a block. */
const CAUTION = 1.8;

/** Samples the function on a grid, skipping blocks well away from the surface. */
function sample(distance: Distance, min: Triple, size: Triple, step: number) {
  const [nx, ny, nz] = size;
  const field = new Float32Array(nx * ny * nz);
  const reach = (BLOCK / 2) * step;
  const nearby = CAUTION * reach * Math.sqrt(3);
  for (let bz = 0; bz < nz; bz += BLOCK)
    for (let by = 0; by < ny; by += BLOCK)
      for (let bx = 0; bx < nx; bx += BLOCK) {
        const middle = distance(min[0] + bx * step + reach, min[1] + by * step + reach, min[2] + bz * step + reach);
        const skip = Math.abs(middle) > nearby;
        for (let z = bz; z < Math.min(nz, bz + BLOCK); z++)
          for (let y = by; y < Math.min(ny, by + BLOCK); y++)
            for (let x = bx; x < Math.min(nx, bx + BLOCK); x++)
              field[(z * ny + y) * nx + x] = skip ? middle : distance(min[0] + x * step, min[1] + y * step, min[2] + z * step);
      }
  return field;
}

/** Cell corners, and the pairs of them joined by an edge. */
const CORNERS = Array.from({ length: 8 }, (_, i) => [i & 1, (i >> 1) & 1, i >> 2] as const);
const EDGES = CORNERS.flatMap((_, a) => [1, 2, 4].filter((bit) => !(a & bit)).map((bit) => [a, a | bit] as const));

export function meshOf(distance: Distance, min: Triple, max: Triple, step: number) {
  const size = min.map((lo, k) => Math.ceil((max[k] - lo) / step) + 1) as unknown as Triple;
  const [nx, ny, nz] = size;
  const stride = [1, nx, nx * ny] as const;
  const field = sample(distance, min, size, step);
  const corner = CORNERS.map(([x, y, z]) => x + y * nx + z * nx * ny);
  const vertexOf = new Int32Array(field.length).fill(-1);
  const pos: number[] = [];
  const index: number[] = [];

  /** The average of the points where the surface crosses the cell's edges. */
  const addVertex = (x: number, y: number, z: number, at: number) => {
    let [sx, sy, sz, n] = [0, 0, 0, 0];
    for (const [a, b] of EDGES) {
      const da = field[at + corner[a]];
      const db = field[at + corner[b]];
      if (da < 0 === db < 0) continue;
      const f = da / (da - db);
      sx += CORNERS[a][0] + f * (CORNERS[b][0] - CORNERS[a][0]);
      sy += CORNERS[a][1] + f * (CORNERS[b][1] - CORNERS[a][1]);
      sz += CORNERS[a][2] + f * (CORNERS[b][2] - CORNERS[a][2]);
      n++;
    }
    if (!n) return;
    vertexOf[at] = pos.length / 3;
    pos.push(min[0] + (x + sx / n) * step, min[1] + (y + sy / n) * step, min[2] + (z + sz / n) * step);
  };
  for (let z = 0; z < nz - 1; z++)
    for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) addVertex(x, y, z, (z * ny + y) * nx + x);

  // Every grid edge the surface crosses is ringed by four cells; join their vertices.
  for (let at = 0; at < field.length; at++) {
    if (vertexOf[at] < 0) continue;
    const inside = field[at] < 0;
    for (let axis = 0; axis < 3; axis++) {
      if (inside === field[at + stride[axis]] < 0) continue;
      const u = stride[(axis + 1) % 3];
      const v = stride[(axis + 2) % 3];
      const [a, b, c, d] = [vertexOf[at], vertexOf[at - u], vertexOf[at - u - v], vertexOf[at - v]];
      if (b < 0 || c < 0 || d < 0) continue;
      if (inside) index.push(a, b, c, a, c, d);
      else index.push(a, c, b, a, d, c);
    }
  }
  return finish(distance, new Float32Array(pos), index);
}

/** Moves vertices onto the surface and takes smooth normals from the function itself. */
function finish(distance: Distance, pos: Float32Array, index: number[]) {
  const normal = new Float32Array(pos.length);
  const e = 0.004;
  for (let i = 0; i < pos.length; i += 3)
    for (let pass = 0; pass < 2; pass++) {
      const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
      const gx = distance(x + e, y, z) - distance(x - e, y, z);
      const gy = distance(x, y + e, z) - distance(x, y - e, z);
      const gz = distance(x, y, z + e) - distance(x, y, z - e);
      const size = Math.hypot(gx, gy, gz) || 1;
      const move = pass ? 0 : clamp((distance(x, y, z) * 2 * e) / size, -0.01, 0.01);
      normal.set([gx / size, gy / size, gz / size], i);
      pos[i] -= normal[i] * move;
      pos[i + 1] -= normal[i + 1] * move;
      pos[i + 2] -= normal[i + 2] * move;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}
