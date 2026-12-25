/** Other coneflowers and tall grass growing around the first, simpler because they are never seen up close. */
import * as THREE from 'three';
import { Part, aim, capped, repeat, rod, sweep } from '../geometry';
import { addHair, type Hair } from '../hair';
import { scene } from '../scene';
import { surface } from '../surface';
import { GOLD, TAU, V3, lerp, makeRng, mixTint, tint } from '../utils';
import { petalMaterial, petalSkirt } from './petals';
import { STEM_CURVE, coneTop } from './rig';

const { rnd, rr } = makeRng(4477);

/** Kept low, so the butterfly never flies through one. */
const PLACES = [
  { at: V3(-2.7, -2.5, -1.7), size: 0.85 },
  { at: V3(2.5, -3.0, -2.6), size: 0.95 },
  { at: V3(-1.5, -3.5, 2.6), size: 0.8 },
  { at: V3(3.3, -2.3, 1.2), size: 0.75 },
  { at: V3(-4.4, -3.3, 1.0), size: 0.9 },
  { at: V3(0.6, -2.7, -4.6), size: 0.9 },
  { at: V3(5.2, -3.4, -1.2), size: 0.85 },
  { at: V3(-4.2, -2.4, -4.6), size: 0.8 },
];
const places = PLACES.map(({ at, size }) =>
  new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-0.16, 0.16), rnd() * TAU, rr(-0.16, 0.16))), V3(size, size, size)),
);

const matte = surface({ matte: true });
const [ROOT, TIP, GREEN] = [0x5a1a10, 0xe07a24, 0x26441f].map(tint);
const head = new Part({ rough: 0.6 });
for (let i = 0; i < 190; i++) {
  const r = Math.sqrt((i + 0.5) / 190) * 0.53;
  const at = V3(Math.cos(i * GOLD) * r, coneTop(r) - 0.01, Math.sin(i * GOLD) * r);
  head.add(rod(0.12, (t) => 0.034 * (1 - t), { rings: 2, sides: 4 }), ({ z }) => mixTint(ROOT, TIP, z / 0.12), aim(at, V3(at.x, 0.45, at.z)));
}
head.add(sweep(new THREE.CatmullRomCurve3(STEM_CURVE), () => 0.06, { rings: 20, sides: 7 }), GREEN);
head.add(rod(0.2, capped((t) => 0.07 + 0.3 * t, 0.02, 0.1), { rings: 4, sides: 12 }).rotateX(-Math.PI / 2).translate(0, -0.5, 0), GREEN);
repeat(head.geometry(), matte, places, scene).castShadow = false;
repeat(petalSkirt(15, 12, 6), petalMaterial, places, scene).castShadow = false;

/* ---------- grass ---------- */

const blades = Array.from({ length: 900 }, (): Hair => {
  const a = rnd() * TAU;
  const r = lerp(0.8, 8, Math.sqrt(rnd()));
  const out = V3(Math.cos(a), 0.3, Math.sin(a));
  return {
    root: V3(Math.cos(a) * r, -7.5, Math.sin(a) * r),
    out,
    dir: V3(rr(-0.28, 0.28), 1, rr(-0.28, 0.28)),
    length: rr(2.4, 4.9),
    radius: rr(0.02, 0.04),
    colour: { hue: rr(0.28, 0.42), sat: rr(0.3, 0.5), light: rr(0.12, 0.26) },
  };
});
addHair(scene, blades, { curl: 0.24, droop: 0.12, sway: 0.05, taper: 0.96, rootShade: 0.05, coat: 0.2, shine: 0.1, segments: 8, thinFrom: 40 });
