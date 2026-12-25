/** Where every thread of the web runs. The web hangs in the plane z = 0 with its hub at the origin. */
import type * as THREE from 'three';
import { SIDES, TAU, V3, clamp, lerp, makeRng, wrapAngle } from '../utils';
import { webDisp } from './dynamics';

const { rnd, rr } = makeRng(424242);

export interface Thread {
  from: THREE.Vector3;
  to: THREE.Vector3;
  radius: number;
  /** How far the middle hangs below a straight line. */
  sag?: number;
  /** Number of beads of glue along it. */
  beads?: number;
  /** 0 is ordinary silk, 1 the bright white bands. */
  white?: number;
}

/** Corners of the frame, and where each is tied to the plants. */
export const CORNERS = [
  { at: V3(-3.0, 2.8), tie: V3(-3.3, 3.55) },
  { at: V3(0.3, 3.25), tie: V3(0.2, 4.35) },
  { at: V3(3.1, 2.55), tie: V3(4.45, 2.2) },
  { at: V3(3.55, -1.0), tie: V3(4.42, -0.8) },
  { at: V3(1.7, -3.75), tie: V3(4.8, -3.6) },
  { at: V3(-1.9, -3.65), tie: V3(-5.0, -3.7) },
  { at: V3(-3.6, -0.5), tie: V3(-4.62, -0.9) },
];
const after = <T>(list: readonly T[], i: number) => list[(i + 1) % list.length];

/** Distance from the hub to the frame at an angle. */
function frameAt(angle: number) {
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  const hits = CORNERS.flatMap(({ at: a }, i) => {
    const edge = after(CORNERS, i).at.clone().sub(a);
    const across = dx * edge.y - dy * edge.x;
    const far = (a.x * edge.y - a.y * edge.x) / across;
    const along = (a.x * dy - a.y * dx) / across;
    return far > 0 && along >= 0 && along <= 1 ? [far] : [];
  });
  return Math.min(...hits);
}

const SPOKES = 36;
const spokes = Array.from({ length: SPOKES }, (_, i) => {
  const angle = (i / SPOKES) * TAU + rr(-0.04, 0.04);
  return { angle, length: frameAt(angle) };
});
const polar = (angle: number, r: number) => V3(Math.cos(angle) * r, Math.sin(angle) * r);
/** The hub's mesh ends at the first radius; nothing sticky comes closer than the second. */
const HUB = 0.36;
const FREE = 0.74;
const TURNS = 34;

const frame: Thread[] = CORNERS.flatMap(({ at, tie }, i) => [
  { from: at, to: after(CORNERS, i).at, radius: 0.0062, sag: 0.05 },
  { from: at, to: tie, radius: 0.0075, sag: 0.02 },
  // A second line, laid beside the first, spreads the load.
  { from: at, to: tie.clone().add(V3(rr(-0.12, 0.12), rr(-0.12, 0.12))), radius: 0.0045, sag: 0.03 },
]);
const radii: Thread[] = spokes.map(({ angle, length }) => ({ from: V3(), to: polar(angle, length), radius: 0.0042, sag: 0.012 }));

/** Joins up neighbouring spokes, turn after turn, moving outwards all the time. */
const wind = (turns: number, radiusAt: (spoke: number, turn: number) => number, make: (from: THREE.Vector3, to: THREE.Vector3) => Thread | null) =>
  Array.from({ length: turns * SPOKES }, (_, k) => {
    const i = k % SPOKES;
    const j = (i + 1) % SPOKES;
    return make(polar(spokes[i].angle, radiusAt(i, k / SPOKES)), polar(spokes[j].angle, radiusAt(j, (k + 1) / SPOKES)));
  }).filter((thread) => thread !== null);

const wobble = Array.from({ length: SPOKES * (TURNS + 1) }, () => rr(-0.013, 0.013));
const sticky = wind(
  TURNS,
  (i, turn) => lerp(FREE, spokes[i].length * 0.95, turn / TURNS) + wobble[Math.round(turn * SPOKES)],
  (from, to) => {
    // A few have already been broken by earlier visitors.
    if (rnd() < 0.012) return null;
    const length = from.distanceTo(to);
    return { from, to, radius: 0.0021, sag: 0.045 * Math.abs(to.x - from.x) * rr(0.5, 1.5), beads: Math.round(length / 0.017) };
  },
);
const hub = wind(
  7,
  (_, turn) => 0.05 + turn * ((HUB - 0.05) / 7) + 0.006 * Math.sin(turn * 41),
  (from, to) => ({ from, to, radius: 0.0036 }),
);

/** Four zigzag bands of bright silk, making a cross through the hub. */
const bands: Thread[] = [0.25, 0.75, 1.25, 1.75].flatMap((turn) => {
  const found: Thread[] = [];
  const end = rr(1.1, 1.5);
  let last = polar(turn * Math.PI, HUB + 0.05);
  let side = 1;
  for (let r = HUB + 0.07; r < end; r += rr(0.024, 0.04)) {
    side = -side;
    const at = polar(turn * Math.PI + (side * rr(0.025, 0.045)) / (0.35 + 0.65 * r), r);
    // Each stroke is a loose sheet of finer threads.
    SIDES.forEach((s) => found.push({ from: last.clone().add(V3(0, s * 0.006, 0.003)), to: at.clone().add(V3(0, s * 0.008, 0.003)), radius: rr(0.0022, 0.004), white: 1 }));
    last = at;
  }
  return found;
});

export const THREADS: Thread[] = [...frame, ...radii, ...hub, ...sticky, ...bands];

/** A point on a thread at rest. */
export function alongThread({ from, to, sag = 0 }: Thread, t: number) {
  const p = from.clone().lerp(to, t);
  p.y -= sag * 4 * t * (1 - t);
  return p;
}

export interface Bead {
  at: THREE.Vector3;
  size: number;
}
/** Dew gathers on the sticky threads, and a few larger drops on the spokes. */
export const DEW: Bead[] = [
  ...sticky.flatMap((thread) => {
    const count = Math.round(rr(0, 9) * thread.from.distanceTo(thread.to));
    return Array.from({ length: count }, () => ({ at: alongThread(thread, rr(0.05, 0.95)), size: 0.005 + 0.012 * rnd() ** 3 }));
  }),
  ...radii.flatMap((thread) => Array.from({ length: 3 }, () => ({ at: alongThread(thread, rr(0.28, 0.94)), size: rr(0.012, 0.026) }))),
];

/** The place on the nearest spoke, in the plane of the web. */
export function onSpoke(x: number, y: number, out: THREE.Vector3) {
  const angle = Math.atan2(y, x);
  const away = (spoke: { angle: number }) => Math.abs(wrapAngle(spoke.angle - angle));
  const best = spokes.reduce((a, b) => (away(b) < away(a) ? b : a));
  const r = clamp(Math.hypot(x, y), 0.1, best.length * 0.97);
  return out.set(Math.cos(best.angle) * r, Math.sin(best.angle) * r, 0);
}
/** Moves a point on to the surface of the web as it is now. */
export const onWeb = (p: THREE.Vector3, above = 0) => p.setZ(webDisp(p.x, p.y) + above);
