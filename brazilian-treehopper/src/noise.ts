/**
 * Tileable noise. Each function prepares its lattice once and returns a fast sampler.
 * Coordinates run 0..1 and wrap; frequencies are whole cells per tile.
 */
export type Sampler = (u: number, v: number) => number;

function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const lattice = (fu: number, fv: number, seed: number) =>
  Float32Array.from({ length: fu * fv }, (_, i) => hash(i % fu, Math.floor(i / fu), seed));

function valueNoise(fu: number, fv: number, seed: number): Sampler {
  const values = lattice(fu, fv, seed);
  return (u, v) => {
    const x = (u - Math.floor(u)) * fu;
    const y = (v - Math.floor(v)) * fv;
    const x0 = Math.min(fu - 1, x | 0);
    const y0 = Math.min(fv - 1, y | 0);
    const fx = x - x0;
    const fy = y - y0;
    const tx = fx * fx * (3 - 2 * fx);
    const ty = fy * fy * (3 - 2 * fy);
    const x1 = x0 + 1 === fu ? 0 : x0 + 1;
    const rowA = y0 * fu;
    const rowB = (y0 + 1 === fv ? 0 : y0 + 1) * fu;
    const a = values[rowA + x0] + (values[rowA + x1] - values[rowA + x0]) * tx;
    const b = values[rowB + x0] + (values[rowB + x1] - values[rowB + x0]) * tx;
    return a + (b - a) * ty;
  };
}

/** Layered noise, 0..1. */
export function fbm(fu: number, fv: number, octaves: number, seed = 0): Sampler {
  const layers = Array.from({ length: octaves }, (_, o) => valueNoise(fu << o, fv << o, seed + o));
  const total = 2 - 2 ** (1 - octaves);
  return (u, v) => {
    let sum = 0;
    let amp = 1;
    for (const layer of layers) {
      sum += amp * layer(u, v);
      amp *= 0.5;
    }
    return sum / total;
  };
}

interface Cells {
  /** Distance to the nearest centre, in cell units. */
  near: Sampler;
  /** 0 on the border between two cells, rising inwards. */
  border: Sampler;
}

/** Scattered cells. */
export function cells(fu: number, fv: number, seed = 0): Cells {
  const jx = lattice(fu, fv, seed);
  const jy = lattice(fu, fv, seed + 57);
  let near = 0;
  let next = 0;
  const search = (u: number, v: number) => {
    const x = (u - Math.floor(u)) * fu;
    const y = (v - Math.floor(v)) * fv;
    const cx = x | 0;
    const cy = y | 0;
    near = next = 81;
    for (let j = cy - 1; j <= cy + 1; j++) {
      const row = ((j + fv) % fv) * fu;
      for (let i = cx - 1; i <= cx + 1; i++) {
        const k = row + ((i + fu) % fu);
        const dx = i + 0.15 + 0.7 * jx[k] - x;
        const dy = j + 0.15 + 0.7 * jy[k] - y;
        const d = dx * dx + dy * dy;
        if (d < near) {
          next = near;
          near = d;
        } else if (d < next) next = d;
      }
    }
  };
  return {
    near: (u, v) => {
      search(u, v);
      return Math.sqrt(near);
    },
    border: (u, v) => {
      search(u, v);
      return Math.sqrt(next) - Math.sqrt(near);
    },
  };
}
