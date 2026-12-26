/**
 * LEAF CELLS
 * Long cells in staggered columns, narrower along the midrib. A small table holds how far each one is jittered and
 * how far it has been emptied; the shader and `cellAt` both find cells from it, so a bite lands where it is seen.
 */
import * as THREE from 'three';
import { clamp, glsl, glslVec, makeRng } from '../utils';
import { MIDRIB, PERIOD } from './shape';

const COLUMNS = 40;
const ROWS = 52;
const LENGTH = PERIOD / ROWS;
const JITTER = [0.34, 0.34] as const;
/** Columns per unit of width, and the extra ones squeezed in at the midrib. */
const DENSITY = 2.94;
const SQUEEZE = { extra: 1.6, at: MIDRIB.at, width: 0.35 };

const columnAt = (x: number) => DENSITY * x + SQUEEZE.extra * Math.tanh((x - SQUEEZE.at) / SQUEEZE.width) + COLUMNS / 2;
const columnsPerUnit = (x: number) => DENSITY + (SQUEEZE.extra / SQUEEZE.width) * (1 - Math.tanh((x - SQUEEZE.at) / SQUEEZE.width) ** 2);

/** Red, green: jitter. Blue: random. Alpha: how much is left, from full to emptied. */
const { rnd } = makeRng(5501);
const table = Uint8Array.from({ length: COLUMNS * ROWS * 4 }, (_, i) => (i % 4 === 3 ? 255 : rnd() * 255));
const tableMap = new THREE.DataTexture(table, COLUMNS, ROWS, THREE.RGBAFormat);
tableMap.needsUpdate = true;

export type CellId = number;

export function cellAt(x: number, s: number): CellId {
  const qx = columnAt(x);
  const qy = s / LENGTH;
  const across = 1 / columnsPerUnit(x);
  let near = Infinity;
  let found = 0;
  for (let i = -1; i <= 1; i++) {
    const column = Math.floor(qx) + i;
    const stagger = 0.5 * (column % 2);
    for (let j = -1; j <= 1; j++) {
      const row = Math.floor(qy - stagger) + j;
      const id = (((row % ROWS) + ROWS) % ROWS) * COLUMNS + clamp(column, 0, COLUMNS - 1);
      const dx = (column + 0.5 + (table[id * 4] / 255 - 0.5) * JITTER[0] - qx) * across;
      const dy = (row + 0.5 + stagger + (table[id * 4 + 1] / 255 - 0.5) * JITTER[1] - qy) * LENGTH;
      const d = dx * dx + dy * dy;
      if (d < near) {
        near = d;
        found = id;
      }
    }
  }
  return found;
}

/** `left` is 1 for a full cell and 0 for an empty one. */
export function setContents(id: CellId, left: number) {
  table[id * 4 + 3] = clamp(left, 0, 1) * 255;
  tableMap.needsUpdate = true;
}

export const cellUniforms = { uCells: { value: tableMap } };

export const CELLS_GLSL = `
uniform sampler2D uCells;
struct Cell {
  /** Distance to the wall shared with the next cell, and the way from it to this cell's middle. */
  float border;
  vec2 inward;
  vec2 toMiddle;
  float random, contents;
};
Cell leafCell(vec2 at) {
  float bend = 2.0 / (1.0 + exp(-2.0 * (at.x - (${glsl(SQUEEZE.at)})) / ${glsl(SQUEEZE.width)})) - 1.0;
  vec2 q = vec2(${glsl(DENSITY)} * at.x + ${glsl(SQUEEZE.extra)} * bend + ${glsl(COLUMNS / 2)}, at.y / ${glsl(LENGTH)});
  vec2 metric = vec2(1.0 / (${glsl(DENSITY)} + ${glsl(SQUEEZE.extra / SQUEEZE.width)} * (1.0 - bend * bend)), ${glsl(LENGTH)});
  vec2 middles[6];
  vec2 best = vec2(0.0);
  vec4 own = vec4(0.0);
  float near = 1e3;
  for (int i = 0; i < 3; i++) {
    float column = floor(q.x) + float(i) - 1.0;
    float stagger = 0.5 * mod(column, 2.0);
    // Two rows are enough: the walls beyond them are too far off to be drawn.
    for (int j = 0; j < 2; j++) {
      float row = floor(q.y - stagger - 0.5) + float(j);
      vec4 info = texture2D(uCells, vec2((clamp(column, 0.0, ${glsl(COLUMNS - 1)}) + 0.5) / ${glsl(COLUMNS)}, (mod(row, ${glsl(ROWS)}) + 0.5) / ${glsl(ROWS)}));
      vec2 d = (vec2(column + 0.5, row + 0.5 + stagger) + (info.xy - 0.5) * ${glslVec(JITTER)} - q) * metric;
      middles[i * 2 + j] = d;
      if (dot(d, d) < near) { near = dot(d, d); best = d; own = info; }
    }
  }
  Cell cell = Cell(1e3, vec2(0.0, 1.0), best, own.b, own.a);
  for (int k = 0; k < 6; k++) {
    vec2 apart = middles[k] - best;
    float size = dot(apart, apart);
    if (size < 1e-5) continue;
    vec2 way = apart * inversesqrt(size);
    float d = dot(0.5 * (middles[k] + best), way);
    if (d < cell.border) { cell.border = d; cell.inward = -way; }
  }
  return cell;
}
`;
