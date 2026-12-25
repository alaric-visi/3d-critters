/** The brood clump: silk cocoons on a bed of wax, some already hatched and reused as pollen cups. */
import * as THREE from 'three';
import { Part, ball, ellipsoid, grid, reshape } from '../geometry';
import { addHair, type Hair } from '../hair';
import { surface } from '../surface';
import { silkRelief, waxRelief } from '../textures';
import { SIDES, TAU, V3, clamp, lerp, makeRng, mix, ramp, rgb, shade } from '../utils';
import { nest } from './rig';

const { rnd, rr, dir, pick } = makeRng(4444);

export const wax = surface({ relief: { texture: waxRelief(), scale: 1.5, strength: 1 } });
const silk = surface({ relief: { texture: silkRelief(), scale: 1.5, strength: 0.85 } });

const SIZE = { x: 0.42, y: 0.56 };
interface Cocoon {
  at: THREE.Vector3;
  tilt: THREE.Euler;
  /** Hatched: the cap is chewed off and pollen stored inside. */
  open: boolean;
  tone: number;
}
const ring = (count: number, r: number, y: number, lean: number, hatched: number[] = []): Cocoon[] =>
  Array.from({ length: count }, (_, i) => {
    const a = (i / count) * TAU + rr(-0.1, 0.1);
    return {
      at: V3(Math.cos(a) * r, y + rr(-0.04, 0.04), Math.sin(a) * r),
      tilt: new THREE.Euler(Math.sin(a) * lean, 0, -Math.cos(a) * lean),
      open: hatched.includes(i),
      tone: rnd(),
    };
  });
/** The top one sits where the bee's belly rests. */
const cocoons: Cocoon[] = [
  ...ring(7, 0.85, 0.68, 0.35, [2, 5]),
  ...ring(4, 0.42, 1.18, 0.2),
  { at: V3(0, 1.4, 0), tilt: new THREE.Euler(), open: false, tone: 0.6 },
];

const wobble = (x: number, y: number, z: number) =>
  1 + 0.035 * Math.sin(x * 6 + y * 4) * Math.cos(z * 5) + 0.014 * Math.sin(x * 13 + z * 11) * Math.sin(y * 12);

/** Closed: an egg. Open: a cup with a ragged rim and an inner wall. */
function cocoonShape({ open, tone }: Cocoon) {
  const seed = tone * 20;
  const at = (theta: number, phi: number, size: number) => {
    const [x, y, z] = [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)];
    const s = size * wobble(x + seed, y, z);
    return V3(x * SIZE.x * s, y * SIZE.y * s, z * SIZE.x * s);
  };
  if (!open) return grid(26, 34, (u, v) => at(u * Math.PI, -v * TAU, 1), { closed: true });
  const RIM = 0.3;
  return grid(
    32,
    34,
    (u, v) => {
      const phi = -v * TAU;
      const lip = 0.78 + 0.05 * Math.sin(phi * 5 + seed) + 0.035 * Math.sin(phi * 11);
      const inner = u < RIM;
      return at(inner ? lerp(1.9, lip, u / RIM) : lerp(lip, Math.PI, (u - RIM) / (1 - RIM)), phi, inner ? lerp(0.86, 0.96, (u / RIM) ** 3) : 1);
    },
    { closed: true },
  );
}

const forms = cocoons.map(({ at }) => ellipsoid(at.x, at.y, at.z, SIZE.x, SIZE.y, SIZE.x));
/** Shade from neighbours: sample a little way out and see how close the next cocoon is. */
function openness(p: THREE.Vector3, n: THREE.Vector3, self: number) {
  const reach = 0.13;
  const out = p.clone().addScaledVector(n, reach);
  const shaded = forms.reduce((open, form, i) => (i === self ? open : open * lerp(0.4, 1, clamp(form(out) / reach, 0, 1))), 1);
  return shaded * lerp(0.45, 1, ramp(0.15, 0.7, p.y));
}

const STAINED = rgb(0x5e3612);
const PALE_SILK = rgb(0xa98350);
const GOLD_SILK = rgb(0x8a5f2a);
const LOOSE_SILK = rgb(0xc9ad7c);
const silkPart = new Part({ rough: 0.7, coat: 0.12, glow: 0.18 });
const waxPart = new Part({ rough: 0.55, coat: 0.3, glow: 0.22, colour: 0x8a5520 });

cocoons.forEach((cocoon, i) => {
  const place = new THREE.Matrix4().compose(cocoon.at, new THREE.Quaternion().setFromEuler(cocoon.tilt), V3(1, 1, 1));
  const base = mix(GOLD_SILK, PALE_SILK, cocoon.tone);
  silkPart.add(cocoonShape(cocoon).applyMatrix4(place), (p, n) => {
    const inward = cocoon.open && n.dot(p.clone().sub(cocoon.at)) < 0;
    // Old wax clings to the lower half in patches.
    const patch = 0.5 + 0.5 * Math.sin(p.x * 9 + Math.sin(p.y * 7) * 2) * Math.sin(p.z * 8 + p.y * 5);
    const stain = ramp(0.35, -0.35, p.y - cocoon.at.y + 0.5 * (patch - 0.5));
    return {
      colour: inward ? shade(STAINED, 0.8) : mix(base, STAINED, 0.75 * stain),
      open: inward ? 0.35 : openness(p, n, i),
      rough: lerp(0.72, 0.5, stain),
    };
  });
  if (cocoon.open)
    waxPart.add(ball(SIZE.x * 0.86, 0.1, SIZE.x * 0.86, 12, 30), { colour: 0xd8921e, rough: 0.9, coat: 0, open: 0.7 }, place.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.12, 0)));
});

/** Threads that never got woven in lie across the surface and catch the light. */
function looseSilk({ at, tilt, open }: Cocoon): Hair[] {
  return Array.from({ length: 620 }, () => {
    const unit = dir();
    // The rim of a hatched one is bare.
    if (open && unit.y > 0.5) unit.y *= -1;
    const out = unit.clone().divide(V3(SIZE.x, SIZE.y, SIZE.x)).normalize().applyEuler(tilt);
    return {
      root: unit.multiply(V3(SIZE.x, SIZE.y, SIZE.x)).multiplyScalar(1.01).applyEuler(tilt).add(at),
      out,
      dir: dir().cross(out).addScaledVector(out, rr(0.02, 0.16)),
      length: rr(0.05, 0.15),
      radius: 0.0011,
      colour: LOOSE_SILK,
    };
  });
}
addHair(nest, cocoons.flatMap(looseSilk), { curl: 0.45, sway: 0.02, taper: 0.5, rootShade: 0.7, coat: 0.8, shine: 0.1, thinFrom: 2.5, receiveShadow: true });

/* ---------- wax ---------- */

const lump = (rx: number, ry: number, rz: number) => {
  const seed = rnd() * 9;
  return reshape(ball(rx, ry, rz, 9, 13), (p) =>
    p.multiplyScalar(1 + 0.12 * Math.sin((p.x / rx) * 3 + seed) * Math.cos((p.z / rz) * 3 + seed) + 0.05 * Math.sin((p.y / ry) * 6 + seed)),
  );
};
const WAXES = [0x8a5520, 0x9c6426, 0x744418];
const addWax = (g: THREE.BufferGeometry, at: THREE.Vector3) => {
  const colour = rgb(pick(WAXES));
  waxPart.add(g.translate(at.x, at.y, at.z), (p, n) => ({ colour, open: openness(p, n, -1) }));
};
addWax(lump(1.22, 0.42, 1.22), V3(0, 0.28, 0));
// Collars pressed into the gaps between cocoons
for (let i = 0; i < 7; i++) {
  const a = ((i + 0.5) / 7) * TAU;
  addWax(lump(rr(0.13, 0.19), rr(0.2, 0.32), rr(0.13, 0.19)), V3(Math.cos(a) * 0.98, rr(0.45, 0.62), Math.sin(a) * 0.98));
}
// Egg clumps: small capped cells in twos and threes
[0.9, 3.4, 5.2].forEach((a) =>
  [0, ...SIDES].forEach((k) => {
    const b = a + k * 0.17;
    addWax(lump(0.115, 0.1, 0.115), V3(Math.cos(b) * 0.72, 1.21 - 0.03 * Math.abs(k), Math.sin(b) * 0.72));
  }),
);
for (let i = 0; i < 26; i++) {
  const a = rnd() * TAU;
  const r = rr(1.15, 1.45);
  addWax(lump(rr(0.05, 0.13), rr(0.04, 0.08), rr(0.05, 0.13)), V3(Math.cos(a) * r, rr(0.02, 0.1), Math.sin(a) * r));
}
silkPart.build(nest, silk);
waxPart.build(nest, wax);
