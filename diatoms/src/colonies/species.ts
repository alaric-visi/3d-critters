/** Shapes of the smaller diatoms. Each builder returns one cell, or one rigid colony, ready to draw. */
import * as THREE from 'three';
import type { Anatomy } from '../bodies';
import { ball, flesh, grid, merge, place, shell, spine, sweep, taper, turn } from '../geometry';
import { BOAT_VALVE, COMB_CELLS, Lace } from '../lace';
import { PIGMENTS, chloroplast } from '../plastids';
import { TAU, V3, around, lerp, makeRng, smooth, times } from '../utils';
import { faceHeight, girdle, valve, type ValveShape } from '../valves';

const rng = makeRng(1729);
const { rnd, rr, pick } = rng;
/** Lace on small shells is this much finer than on the large one. */
const SMALL_TILE = 0.16;
const HALF_TURN = turn(Math.PI, 0, 0);

/* ---------- combining ---------- */

interface Placed {
  part: Anatomy;
  at: THREE.Matrix4;
  hue: number;
}

function shiftHue(g: THREE.BufferGeometry, by: number) {
  const look = g.attributes.aShell;
  for (let i = 0; i < look.count; i++) look.setX(i, look.getX(i) + by);
  return g;
}

/** Fixes several cells together so they are drawn as one. */
export const joined = (cells: Placed[]): Anatomy => ({
  shell: merge(cells.map(({ part, at, hue }) => shiftHue(part.shell.clone().applyMatrix4(at), hue))),
  flesh: merge(cells.map(({ part, at }) => part.flesh.clone().applyMatrix4(at))),
});

/** The same shape at both ends of the vertical. */
const bothEnds = (make: () => THREE.BufferGeometry, height: number) => [
  make().applyMatrix4(place(V3(0, height / 2, 0))),
  make().applyMatrix4(place(V3(0, -height / 2, 0), HALF_TURN)),
];

/* ---------- round cells ---------- */

interface DrumOptions {
  chloroplasts: number;
  /** Extra height at a radius fraction and angle. */
  lift?: (reach: number, angle: number) => number;
  detail?: readonly [number, number];
}

/** Two round valves and a girdle, with chloroplasts against the wall. */
function drum(radius: number, height: number, { chloroplasts, lift, detail = [48, 22] }: DrumOptions) {
  const shape: ValveShape = { radius, dome: radius * 0.12, mantle: height * 0.25 };
  const top = height / 2 + faceHeight(shape, radius * 0.92) - radius * 0.08;
  return {
    shape,
    shell: [
      ...bothEnds(() => valve(shape, Lace.Rosette, detail, lift), height),
      girdle(radius * 0.985, top * 2, detail[0], SMALL_TILE).translate(0, top, 0),
    ],
    flesh: times(chloroplasts, (k) => {
      const at = around((k / chloroplasts) * TAU + rr(-0.2, 0.2), radius * rr(0.35, 0.75), rr(-0.28, 0.28) * height);
      // Built for the large cell, then shrunk to suit this one.
      return chloroplast(0.13, rng).applyMatrix4(place(at, turn(rr(-0.5, 0.5), rnd() * TAU, rr(-0.5, 0.5)), radius * rr(1.5, 2.1)));
    }),
  };
}

const finish = (glass: THREE.BufferGeometry[], living: THREE.BufferGeometry[]): Anatomy => ({ shell: merge(glass), flesh: merge(living) });

/** Free-living round cell with a crown of small spines. */
export function roundCell(radius: number, height: number) {
  const { shape, shell: glass, flesh: living } = drum(radius, height, { chloroplasts: 12, detail: [72, 32] });
  const crown = () =>
    merge(
      times(24, (k) => {
        const angle = (k / 24) * TAU;
        const base = around(angle, radius * 0.95, faceHeight(shape, radius * 0.92) - radius * 0.02);
        return shell(spine(base, base.clone().add(around(angle, radius * 0.1, radius * 0.12)), radius * 0.02), Lace.Spun);
      }),
    );
  return finish([...glass, ...bothEnds(crown, height)], living);
}

/** Skeletonema: small beads held apart by a ring of struts. `spacing` is the distance to the next cell. */
export function beadCell(spacing: number) {
  const radius = 0.16;
  const height = spacing * 0.68;
  const { shell: glass, flesh: living } = drum(radius, height, { chloroplasts: 3, detail: [32, 14] });
  const gap = spacing - height;
  const struts = times(12, (k) => {
    const angle = (k / 12) * TAU;
    const at = (t: number, bow: number) => around(angle, radius * 0.86 + bow, height / 2 - 0.008 + gap * t);
    const path = [at(0, 0), at(0.3, 0.012), at(0.5, 0.016), at(0.7, 0.012), at(1.1, 0)];
    // Thickest halfway, where it joins the strut of the next cell.
    const thickness = (t: number) => 0.005 + 0.004 * Math.exp(-(((t - 0.5) / 0.08) ** 2));
    return shell(sweep(path, thickness, { rings: 8, sides: 5 }), Lace.Spun);
  });
  return finish([...glass, ...struts], living);
}

/** One long hollow spine, with barbs winding up it. */
function seta(points: THREE.Vector3[]) {
  const curve = new THREE.CatmullRomCurve3(points);
  const barbs = times(20, (i) => {
    const t = 0.16 + 0.82 * (i / 20);
    const along = curve.getTangentAt(t);
    const out = V3(0, 1, 0).applyAxisAngle(along, i * 2.4).addScaledVector(along, 0.9).normalize();
    const base = curve.getPointAt(t);
    return spine(base, base.clone().addScaledVector(out, 0.035), 0.0045, 0.001, { rings: 1, sides: 3 });
  });
  return [sweep(points, taper(0.019, 0.005), { rings: 22, sides: 5 }), ...barbs].map((g) => shell(g, Lace.Spun, { hue: -0.2 }));
}

/** Chaetoceros: an oval cell with raised corners and four long spines that cross its neighbours'. */
export function bristleCell(spacing: number) {
  const radius = 0.32;
  const horn = 0.075;
  const height = spacing - horn * 2;
  // Corners rise to meet the next cell, leaving an oval window between them.
  const { shell: glass, flesh: living } = drum(radius, height, {
    chloroplasts: 4,
    lift: (reach, angle) => reach ** 3 * (horn * Math.cos(angle) ** 4 - 0.02) - 0.03 * (1 - reach),
  });
  const setae = [1, -1].flatMap((end) =>
    [1, -1].flatMap((side) =>
      seta([
        V3(side * 0.29, end * (height / 2 + 0.03), 0),
        V3(side * 0.42, end * (height / 2 + 0.1), 0.01),
        V3(side * 0.85, end * 0.27, rr(-0.1, 0.1)),
        V3(side * 1.4, end * 0.16, rr(-0.22, 0.22)),
        V3(side * 1.85, end * -0.04, rr(-0.36, 0.36)),
      ]),
    ),
  );
  const oval = new THREE.Matrix4().makeScale(1, 1, 0.62);
  const cell = finish([...glass, ...setae], living);
  cell.shell.applyMatrix4(oval);
  cell.flesh.applyMatrix4(oval);
  return cell;
}

/* ---------- boat-shaped cells ---------- */

/** Half-width along the length, from 0 to 1. */
type Outline = (along: number) => number;
const boat: Outline = (u) => Math.pow(Math.max(0, 1 - (2 * u - 1) ** 2), 0.55);
const needle: Outline = (u) => Math.pow(Math.max(0, 1 - Math.abs(2 * u - 1) ** 9), 0.5) * (0.82 + 0.18 * (1 - Math.abs(2 * u - 1)));
/** Swollen foot that narrows to a long thin arm. */
const arm: Outline = (u) => Math.sqrt(Math.max(0, 1 - Math.abs(2 * u - 1) ** 14)) * lerp(1, 0.4, smooth((u - 0.12) / 0.2));

/** A long cell along x, with its valves facing up and down. */
export function boatCell(length: number, width: number, outline: Outline = boat): Anatomy {
  const thick = width * 0.32;
  const depth = (u: number) => thick * Math.pow(Math.max(0, 1 - Math.abs(2 * u - 1) ** 4), 0.5);
  const wall = grid(
    44,
    24,
    (u, v) => {
      const flip = v < 0.5 ? 1 : -1;
      const h = v * 2 - (v < 0.5 ? 0 : 1);
      const half = (outline(u) * width) / 2;
      const shoulder = 0.62;
      // Over the gently domed valve, then down the straight side.
      const across = Math.min(h / BOAT_VALVE, 1) * 2 - 1;
      const down = Math.max(0, (h - BOAT_VALVE) / (1 - BOAT_VALVE));
      const y = depth(u) * (h < BOAT_VALVE ? 1 - (1 - shoulder) * Math.abs(across) ** 3 : lerp(shoulder, -shoulder, down));
      return V3((u - 0.5) * length, flip * y, -flip * across * half);
    },
    { uv: (u, v) => [u, v * 2] },
  );
  const plates = [-1, 1].map((side) => {
    const plate = ball(V3(length * 0.33, thick * 0.6, width * 0.1), { rings: 8, sides: 12 }, (n) => 1 + 0.12 * Math.sin(n.x * 9));
    return flesh(plate, pick(PIGMENTS)).translate(0, 0, side * width * 0.27 * outline(0.4));
  });
  const droplets = [-0.27, 0.27].map((x) => {
    const drop = ball(V3(1, 1, 1).multiplyScalar(width * 0.12), { rings: 6, sides: 8 });
    return flesh(drop, new THREE.Color(0.8, 0.42, 0.07)).translate(x * length, 0, 0);
  });
  return { shell: shell(wall, Lace.Boat), flesh: merge([...plates, ...droplets]) };
}

const knob = (at: THREE.Vector3, r: number) =>
  shell(ball(V3(r, r, r), { rings: 8, sides: 10 }), Lace.Spun, { solid: 0.3 }).translate(at.x, at.y, at.z);

/** Asterionellopsis: thin cells joined by their feet into a star. */
export function star(arms: number, hue: number): Anatomy {
  const cell = boatCell(1.1, 0.14, arm);
  const cluster = joined(
    times(arms, (k) => {
      const angle = (k / arms) * TAU;
      const at = new THREE.Matrix4().makeRotationZ(angle).multiply(new THREE.Matrix4().makeTranslation(0.6, 0, 0));
      return { part: cell, at, hue: hue + k * 0.03 };
    }),
  );
  return { shell: merge([cluster.shell, shiftHue(knob(V3(), 0.075), hue)]), flesh: cluster.flesh };
}

/** Thalassionema: rods joined corner to corner. */
export function zigzag(rods: number, hue: number): Anatomy {
  const STEP = 0.62;
  const LEAN = 0.6;
  const cell = boatCell(0.8, 0.1, needle);
  const x = (k: number) => (k - rods / 2) * STEP;
  const lean = (k: number) => (k % 2 ? 1 : -1) * LEAN;
  const cluster = joined(times(rods, (k) => ({ part: cell, at: place(V3(x(k), 0, 0), turn(0, 0, lean(k))), hue: hue + k * 0.04 })));
  const pads = times(rods - 1, (k) => shiftHue(knob(V3(x(k) + STEP / 2, Math.sin(lean(k)) * 0.39, 0), 0.032), hue));
  return { shell: merge([cluster.shell, ...pads]), flesh: cluster.flesh };
}

/* ---------- three-cornered cells ---------- */

/** Triceratium: a rounded triangle of honeycomb with a raised horn at each corner. */
export function triangleCell(radius: number, hue: number): Anatomy {
  const height = radius * 0.3;
  /** 1 at a corner, 0 halfway along a side. */
  const corner = (angle: number) => Math.pow(0.5 + 0.5 * Math.cos(angle * 3), 1.6);
  const reach = (angle: number) => radius * lerp(0.68, 1, corner(angle) ** 0.9);
  const tile = 0.062 * COMB_CELLS * 0.8;
  const faceAt = (t: number, angle: number) => height * (0.5 + 0.12 * (1 - t * t) + 0.12 * corner(angle) * t ** 5);
  const at = (t: number, angle: number) => around(angle, reach(angle) * t, faceAt(t, angle));
  const [SIDES, RINGS] = [96, 18];
  const face = () => {
    const g = grid(SIDES, RINGS, (u, v) => at(Math.max(v, 0.002), u * TAU), { wraps: true });
    const { position, uv } = g.attributes;
    for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / tile, position.getZ(i) / (tile * 0.8660254));
    return shell(g, Lace.Comb);
  };
  const side = shell(
    grid(
      SIDES,
      6,
      (u, v) => {
        const angle = u * TAU;
        const y = faceAt(1, angle);
        return around(angle, reach(angle) * (1 + 0.012 * Math.sin(v * Math.PI)), lerp(y, -y, v));
      },
      { wraps: true, uv: (u, v) => [u * 14, v * 2] },
    ),
    Lace.Girdle,
  );
  const horns = () =>
    merge(
      times(3, (k) => {
        const angle = (k / 3) * TAU;
        const base = at(0.93, angle);
        const tip = base.clone().add(around(angle, radius * 0.06, radius * 0.16));
        return shell(spine(base, tip, radius * 0.075, radius * 0.045, { rings: 8, sides: 10 }), Lace.Spun, { hue: 0.1 });
      }),
    );
  const flip = new THREE.Matrix4().makeRotationX(Math.PI);
  const living = times(11, () => {
    const angle = rnd() * TAU;
    const plastid = chloroplast(0.13, rng);
    const spot = around(angle, reach(angle) * rr(0.15, 0.72), rr(-0.3, 0.3) * height);
    return plastid.applyMatrix4(place(spot, turn(rr(-0.4, 0.4), rnd() * TAU, 0), radius * 1.3));
  });
  return finish([face(), face().applyMatrix4(flip), side, horns(), horns().applyMatrix4(flip)].map((g) => shiftHue(g, hue)), living);
}
