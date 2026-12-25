/** The cone: spirals of stiff spikes, a ring of open florets between them, and loose pollen. */
import * as THREE from 'three';
import { Part, aim, ball, capped, repeat, reshape, rod } from '../geometry';
import { surface } from '../surface';
import { GOLD, SIDES, TAU, V3, lerp, makeRng, mixTint, ramp, tint } from '../utils';
import { CONE, coneTop, flower, plant } from './rig';

const { rnd, rr } = makeRng(2024);

const SPIKES = 640;
/** Distance from the middle at which flowers are open, as a fraction of the cone's width. */
const OPEN = { from: 0.42, to: 0.9 };

/** Spot number `i` of the spiral, and the way it faces. */
function spiral(i: number) {
  const r = Math.sqrt((i + 0.5) / SPIKES);
  const angle = i * GOLD;
  const at = V3(Math.cos(angle) * r * 0.53, 0, Math.sin(angle) * r * 0.53);
  at.y = coneTop(r * 0.53);
  const out = V3(at.x / CONE.radius, ((at.y - CONE.base) / CONE.height ** 2) * CONE.radius, at.z / CONE.radius).normalize();
  return { r, angle, at, out: out.lerp(V3(0, 1, 0), 0.35).normalize() };
}
const leaning = (at: THREE.Vector3, dir: THREE.Vector3, turn: number, scale: THREE.Vector3) => aim(at, dir).multiply(new THREE.Matrix4().makeRotationZ(turn)).scale(scale);

new Part({ ...tint(0x2a100c), rough: 0.9, open: 0.35 })
  .add(new THREE.SphereGeometry(CONE.radius, 40, 14, 0, TAU, 0, Math.PI / 2).scale(1, CONE.height / CONE.radius, 1).translate(0, CONE.base, 0))
  .build(flower, plant);

/* ---------- spikes ---------- */

const [ROOT, FLANK, TIP] = [0x3a0f14, 0xc2440f, 0xffb03a].map(tint);
/** Keeled and slightly hooked, dark where it leaves the cone and glowing at the tip. */
const spike = new Part({ rough: 0.36, coat: 0.7, glow: 0.35 })
  .add(
    reshape(rod(0.125, capped((t) => 0.0215 * (1 - t) ** 0.62 * (0.75 + 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.5))) + 0.0008, 0.04, 0.02), { rings: 10, sides: 7, section: (a) => 1 + 0.16 * Math.cos(a * 2) }), (p) => {
      p.y += 11.2 * p.z ** 3;
    }),
    ({ z }) => {
      const t = z / 0.125;
      return { ...mixTint(mixTint(ROOT, FLANK, ramp(0.05, 0.45, t)), TIP, ramp(0.5, 1, t)), open: lerp(0.3, 1, ramp(0, 0.5, t)) };
    },
  )
  .geometry();
/** Per-copy tones need a material of their own: this version of Three.js drops them if it is shared. */
const toned = surface({ env: 0.9 });
const spikes = Array.from({ length: SPIKES }, (_, i) => spiral(i));
repeat(
  spike,
  toned,
  spikes.map(({ r, at, out }) => {
    // Short and closed over the middle, where flowers have yet to open.
    const young = ramp(0.34, 0.08, r);
    return leaning(at, out.clone().add(V3(rr(-0.06, 0.06), 0, rr(-0.06, 0.06))), rnd() * TAU, V3(1, 1, lerp(1, 0.62, young) * rr(0.86, 1.14)));
  }),
  flower,
  spikes.map(({ r }) => {
    const young = ramp(0.36, 0.14, r + rr(-0.05, 0.05));
    const shade = rr(0.75, 1.15);
    return new THREE.Color(lerp(1, 0.42, young) * shade, lerp(rr(0.85, 1.1), 1.25, young) * shade, lerp(1, 0.55, young) * shade);
  }),
);

/* ---------- open florets ---------- */

const floret = (() => {
  const part = new Part({ rough: 0.5, glow: 0.4 });
  // Tube, five curled lobes, a dark column of stamens and a forked stigma.
  part.add(rod(0.075, (t) => 0.0075 + 0.004 * t ** 3, { rings: 3, sides: 8 }), ({ z }) => mixTint(tint(0x4a1028), tint(0xb0305c), z / 0.075));
  for (let k = 0; k < 5; k++) {
    const turn = new THREE.Matrix4().makeRotationZ((k / 5) * TAU);
    part.add(rod(0.024, capped((t) => 0.0055 * (1 - 0.6 * t), 0.2), { rings: 4, sides: 5 }).scale(1, 0.4, 1), tint(0xe07098), turn.multiply(aim(V3(0, 0.0095, 0.072), V3(0, 0.9, 0.55))));
  }
  part.add(rod(0.034, capped(() => 0.0052, 0.12), { rings: 4, sides: 6 }), tint(0x3a1430), V3(0, 0, 0.066));
  SIDES.forEach((s) => part.add(rod(0.022, capped((t) => 0.0032 * (1 - 0.4 * t), 0.15), { rings: 4, sides: 5 }), { ...tint(0xffd24a), glow: 0.7 }, aim(V3(0, 0, 0.096), V3(s * 0.75, 0, 1))));
  for (let k = 0; k < 9; k++) {
    const a = k * GOLD;
    part.add(ball(0.0034, 0.0034, 0.0034, 3, 5), { ...tint(0xffc81e), rough: 0.9, glow: 0.6 }, V3(Math.cos(a) * 0.006, Math.sin(a) * 0.006, 0.074 + 0.026 * (k / 8)));
  }
  return part.geometry();
})();
const blooms = spikes
  .filter(({ r }) => rnd() < 0.8 * ramp(OPEN.from, OPEN.from + 0.08, r) * ramp(OPEN.to, OPEN.to - 0.06, r))
  .map(({ r, angle, out }) => {
    // Between one spike and the next.
    const [a, d] = [angle + 0.05 / r, (r + 0.018) * 0.53];
    const at = V3(Math.cos(a) * d, coneTop(d) + 0.008, Math.sin(a) * d);
    return leaning(at, out.clone().add(V3(rr(-0.12, 0.12), 0, rr(-0.12, 0.12))), rnd() * TAU, V3(1, 1, rr(0.85, 1.15)));
  });
// Too small for their shadows to show among the spikes.
repeat(floret, surface({ env: 0.8 }), blooms, flower).castShadow = false;

/* ---------- pollen ---------- */

const grain = new Part({ ...tint(0xffc21a), rough: 0.95, glow: 0.7 }).add(ball(1, 1, 1, 4, 6)).geometry();
const grains = Array.from({ length: 700 }, () => {
  const r = lerp(OPEN.from, 1, rnd() ** 0.8) * 0.54;
  const a = rnd() * TAU;
  return leaning(V3(Math.cos(a) * r, coneTop(r) + rr(0.03, 0.1), Math.sin(a) * r), V3(0, 1, 0), 0, V3(1, 1, 1).multiplyScalar(rr(0.0028, 0.0058)));
});
repeat(grain, surface({ env: 0.5 }), grains, flower).castShadow = false;
