/** Thorax and abdomen, with the banded pile that covers them. */
import * as THREE from 'three';
import { Part, ball, capped, grid, group, rod } from '../geometry';
import { addHair, type Hair } from '../hair';
import { GOLD, SIDES, TAU, V3, clamp, lerp, makeRng, mix, onSphere, ramp, rgb, shade, type Rgb } from '../utils';
import { CLAW, abdomen, body, shell } from './rig';

const { rnd, rr } = makeRng(1357);

const YELLOW = rgb(0xeb9c10);
const PALE = rgb(0xf0c468);
const DARK = rgb(0x1a130d);
const RUST = rgb(0x3d2716);
const WHITE = rgb(0xb9ae98);

/** No two hairs match: yellow fades to straw, black to rust. */
function hairColour(base: Rgb): Rgb {
  const t = rnd() ** 3;
  const other = base === YELLOW ? PALE : base === DARK ? RUST : YELLOW;
  const most = base === WHITE ? 0.3 : 0.75;
  return mix(base, other, t * most);
}
/** Neighbouring hairs lean together, which gathers the coat into soft tufts. */
const tuft = (p: THREE.Vector3) =>
  V3(Math.sin(p.z * 31 + p.y * 17), Math.sin(p.x * 27 + p.z * 13), Math.sin(p.y * 29 + p.x * 19)).multiplyScalar(0.2);
const fuzz = (amount: number) => V3(rr(-amount, amount), rr(-amount, amount), rr(-amount, amount));

const PILE = { curl: 0.24, rootShade: 0.22, coat: 0.78, shine: 0.16, sway: 0.1, thinFrom: 1.6 };

/* ---------- thorax ---------- */

const THORAX = { at: V3(0, 0.04, 0.66), r: V3(0.41, 0.39, 0.43) };
/** Yellow collar and hind fringe around a dark disc, pale underneath. */
function thoraxBand({ y, z }: THREE.Vector3) {
  const edge = rr(-0.035, 0.035);
  if (z + edge > 0.9 || z + edge < 0.33) return YELLOW;
  return y + edge < -0.16 ? YELLOW : DARK;
}
{
  const { at, r } = THORAX;
  const part = new Part({ colour: shade(DARK, 0.7), coat: 0, rough: 0.9, open: 0.5 });
  part.add(ball(r.x * 0.98, r.y * 0.98, r.z * 0.98, 24, 32), {}, at);
  // Waist, and the small shields over the wing roots.
  part.add(ball(0.13, 0.13, 0.12), {}, V3(0, 0.02, 0.22));
  SIDES.forEach((s) => part.add(ball(0.05, 0.035, 0.065), { colour: 0x3a2412, coat: 1, rough: 0.35, open: 1 }, V3(s * 0.31, 0.3, 0.8)));
  part.build(body, shell);

  const hairs: Hair[] = [];
  const count = 34000;
  for (let i = 0; i < count; i++) {
    // A spiral spreads hairs evenly; the jitter hides its pattern.
    const h = 1 - (2 * (i + rnd())) / count;
    const a = i * GOLD + rr(-0.05, 0.05);
    const unit = onSphere(h, a);
    const root = unit.clone().multiply(r).add(at);
    const out = unit.clone().divide(r).normalize();
    const guard = rnd() < 0.2;
    const dir = out.clone().add(tuft(root)).add(fuzz(0.16)).add(V3(0, 0.08, -0.38 * (1 - Math.abs(out.z))));
    // Short on the face side and belly, deepest over the back.
    const depth = lerp(0.62, 1, ramp(-0.7, 0.5, unit.y)) * (guard ? rr(1, 1.3) : rr(0.6, 1));
    hairs.push({ root, dir, out, length: 0.165 * depth, radius: guard ? 0.0027 : 0.0032, colour: hairColour(thoraxBand(root)) });
  }
  addHair(body, hairs, PILE);
}

/* ---------- abdomen ---------- */

/** From the waist to the tip, in the abdomen's own space. */
const FRONT = 0.1;
const BACK = -1.46;
const FLATTEN = 0.86;
/** An egg, widest nearer the front. */
const girth = (z: number) => {
  const t = clamp((FRONT - z) / (FRONT - BACK), 0, 1) ** 0.76;
  return 0.505 * (1 - Math.abs(2 * t - 1) ** 2.2) ** 0.56;
};
/** The tip curls under. */
const spine = (z: number) => -0.03 - 0.12 * ramp(-0.5, BACK, z);
const onAbdomen = (z: number, angle: number, lift = 0) => {
  const r = girth(z) + lift;
  return V3(Math.cos(angle) * r, spine(z) + Math.sin(angle) * r * FLATTEN, z);
};
function outward(z: number, angle: number) {
  const e = 0.01;
  const along = onAbdomen(z - e, angle).sub(onAbdomen(z + e, angle));
  const around = onAbdomen(z, angle + e).sub(onAbdomen(z, angle - e));
  return around.cross(along).normalize().negate();
}

/** Each plate pivots at `z` when the abdomen pumps, and carries one colour band. */
const PLATES = [
  { z: 0, end: -0.1, colour: YELLOW },
  { z: -0.24, end: -0.42, colour: DARK },
  { z: -0.52, end: -0.62, colour: YELLOW },
  { z: -0.8, end: -0.86, colour: DARK },
  { z: -1.05, end: -1.11, colour: WHITE },
  { z: -1.26, end: -1.31, colour: WHITE },
  { z: -1.42, end: BACK, colour: WHITE },
];
const ABDOMEN_HAIRS = 42000;
const girths = PLATES.map(({ end }, i) => {
  const start = i ? PLATES[i - 1].end : FRONT;
  return { start, area: (start - end) * girth((start + end) / 2) };
});
const totalArea = girths.reduce((sum, { area }) => sum + area, 0);

/** Overlapping plates: each tucks its front edge under the one before. */
export const tergites = PLATES.map(({ z: pivot, end, colour }, i) => {
  const { start, area } = girths[i];
  const plate = group(abdomen, V3(0, -0.012 * i, pivot));
  const home = plate.position.clone().negate();
  const last = i === PLATES.length - 1;
  const tuckedStart = start + (i ? 0.05 : 0);
  const skin = grid(
    14,
    44,
    (u, v) => {
      const z = lerp(tuckedStart, end - (last ? 0 : 0.012), u);
      const lift = -0.03 * ramp(0.3, 0, u) + (last ? 0 : 0.006 - 0.03 * ramp(0.93, 1, u));
      return onAbdomen(z, v * TAU, Math.max(lift, -girth(z))).add(home);
    },
    { closed: true },
  );
  new Part({ coat: 0.5, rough: 0.5, colour: shade(colour, colour === DARK ? 0.8 : 0.3), open: 0.6 }).add(skin).build(plate, shell);

  const hairs: Hair[] = [];
  const count = Math.round((ABDOMEN_HAIRS * area) / totalArea);
  for (let k = 0; k < count; k++) {
    const u = rnd();
    const z = lerp(start, end, u);
    const angle = rnd() * TAU;
    const out = outward(z, angle);
    const root = onAbdomen(z, angle, -0.004);
    const under = ramp(0.2, -0.9, Math.sin(angle));
    // Combed back; the fringe along each hind edge lies flatter and hides the joint.
    const dir = out.clone().multiplyScalar(lerp(0.75, 0.5, u)).add(V3(0, 0, -0.62)).add(tuft(root)).add(fuzz(0.17));
    const length = 0.12 * rr(0.65, 1.15) * lerp(0.95, 1.2, u) * lerp(1, 0.7, under) * lerp(1, 0.75, ramp(-1.1, BACK, z));
    const nearEdge = Math.min(u, 1 - u) < 0.06 && rnd() < 0.3;
    const neighbour = PLATES[clamp(i + (u < 0.5 ? -1 : 1), 0, PLATES.length - 1)].colour;
    hairs.push({ root: root.add(home), dir, out, length, radius: 0.0031, colour: hairColour(nearEdge ? neighbour : colour) });
  }
  addHair(plate, hairs, PILE);
  return plate;
});

// Sting tip
new Part({ colour: CLAW, coat: 1, rough: 0.3 })
  .add(rod(0.13, capped((u) => 0.022 * (1 - u) + 0.002, 0.05, 0.02), { rings: 8, sides: 10 }).rotateX(Math.PI - 0.25))
  .build(abdomen, shell)
  .position.set(0, spine(BACK) - 0.05, BACK + 0.05);
