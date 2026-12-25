/** Wings: leathery forewings that overlap down the back, and the pleated hindwings folded beneath them. */
import * as THREE from 'three';
import { grid, group, mesh, paint } from '../geometry';
import { surface } from '../surface';
import { forewingTextures, hindwingTextures, type Vein } from '../textures';
import { V3, bell, lerp, mirrored, ramp, smooth } from '../utils';
import { membrane } from './membrane';
import { COLOURS, body, relief } from './rig';

type Point = readonly [along: number, across: number];
const vein = (root: number, tip: number, ...path: Point[]): Vein => ({ path, width: [root, tip] });
const fan = <T>(count: number, make: (q: number, k: number) => T) => Array.from({ length: count }, (_, k) => make(k / (count - 1), k));

/* ---------- forewings ---------- */

/** The main vein, close behind the front edge. */
const STEM: readonly Point[] = [[0, 0.62], [0.12, 0.76], [0.35, 0.84], [0.62, 0.8], [0.84, 0.68], [0.99, 0.5]];
const stem = new THREE.SplineCurve(STEM.map(([u, v]) => new THREE.Vector2(u, v)));
/** Where the middle veins run out, from the tip round to the back edge. */
const runOut = (q: number): Point => (q < 0.4 ? [0.985, lerp(0.5, 0.2, q / 0.4)] : [lerp(0.95, 0.42, (q - 0.4) / 0.6), 0.025]);

const FOREWING_VEINS = [
  vein(5.5, 2.2, ...STEM),
  vein(3.4, 1.6, [0, 0.7], [0.1, 0.88], [0.24, 0.965]),
  // A comb of branches running out to the front edge.
  ...fan(17, (q, k) => {
    const from = stem.getPoint(0.1 + 0.84 * q);
    const reach = lerp(0.13, 0.05, q);
    const edge = lerp(0.985, 0.62, ramp(0.7, 1, q));
    return vein(2.1, 1.1, [from.x, from.y], [from.x + reach * 0.45, lerp(from.y, edge, 0.4) + 0.012 * (k % 2)], [Math.min(0.995, from.x + reach), edge]);
  }),
  // The middle field, each vein forking once.
  ...fan(11, (q) => {
    const [u, v] = runOut(q);
    const knee: Point = [0.2 + 0.03 * q, lerp(0.7, 0.36, q)];
    const middle: Point = [lerp(knee[0], u, 0.5), lerp(knee[1], v, 0.36)];
    return [
      vein(2.9, 1.3, [0, 0.56 - 0.05 * q], [0.09, lerp(0.64, 0.47, q)], knee, middle, [u, v]),
      vein(1.7, 1, middle, [lerp(middle[0], u, 0.5), lerp(middle[1], v, 0.42) - 0.022], [Math.max(0, u - 0.045), Math.max(0.02, v - 0.03)]),
    ];
  }).flat(),
  // Close, even veins in the lobe nearest the back.
  ...fan(8, (q) => vein(2.4, 1.3, [0, 0.46 - 0.2 * q], [lerp(0.16, 0.05, q), lerp(0.33, 0.16, q)], [lerp(0.345, 0.09, q), 0.03])),
];
/** The curved fold that sets that lobe apart. */
const FURROW = [vein(6, 4, [0, 0.5], [0.13, 0.43], [0.28, 0.26], [0.385, 0.02])];

const FOREWING = {
  length: 2.78,
  /** Clears the path of the thighs, which rise steeply just outside it. */
  outer: 0.63,
  /** How far each wing crosses the middle of the back. */
  cross: 0.13,
  curve: 1.3,
  /** Reaches forward of the hinge, under the shield. */
  tuck: 0.16,
};
/** From the hinge along -Z, in body units about the hinge. The left wing lies on top. */
function forewing(s: number) {
  const { length, outer, cross, curve, tuck } = FOREWING;
  const lift = s < 0 ? 0.02 : 0;
  const g = grid(110, 44, (u, v) => {
    const z = tuck - u * (length + tuck);
    const t = Math.max(0, -z / length);
    const round = t > 0.72 ? Math.sqrt(Math.max(0, 1 - ((t - 0.72) / 0.28) ** 2)) : 1;
    const inner = -cross * ramp(-0.05, 0.25, t);
    const edge = outer * lerp(0.82, 1, ramp(0, 0.3, u)) + 0.03 * bell(t - 0.45, 0.3);
    const middle = 0.2;
    const x = lerp(lerp(middle, inner, round), lerp(middle, edge, round ** 0.85), v);
    // Rolls down along the front edge.
    const roll = 0.028 * ramp(0.86, 1, v) * round;
    const sag = -(curve - Math.sqrt(curve * curve - x * x));
    const swell = -0.055 * (1 - ramp(0, 0.2, u)) - 0.15 * t * t + 0.012 * Math.sin(Math.PI * t);
    return V3(s * x - s * 0.02, sag + swell - roll + lift, z);
  });
  // Wing space runs evenly across, so veins meet the edge instead of bunching at the tip.
  const { position, uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (s * position.getX(i) + 0.02 + cross) / (outer + 0.05 + cross));
  if (s > 0) flip(g);
  paint(g, ({ x, z }) => {
    const t = -z / length;
    const across = (s * x + cross) / (outer + cross);
    return {
      ...COLOURS.tegmen,
      hue: COLOURS.tegmen.hue + 0.05 * (across - 0.5),
      light: COLOURS.tegmen.light * lerp(0.62, 1, ramp(-0.05, 0.2, t)) * (1 + 0.22 * ramp(0.8, 1, across)) * (1 - 0.3 * bell(across - 0.03, 0.03)),
      coat: 0.75,
      relief: 0.35,
    };
  });
  return g;
}
/** Turns a surface to face the other way. */
function flip(g: THREE.BufferGeometry) {
  const index = g.index!;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, a);
  }
  g.computeVertexNormals();
}

const tegmen = forewingTextures(FOREWING_VEINS, FURROW);
const leather = surface({ pattern: tegmen.pattern, patternRelief: tegmen.relief, relief, side: THREE.DoubleSide });

/* ---------- hindwings ---------- */

const PLEATS = 11;
const HINDWING_VEINS = [
  vein(9, 3, [0, 0.03], [0.5, 0.02], [0.97, 0.12]),
  // One vein along every fold, spreading from the hinge.
  ...fan(PLEATS * 2 + 1, (q) => vein(5, 2, [0, 0.02 + 0.1 * q], [0.12, 0.05 + 0.32 * q], [0.42, 0.06 + 0.72 * q], [0.96 - 0.5 * q * q, Math.min(0.99, 0.12 + 0.9 * q)])),
  // Rungs between them.
  ...fan(9, (q) => vein(2.4, 2.4, [0.2 + 0.68 * q, 0.03], [0.19 + 0.62 * q, 0.35], [0.16 + 0.48 * q, 0.66], [0.12 + 0.36 * q, 0.95])),
];
const HINDWING = { length: 2.24, width: 1.45 };
const hindwing = (s: number) =>
  grid(60, 110, (t, q) => {
    const reach = HINDWING.width * Math.max(0, Math.sin(Math.PI * t)) ** 0.55 * (1 - 0.35 * t) + 0.004;
    // The pleats flatten where the wing narrows.
    const fold = 0.035 * Math.sin(q * Math.PI * PLEATS) * q * smooth(t * 5) * smooth(reach / 0.6);
    return V3(s * reach * q, fold, -t * HINDWING.length);
  });
const clear = membrane(hindwingTextures(HINDWING_VEINS));

/* ---------- assembly ---------- */

const HINGE = V3(0.02, 0.29, 0.42);
/** Right then left. `tp` turns the forewing and `hp` the hindwing. */
export const wings = [1, -1].map((s) => {
  const hp = group(body, V3(s * (HINGE.x + 0.01), HINGE.y - 0.04, HINGE.z));
  hp.visible = false;
  const blade = mesh(hindwing(s), clear, hp);
  blade.castShadow = false;
  blade.renderOrder = 5;
  const tp = group(body, mirrored(s, HINGE));
  mesh(forewing(s), leather, tp);
  return { tp, hp, s };
});
