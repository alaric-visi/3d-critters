/** Wings: narrow leathery forewings that roof the back, and the pleated hindwings folded beneath them. */
import * as THREE from 'three';
import { grid, group, mesh, paint } from '../geometry';
import { surface } from '../surface';
import { forewingTextures, hindwingTextures, type Spot, type Vein } from '../textures';
import { SIDES, V3, bell, clamp, lerp, makeRng, mirrored, ramp } from '../utils';
import { PLEATS, fan, membrane, membraneShadow } from './membrane';
import { COLOURS, body, relief } from './rig';

const { rnd, rr } = makeRng(2718);
type Point = readonly [along: number, across: number];
const vein = (root: number, tip: number, ...path: Point[]): Vein => ({ path, width: [root, tip] });
const spread = <T>(count: number, make: (q: number, k: number) => T) => Array.from({ length: count }, (_, k) => make(k / (count - 1), k));

/** Where the wings are jointed to the thorax, on the right side. */
const HINGE = { fore: V3(0.05, 0.352, 0.62), hind: V3(0.07, 0.32, 0.42) };

/* ---------- forewings ---------- */

/** Wing space runs from the hinge to the tip, and from the edge on the back (0) to the lower, leading edge (1). */
const FOREWING_VEINS = [
  // Three stout veins along the front, close together.
  vein(5, 2.4, [0, 0.62], [0.15, 0.78], [0.5, 0.83], [0.8, 0.79], [0.985, 0.6]),
  vein(4.6, 2.2, [0, 0.58], [0.15, 0.71], [0.5, 0.76], [0.8, 0.7], [0.99, 0.5]),
  vein(3.4, 1.8, [0, 0.67], [0.12, 0.88], [0.4, 0.95], [0.72, 0.965]),
  // Branches out to the front edge.
  ...spread(20, (q) => {
    const from = 0.14 + 0.72 * q;
    return vein(1.9, 1.1, [from, 0.82 - 0.03 * bell(q - 1, 0.3)], [from + 0.03, 0.9], [from + 0.055, lerp(0.985, 0.88, ramp(0.7, 1, q))]);
  }),
  // The long middle veins, each forking towards the tip.
  ...spread(7, (q) => {
    const root: Point = [0, 0.55 - 0.07 * q];
    const mid: Point = [0.5 - 0.1 * q, lerp(0.68, 0.24, q)];
    const tip: Point = [lerp(0.985, 0.84, q * q), lerp(0.46, 0.05, q)];
    const fork: Point = [lerp(mid[0], tip[0], 0.45), lerp(mid[1], tip[1], 0.45)];
    return [
      vein(3.1, 1.4, root, [0.16, lerp(0.64, 0.36, q)], mid, fork, tip),
      vein(2, 1.1, fork, [lerp(fork[0], tip[0], 0.55), lerp(fork[1], tip[1], 0.5) - 0.03], [tip[0] - 0.035, Math.max(0.03, tip[1] - 0.055)]),
    ];
  }).flat(),
  // Straight veins in the lobe on the back.
  ...spread(4, (q) => vein(2.6, 1.5, [0, 0.46 - 0.24 * q], [0.2, lerp(0.29, 0.1, q)], [lerp(0.66, 0.36, q), 0.03])),
];
/** Dark blots in loose rows, larger towards the tip. */
const FOREWING_SPOTS: Spot[] = Array.from({ length: 74 }, () => {
  const along = lerp(0.12, 0.97, rnd() ** 0.8);
  return { at: [along, rr(0.1, 0.93)], size: lerp(0.006, 0.017, along) * rr(0.6, 1.25), turn: rr(-0.5, 0.5) };
});

const FOREWING = { length: 2.78, chord: 0.62 };
/** Width of the wing at a fraction of its length. Both edges close on a point a little above the middle. */
const planform = (u: number) => {
  const tip = (u > 0.72 ? Math.sqrt(Math.max(0, 1 - ((u - 0.72) / 0.28) ** 2.2)) : 1) * lerp(1, 0.9, ramp(0.3, 0.8, u));
  const root = lerp(0.42, 1, ramp(0, 0.24, u));
  const centre = lerp(0.42, 0.5, ramp(0, 0.24, u));
  return [clamp(centre - 0.5 * root * tip, 0, 1), clamp(centre + 0.5 * root * tip, 0, 1)] as const;
};

type WingShape = (u: number, across: number) => THREE.Vector3;
/** At rest: flat over the back, turning down over the shoulder, then straight down the side. */
const folded: WingShape = (u, across) => {
  const top = lerp(0.17, 0.09, ramp(0, 0.9, u));
  const bend = lerp(0.105, 0.085, u);
  const full = lerp(1.32, 1.42, u);
  const along = across * FOREWING.chord - 0.045;
  const slope = 0.16;
  // The wings close towards the tail until one lies over the other, sharing the same slope.
  const lap = 0.1 * ramp(0.05, 0.7, u);
  let x = Math.min(along, top) - lap;
  let y = -slope * Math.abs(x + HINGE.fore.x);
  if (along > top) {
    const angle = clamp((along - top) / bend, 0, full);
    const down = Math.max(0, along - top - bend * full);
    x += bend * Math.sin(angle) + down * Math.cos(full);
    y -= bend * (1 - Math.cos(angle)) + down * Math.sin(full);
  }
  // Follows the back down towards the tail.
  return V3(x, y - 0.1 * u * u - 0.05 * u, -u * FOREWING.length);
};
/** In flight: almost flat, with a little camber. */
const spreadOut: WingShape = (u, across) => V3(across * FOREWING.chord, 0.05 * Math.sin(Math.PI * across) - 0.03 * u * u, -u * FOREWING.length);
/** Spread, with the tip bent up. */
const bent: WingShape = (u, across) => spreadOut(u, across).add(V3(0, 0.62 * u * u * u + 0.12 * u * u * (0.5 - across), 0));

const blade = (shape: WingShape) =>
  grid(110, 36, (u, v) => {
    const [inner, outer] = planform(u);
    return shape(u, lerp(inner, outer, v));
  });
/** What to add to the folded wing to spread it, then to bend it. */
function difference(to: THREE.BufferGeometry, from: THREE.BufferGeometry, name: 'position' | 'normal') {
  const [a, b] = [to, from].map((g) => g.attributes[name].array as Float32Array);
  return new THREE.BufferAttribute(a.map((x, i) => x - b[i]), 3);
}
function forewing() {
  const [rest, open, flexed] = [folded, spreadOut, bent].map(blade);
  rest.morphTargetsRelative = true;
  rest.morphAttributes = {
    position: [difference(open, rest, 'position'), difference(flexed, open, 'position')],
    normal: [difference(open, rest, 'normal'), difference(flexed, open, 'normal')],
  };
  // Wing space runs evenly across, so veins meet the edge instead of bunching at the tip.
  const { uv } = rest.attributes;
  for (let i = 0; i < uv.count; i++) {
    const [inner, outer] = planform(uv.getX(i));
    uv.setY(i, lerp(inner, outer, uv.getY(i)));
  }
  return paint(rest, (_p, _n, { x: along, y: across }) => ({
    ...COLOURS.tegmen,
    hue: COLOURS.tegmen.hue + 0.06 * (across - 0.5),
    light: COLOURS.tegmen.light * lerp(0.7, 1, ramp(0, 0.2, along)) * (1 + 0.3 * bell(across - 0.12, 0.1)),
    coat: 0.6,
    rough: 0.4,
    relief: 0.3,
  }));
}
const tegmen = forewingTextures(FOREWING_VEINS, FOREWING_SPOTS);
const leather = surface({ pattern: tegmen.pattern, patternRelief: tegmen.relief, relief, side: THREE.DoubleSide, morphing: true });

/* ---------- hindwings ---------- */

/** Fan space runs from the front edge round to the body, and from the hinge outwards. */
const HINDWING_VEINS = [
  vein(7, 4, [0.012, 0], [0.012, 0.5], [0.012, 0.98]),
  vein(6, 3, [0.05, 0], [0.05, 0.5], [0.05, 0.98]),
  // One vein along every fold, and a finer one between.
  ...spread(PLEATS * 2 + 1, (q, k) => vein(k % 2 ? 2.2 : 3.6, k % 2 ? 1.4 : 2, [clamp(q, 0.004, 0.996), 0], [clamp(q, 0.004, 0.996), 0.985])),
];

/** The shape is made in the shader; the grid only carries uv. */
const sheet = new THREE.PlaneGeometry(1, 1, PLEATS * 8, 18);
const clear = membrane(hindwingTextures(HINDWING_VEINS));
const paleShadow = membraneShadow();

/* ---------- assembly ---------- */

const shape = forewing();
/**
 * `stroke` beats about the length of the body and `sweep` opens a forewing sideways; the hindwings unfold in their shader.
 * The left wing is the right one mirrored, so both turn it the same way.
 */
export const wings = SIDES.map((s) => {
  const jointed = (at: THREE.Vector3) => {
    const mirror = group(body, mirrored(s, at));
    mirror.scale.x = s;
    return group(mirror);
  };
  const stroke = jointed(HINGE.fore);
  const sweep = group(stroke);
  // The left wing lies on top.
  const front = mesh(shape, leather, sweep);
  front.position.y = s < 0 ? 0.012 : 0;
  front.frustumCulled = false;
  const hind = { stroke: jointed(HINGE.hind) };
  const back = mesh(sheet, clear, hind.stroke);
  back.customDepthMaterial = paleShadow;
  back.receiveShadow = false;
  back.renderOrder = 5;
  back.frustumCulled = false;
  return { fore: { stroke, sweep, front }, hind };
});
export { fan };
