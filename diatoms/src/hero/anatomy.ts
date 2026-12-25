/** Shapes of the large round diatom: ribbed valves, girdle, and the living cell inside. */
import type * as THREE from 'three';
import { ball, flesh, handOver, merge, place, shell, spine, sweep, taper, turn, upright } from '../geometry';
import { Lace, SECTORS } from '../lace';
import { chloroplast } from '../plastids';
import { TAU, V3, around, linear, makeRng, ramp, times } from '../utils';
import { faceHeight, girdle, valve, type ValveShape } from '../valves';

const rng = makeRng(2718);
const { rnd, rr } = rng;

export const RADIUS = 1.7;
/** Half the distance between the two valves of a resting cell. */
export const HALF = 0.46;
const VALVE: ValveShape = { radius: RADIUS, dome: 0.22, mantle: 0.24 };
/** Where the girdle starts, measured from the middle of the cell. */
export const GIRDLE_TOP = HALF + faceHeight(VALVE, RADIUS * 0.92) - 0.08 * RADIUS;

/** Each sector swells between its ribs, and every other one stands a little higher. */
function pillow(reach: number, angle: number) {
  const turnOfSector = (angle / TAU) * SECTORS.hero;
  const across = turnOfSector - Math.floor(turnOfSector);
  const raised = Math.sin(Math.PI * across) * (Math.floor(turnOfSector) % 2 ? 0.02 : 0.008);
  return raised * ramp(0.12, 0.4, reach) * ramp(0.86, 0.78, reach);
}

const onFace = (angle: number, r: number, lift = 0) => around(angle, r, faceHeight(VALVE, r) + lift);

function ribs() {
  const points = (angle: number) => times(9, (i) => onFace(angle, RADIUS * (0.075 + 0.775 * (i / 8)), 0.012));
  return times(SECTORS.hero, (k) => shell(sweep(points((k / SECTORS.hero) * TAU), (t) => 0.021 - 0.011 * t, { rings: 14, sides: 6 }), Lace.Spun));
}

/** Hollow spines around the rim; every other one is longer and forks at its tip. */
function rimSpines() {
  return times(SECTORS.hero * 2, (k) => {
    const angle = ((k + 0.5) / (SECTORS.hero * 2)) * TAU;
    const out = V3(Math.cos(angle), 0.9, Math.sin(angle)).normalize();
    const side = V3(-Math.sin(angle), 0, Math.cos(angle));
    const base = around(angle, RADIUS * 0.965, faceHeight(VALVE, RADIUS * 0.92) - 0.025);
    const forked = k % 2 === 0;
    const tip = base.clone().addScaledVector(out, forked ? 0.13 : 0.08);
    const prong = (lean: number) =>
      spine(tip, tip.clone().addScaledVector(out, 0.05).addScaledVector(side, lean), 0.008, 0.002, { rings: 3, sides: 4 });
    const prongs = forked ? [-0.035, 0.035].map(prong) : [];
    return [ball(V3(0.026, 0.026, 0.026), { rings: 5, sides: 7 }).applyMatrix4(place(base)), spine(base, tip, 0.017, 0.008), ...prongs];
  })
    .flat()
    .map((g) => shell(g, Lace.Spun));
}

/** A ring with knobs around the clear middle of the valve. */
function rosette() {
  const r = RADIUS * 0.075;
  const loop = sweep(times(25, (i) => onFace((i / 24) * TAU, r, 0.012)), () => 0.02, { rings: 48, sides: 8 });
  const knobs = times(8, (k) => ball(V3(0.017, 0.013, 0.017), { rings: 5, sides: 7 }).applyMatrix4(place(onFace((k / 8) * TAU, r * 0.52, 0.008))));
  return [loop, ...knobs].map((g) => shell(g, Lace.Spun));
}

export const valveShell = handOver(merge([valve(VALVE, Lace.Hero, [SECTORS.hero * 8, 52], pillow), ...ribs(), ...rimSpines(), ...rosette()]));
/** Length 1, to be stretched as the cell grows. The upper one slides over the lower. */
export const upperGirdle = handOver(girdle(RADIUS * 0.985, 1, 144));
export const lowerGirdle = handOver(girdle(RADIUS * 0.955, 1, 144));

/* ---------- the living cell ---------- */

const SAP = linear(0x8fa07a);
const OIL = linear(0xe8a83a);

/** Where each chloroplast sits: under both valves and around the girdle, spread evenly. */
function chloroplastPlaces() {
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const underValves = [1, -1].flatMap((side) =>
    times(44, (i) => {
      const r = RADIUS * (0.2 + 0.58 * Math.sqrt((i + 0.5) / 44));
      const at = around(i * GOLDEN + side + rr(-0.05, 0.05), r, side * (HALF * 0.55 + 0.08 + rr(-0.03, 0.05)));
      return { at, rotation: turn(rr(-0.15, 0.15), rnd() * TAU, rr(-0.15, 0.15)) };
    }),
  );
  const aroundGirdle = times(38, (i) => {
    const angle = i * GOLDEN;
    const at = around(angle, RADIUS * 0.86, rr(-0.28, 0.28));
    return { at, rotation: upright(around(angle, 1)).multiply(turn(0, rnd() * TAU, 0)) };
  });
  return [...underValves, ...aroundGirdle];
}

/** Threads of sap from the nucleus to the wall, some of them branching, with droplets caught along them. */
function sapStrands() {
  return times(16, (k) => {
    const angle = (k / 16) * TAU + rr(-0.12, 0.12);
    const [lift, bend] = [rr(-0.2, 0.2), rr(-0.18, 0.18)];
    const points = [V3(), around(angle, 0.5, lift * 0.3), around(angle + bend, 1, lift), around(angle + bend * 0.4, 1.45, lift * 1.3)];
    const branch = [points[1], around(angle - bend * 1.6, 0.95, -lift), around(angle - bend * 2.2, 1.4, -lift * 1.4)];
    const beads = times(3, () => {
      const bead = ball(V3(1, 0.8, 1).multiplyScalar(rr(0.014, 0.03)), { rings: 5, sides: 7 });
      return flesh(bead, OIL).applyMatrix4(place(points[1].clone().lerp(points[2], rnd())));
    });
    return [
      flesh(sweep(points, taper(0.016, 0.005), { rings: 14, sides: 5 }), SAP),
      flesh(sweep(branch, taper(0.009, 0.004), { rings: 10, sides: 4 }), SAP),
      ...beads,
    ];
  }).flat();
}

function oilDroplet() {
  const drop = ball(V3(1, 1, 1).multiplyScalar(rr(0.02, 0.05)), { rings: 8, sides: 10 });
  return flesh(drop, OIL).applyMatrix4(place(around(rnd() * TAU, rr(0.4, 1.3), rr(-0.2, 0.2))));
}

const places = chloroplastPlaces();
/** Oxygen bubbles start here. */
export const chloroplastPoints: readonly THREE.Vector3[] = places.map(({ at }) => at);
export const cellContents = handOver(merge([
  ...places.map(({ at, rotation }) => chloroplast(rr(0.08, 0.17), rng).applyMatrix4(place(at, rotation))),
  ...sapStrands(),
  ...times(16, oilDroplet),
]));

export const nucleusShape = ball(V3(1, 0.82, 1), { rings: 24, sides: 32 }, (n) => 1 + 0.03 * Math.sin(n.x * 7 + n.y * 5) * Math.sin(n.z * 6));
/** Coiled threads and a dense core, seen through the nucleus. */
export const nucleusCore = merge([
  flesh(ball(V3(0.32, 0.3, 0.32)), linear(0x8a5a96)).applyMatrix4(place(V3(0.22, 0.16, 0.05))),
  ...times(16, () => {
    const start = V3(rr(-0.5, 0.5), rr(-0.4, 0.4), rr(-0.5, 0.5));
    const points = times(4, (i) => start.clone().add(V3(rr(-0.2, 0.2), rr(-0.2, 0.2), rr(-0.2, 0.2)).multiplyScalar(i ? 1 : 0)));
    return flesh(sweep(points, () => 0.045, { rings: 10, sides: 5 }), linear(0x7d86b0));
  }),
]);
