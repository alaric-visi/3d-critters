/** Dry grass woven around the comb, moss on the bank, and living grass beyond. */
import * as THREE from 'three';
import { ball, paint, repeat } from '../geometry';
import { addHair, type Hair, type HairStyle } from '../hair';
import { surface } from '../surface';
import { GOLD, TAU, UP, V3, bell, lerp, makeRng, mix, onSphere, ramp, rgb, shade } from '../utils';
import { waxRelief } from '../textures';
import { BANK, nest, soilY } from './rig';

const { rnd, rr, pick } = makeRng(3333);

/** Splits strands by direction, so those behind the camera are skipped. */
function addAround(hairs: Hair[], style: HairStyle, sectors = 8) {
  const groups = Array.from({ length: sectors }, (): Hair[] => []);
  hairs.forEach((hair) => groups[Math.floor(((Math.atan2(hair.root.z, hair.root.x) + Math.PI) / TAU) * sectors) % sectors].push(hair));
  groups.filter((g) => g.length).forEach((g) => addHair(nest, g, { ...style, receiveShadow: true }));
}
const onSoil = (r: number, a: number, lift = 0) => {
  const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
  return V3(x, soilY(x, z) + lift, z);
};

/* ---------- dry bedding ---------- */

const STRAW = [0x9c8450, 0x7d6a40, 0xb89c62, 0x6b5a35, 0x5c6a30];
const straw = Array.from({ length: 9500 }, (): Hair => {
  const a = rnd() * TAU;
  const r = Math.sqrt(rnd()) * 6 + 1.7;
  const crest = bell(r - BANK, 1.1);
  // Heaped on the crest, with deeper stalks in shadow.
  const depth = rnd();
  const heap = 0.02 + 0.5 * crest * depth;
  const heading = a + Math.PI / 2 + rr(-0.75, 0.75);
  const rise = rr(-0.16, 0.3) + 0.25 * crest * rr(-0.4, 1);
  return {
    root: onSoil(r, a, heap),
    dir: V3(Math.cos(heading), rise, Math.sin(heading)),
    out: V3(0, 1, 0),
    length: rr(0.5, 1.7),
    radius: rr(0.008, 0.017),
    colour: shade(rgb(pick(STRAW)), lerp(0.5, 1.05, depth) * rr(0.8, 1.1)),
  };
});
addAround(straw, { curl: 0.12, droop: 0.05, sway: 0.03, taper: 0.55, rootShade: 0.8, coat: 0.3, shine: 0.14, segments: 4, castShadow: true, thinFrom: 7 });

/* ---------- moss ---------- */

const MOSS_DARK = rgb(0x1c3009);
const MOSS_BRIGHT = rgb(0x8aa62c);
const cushions = Array.from({ length: 230 }, () => {
  const near = rnd() < 0.55;
  const r = near ? rr(3, 6) : rr(6, 13);
  return { at: onSoil(r, rnd() * TAU, -0.02), radius: rr(0.14, 0.42), tint: rnd() };
});
const cushion = paint(ball(1, 0.5, 1, 7, 12), { colour: MOSS_DARK, rough: 1, coat: 0 });
const mounds = repeat(
  cushion,
  surface({ relief: { texture: waxRelief(), scale: 0.9, strength: 0.8 }, matte: true }),
  cushions.map(({ at, radius }) => new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromAxisAngle(UP, rnd() * TAU), V3(radius, radius, radius))),
  nest,
);
mounds.castShadow = false;
/** Each cushion bristles with tiny shoots. */
const moss = cushions.flatMap(({ at, radius, tint }) => {
  const count = Math.round(1100 * radius);
  return Array.from({ length: count }, (_, i): Hair => {
    const h = (i + rnd()) / count;
    const unit = onSphere(h, i * GOLD);
    const out = V3(unit.x, unit.y * 2, unit.z).normalize();
    const tone = mix(rgb(0x4a6a16), MOSS_BRIGHT, Math.min(1, rnd() * 0.7 + 0.4 * tint));
    return {
      root: V3(unit.x, unit.y * 0.5, unit.z).multiplyScalar(radius * 0.97).add(at),
      out,
      dir: out.clone().add(V3(rr(-0.45, 0.45), rr(0.1, 0.7), rr(-0.45, 0.45))),
      length: rr(0.05, 0.11),
      radius: rr(0.0045, 0.0075),
      colour: tone,
    };
  });
});
addAround(moss, { curl: 0.35, sway: 0.02, taper: 0.7, rootShade: 0.2, coat: 0.6, shine: 0.05, segments: 2, thinFrom: 4 });

/* ---------- living grass ---------- */

const GREEN = [0x4f7a22, 0x6b9430, 0x3d5f1c, 0x86a040];
const tufts = Array.from({ length: 760 }, (_, i) => {
  const r = i < 90 ? rr(3.9, 7) : 7 + 19 * rnd() ** 1.15;
  return { r, a: rnd() * TAU, height: i < 90 ? rr(0.45, 0.95) : rr(0.7, 1.35), blades: Math.round(rr(9, 20)) };
});
const NEAR = 8;
const growBlades = ({ r, a, height, blades: count }: (typeof tufts)[number]) => {
  const middle = onSoil(r, a);
  return Array.from({ length: count }, (): Hair => {
    const lean = rnd() * TAU;
    const spread = rr(0.1, 0.6);
    const [dx, dz] = [Math.cos(lean), Math.sin(lean)];
    const [x, z] = [middle.x + dx * 0.08 * rnd(), middle.z + dz * 0.08 * rnd()];
    return {
      root: V3(x, soilY(x, z) - 0.02, z),
      dir: V3(dx * spread, 1, dz * spread),
      out: V3(dx * 0.3, 1, dz * 0.3),
      length: height * rr(0.55, 1.1),
      radius: rr(0.01, 0.018),
      colour: mix(rgb(pick(GREEN)), rgb(0xa8965a), ramp(0.7, 1, rnd())),
    };
  });
};
const BLADE: HairStyle = { curl: 0.3, droop: 0.28, sway: 0.09, taper: 0.95, rootShade: 0.35, coat: 0.2, shine: 0.12, thinFrom: 7 };
addAround(tufts.filter(({ r }) => r < NEAR).flatMap(growBlades), { ...BLADE, segments: 5, castShadow: true });
// Out of the sun's shadow map and small on screen, so simpler.
addAround(tufts.filter(({ r }) => r >= NEAR).flatMap(growBlades), { ...BLADE, segments: 3, thinFrom: 5 });
