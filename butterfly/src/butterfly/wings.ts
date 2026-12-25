/** Wings: two pairs, each a mosaic of scales over raised veins, edged with a fringe of hair. */
import * as THREE from 'three';
import { makeFlex, type Flex } from '../flex';
import { grid, group } from '../geometry';
import { addHair, type Hair } from '../hair';
import { V3, bell, makeRng, smooth } from '../utils';
import { sides } from './rig';
import { wingMaterial, wingShadow } from './wingMaterial';
import { bakeWing, fringeRoots, type Ink, type Point, type Vein, type WingPlan } from './wingPattern';

const rng = makeRng(5150);
const { rnd, rr } = rng;

const vein = (width: number, ...path: Point[]): Vein => ({ path, width: [width, width * 0.6] });

const BLACK: Ink = [0.05, 0.12, 0.24];
const SHADE: Ink = [0.2, 0.06, 0.6];
const BASE: Ink = [0.44, 0.1, 1];
const BRIGHT: Ink = [0.7, 0.24, 1];
const CREAM: Ink = [0.76, 0.55, 0.6];

/* ---------- forewing ---------- */

function foreOutline() {
  const s = new THREE.Shape();
  s.moveTo(0, 0.12);
  s.bezierCurveTo(0.6, 0.42, 1.6, 0.64, 2.5, 0.58); // 0 front edge
  s.bezierCurveTo(2.72, 0.56, 2.82, 0.42, 2.76, 0.26); // 1 apex
  s.bezierCurveTo(2.6, -0.05, 2.3, -0.45, 1.88, -0.74); // 2 outer margin
  s.bezierCurveTo(1.3, -0.7, 0.55, -0.42, 0.05, -0.18); // 3 hind edge
  s.lineTo(0, 0.12);
  return s;
}
const FORE: WingPlan = {
  shape: foreOutline(),
  margin: [1, 2],
  veins: [
    vein(0.032, [0.0, 0.1], [0.7, 0.37], [1.5, 0.56], [2.5, 0.57]), // front edge
    vein(0.024, [0.02, 0.05], [0.6, 0.26], [1.22, 0.36], [1.55, 0.42]), // roof of the cell
    vein(0.022, [0.02, 0.0], [0.6, -0.1], [1.14, -0.17]), // floor of the cell
    vein(0.016, [1.4, 0.4], [1.3, 0.24], [1.22, 0.06], [1.14, -0.17]), // end of the cell
    vein(0.015, [0.95, 0.32], [1.4, 0.47], [1.95, 0.6]),
    vein(0.015, [1.22, 0.36], [1.7, 0.5], [2.3, 0.6]),
    vein(0.015, [1.55, 0.42], [2.1, 0.52], [2.62, 0.58]),
    vein(0.015, [1.55, 0.42], [2.15, 0.44], [2.8, 0.43]),
    vein(0.015, [1.4, 0.4], [2.1, 0.32], [2.82, 0.23]),
    vein(0.016, [1.31, 0.25], [1.95, 0.14], [2.68, 0.0]),
    vein(0.016, [1.22, 0.06], [1.8, -0.08], [2.5, -0.27]),
    vein(0.016, [1.14, -0.17], [1.7, -0.3], [2.28, -0.52]),
    vein(0.016, [0.88, -0.14], [1.45, -0.36], [2.02, -0.74]),
    vein(0.018, [0.05, -0.07], [0.9, -0.34], [1.8, -0.74]),
  ],
  paint(b) {
    b.fill(BASE);
    b.glow([0, 0], 1.25, SHADE);
    // Bright band across the middle, stronger towards the hind edge.
    b.softLine([[1.35, 0.6], [1.3, 0.1], [1.12, -0.6]], 1.05, BRIGHT);
    b.softLine([[1.45, 0.5], [1.4, 0.05], [1.3, -0.5]], 0.4, [0.82, 0.3, 0.95], 0.7);
    b.besideVeins(0.11, SHADE, 0.45);
    // Dark tip and margin, breaking up into loose scales at the inner edge.
    b.glow([2.85, 0.5], 0.7, BLACK);
    b.border(0.25, BLACK);
    b.dust(0.2, 0.44, 4200, BLACK);
    b.dust(0.3, 0.62, 700, BLACK);
    b.softLine([[0.1, 0.24], [1, 0.5], [2, 0.62], [2.6, 0.58]], 0.13, BLACK);
    // Bar closing the cell, and a second one inside it.
    b.softLine([[1.36, 0.36], [1.26, 0.12], [1.16, -0.12]], 0.13, BLACK, 1);
    b.softLine([[0.86, 0.24], [0.84, 0.08], [0.8, -0.06]], 0.09, BLACK, 0.8);
    // Rows of pale spots, one to a cell, and a faint blue haze between them.
    b.dust(0.13, 0.27, 900, [0.5, 0.42, 1]);
    b.betweenVeins(0.1, (at, turn) => b.oval(at, 0.058, 0.03, turn, CREAM));
    b.betweenVeins(0.235, (at, turn, i) => {
      if (i < 7) b.oval(at, 0.05, 0.024 + 0.01 * (i % 2), turn, [0.85, 0.36, 0.3]);
    });
    [
      [2.06, 0.47, 0.05],
      [2.27, 0.43, 0.055],
      [2.42, 0.34, 0.045],
      [2.46, 0.22, 0.036],
    ].forEach(([x, y, r]) => b.oval([x, y], r * 1.5, r * 0.75, 0.1, CREAM));
  },
};

/* ---------- hindwing ---------- */

function hindOutline() {
  const s = new THREE.Shape();
  s.moveTo(0, 0.16);
  s.bezierCurveTo(0.7, 0.38, 1.5, 0.38, 1.96, 0.06); // 0 front edge
  s.bezierCurveTo(2.22, -0.14, 2.18, -0.54, 1.98, -0.8); // 1 outer margin
  s.bezierCurveTo(1.88, -0.94, 1.78, -1.0, 1.7, -1.05); // 2
  s.bezierCurveTo(1.74, -1.4, 1.66, -1.76, 1.52, -1.98); // 3 tail, outer side
  s.bezierCurveTo(1.45, -2.03, 1.37, -1.97, 1.4, -1.84); // 4 tail tip
  s.bezierCurveTo(1.43, -1.52, 1.45, -1.27, 1.34, -1.12); // 5 tail, inner side
  s.bezierCurveTo(1.1, -1.06, 0.86, -0.97, 0.7, -0.82); // 6 hind corner
  s.bezierCurveTo(0.45, -0.56, 0.2, -0.2, 0, 0.16); // 7 inner edge
  return s;
}
const EYESPOT: Point = [1.1, -0.86];
const HIND: WingPlan = {
  shape: hindOutline(),
  margin: [1, 2, 3, 4, 5, 6],
  veins: [
    vein(0.022, [0.02, 0.12], [0.5, 0.21], [1.0, 0.18]),
    vein(0.022, [0.02, 0.05], [0.45, -0.12], [0.92, -0.28]),
    vein(0.015, [1.0, 0.18], [1.02, -0.04], [0.92, -0.28]), // end of the cell
    vein(0.018, [0.1, 0.14], [0.8, 0.31], [1.62, 0.26]),
    vein(0.016, [1.0, 0.18], [1.5, 0.18], [2.05, 0.02]),
    vein(0.016, [1.02, 0.03], [1.6, -0.08], [2.16, -0.3]),
    vein(0.016, [0.99, -0.12], [1.5, -0.34], [2.05, -0.68]),
    vein(0.018, [0.92, -0.28], [1.38, -0.72], [1.56, -1.2], [1.48, -1.95]), // into the tail
    vein(0.016, [0.78, -0.23], [1.1, -0.68], [1.32, -1.1]),
    vein(0.016, [0.56, -0.16], [0.8, -0.62], [0.98, -1.02]),
    vein(0.016, [0.06, 0.08], [0.38, -0.36], [0.72, -0.82]),
  ],
  paint(b) {
    const inTail = ([, y]: Point) => y < -1.12;
    b.fill(BASE);
    b.glow([0, 0.1], 1.05, SHADE);
    b.glow([0.98, -0.12], 0.8, BRIGHT);
    b.glow([1.1, -0.1], 0.45, [0.82, 0.3, 0.95], 0.7);
    b.besideVeins(0.1, SHADE, 0.45);
    b.border(0.29, BLACK);
    b.dust(0.24, 0.48, 4600, BLACK, (p) => !inTail(p));
    b.softLine([[1.56, -1.05], [1.55, -1.5], [1.47, -1.95]], 0.5, BLACK, 1.4);
    // Powdery band of loose bright scales, then a crescent in each cell.
    b.dust(0.17, 0.4, 3400, [0.62, 0.42, 1], (p) => !inTail(p));
    b.betweenVeins(0.12, (at, turn) => {
      if (!inTail(at)) b.oval(at, 0.075, 0.032, turn, [0.86, 0.56, 0.9]);
    });
    b.softLine([[1.5, -1.25], [1.52, -1.55], [1.47, -1.86]], 0.05, [0.86, 0.18, 0.3], 1.2);
    // Pale, hairy fold against the body.
    b.softLine([[0.03, 0.12], [0.22, -0.24], [0.46, -0.58], [0.7, -0.84]], 0.24, [0.62, 0.68, 0.35], 0.9);
    // Eyespot: dark ring, warm ring, blue crescent, bright glint.
    const [x, y] = EYESPOT;
    b.dot(EYESPOT, 0.175, BLACK);
    b.dot(EYESPOT, 0.148, [0.86, 0.42, 0.55]);
    b.dot(EYESPOT, 0.108, [0.62, 0.36, 0.8]);
    b.dot(EYESPOT, 0.088, BLACK);
    b.dot([x + 0.012, y + 0.03], 0.056, [0.78, 0.62, 1]);
    b.dot([x + 0.006, y + 0.012], 0.05, BLACK);
    b.dot([x - 0.025, y + 0.036], 0.017, [1, 0.1, 0]);
  },
};

/* ---------- assembly ---------- */

/** Rows and columns per unit of wing space: enough to bend smoothly. */
const MESH_DENSITY = 22;

function wing(plan: WingPlan, hue: number, fringe: number) {
  const { pattern, relief, box, size } = bakeWing(plan, rng);
  const flex = makeFlex(box.max.x);
  const { min } = box;
  /** Arched along the front edge, drooping slightly towards the tip. */
  const lift = (x: number, y: number) => 0.05 * smooth(x / 0.8) * bell(y - 0.35, 0.5) - 0.006 * x * x;
  // v runs outwards and u forwards, so the upper side faces +y.
  const shape = grid(Math.round(size.y * MESH_DENSITY), Math.round(size.x * MESH_DENSITY), (u, v) => {
    const [x, y] = [min.x + v * size.x, min.y + u * size.y];
    return V3(x, lift(x, y), y);
  });
  const { uv } = shape.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));

  let run = 0;
  let pale = true;
  const hairs = fringeRoots(plan).flatMap(({ at, out }): Hair[] => {
    // Pale and dark tufts take turns.
    if (++run > 16) {
      run = 0;
      pale = !pale;
    }
    return [0, 1].map(() => ({
      root: V3(at.x - out.x * 0.012, lift(at.x, at.y), at.y - out.y * 0.012),
      dir: V3(out.x + rr(-0.22, 0.22), rr(-0.18, 0.18), out.y + rr(-0.22, 0.22)),
      out: V3(0, 1, 0),
      length: fringe * rr(0.65, 1.1),
      radius: 0.0042,
      colour: pale ? { hue: hue + 0.12, sat: 0.35, light: 0.72 } : { hue: hue + 0.1, sat: 0.4, light: 0.07 },
    }));
  });
  return { shape, flex, hairs, skin: wingMaterial({ pattern, relief, size, hue, flex }), shadow: wingShadow(pattern, flex) };
}

/** Long soft hair where a wing meets the body. */
const downAlong = (path: Point[], hue: number, count: number): Hair[] => {
  const curve = new THREE.SplineCurve(path.map(([x, y]) => new THREE.Vector2(x, y)));
  return Array.from({ length: count }, () => {
    const t = rnd() ** 1.3;
    const { x, y } = curve.getPoint(t);
    const up = rnd() < 0.6 ? 1 : -1;
    return {
      root: V3(x + rr(-0.03, 0.06), up * 0.004, y + rr(-0.03, 0.03)),
      dir: V3(rr(0.9, 1.3), up * rr(0.12, 0.4), rr(-1.1, -0.6)),
      out: V3(0, up, 0),
      length: (0.12 - 0.06 * t) * rr(0.5, 1.1),
      radius: 0.0021,
      colour: { hue: hue + rr(-0.03, 0.03), sat: 0.55, light: rr(0.34, 0.6) },
    };
  });
};

const fore = wing(FORE, 0.05, 0.06);
const hind = wing(HIND, 0.52, 0.055);
fore.hairs.push(...downAlong([[0.08, 0.05], [0.16, -0.08], [0.4, -0.25]], 0.92, 500));
hind.hairs.push(...downAlong([[0.03, 0.12], [0.2, -0.24], [0.44, -0.56], [0.66, -0.8]], 0.86, 2000));

/** Set these to bend the wings. */
export const flex: Record<'fore' | 'hind', Flex> = { fore: fore.flex, hind: hind.flex };

function hang({ shape, skin, shadow, hairs, flex: bending }: ReturnType<typeof wing>, at: THREE.Vector3) {
  const pivots = sides.map((side) => {
    const pivot = group(side, at);
    const blade = new THREE.Mesh(shape, skin);
    blade.castShadow = blade.receiveShadow = true;
    blade.customDepthMaterial = shadow;
    // Bending carries the wing outside its resting bounds.
    blade.frustumCulled = false;
    pivot.add(blade);
    return pivot;
  });
  addHair(pivots, hairs, { flex: bending, drift: true, curl: 0.12, sway: 0.05, taper: 0.7, segments: 2, rootShade: 0.75, coat: 0.85, thinFrom: 5 });
  return pivots;
}
/** Hinges, right then left. */
export const wingPivots = {
  fore: hang(fore, V3(0.1, 0.24, 0.46)),
  hind: hang(hind, V3(0.09, 0.19, 0.22)),
};
