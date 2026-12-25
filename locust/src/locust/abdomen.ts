/** Abdomen: ten overlapping plates under one skin, so it can curl; breathing holes, eardrums and egg-laying valves. */
import * as THREE from 'three';
import { dim } from '../finish';
import { Part, aim, ball, capped, chain, ellipsoid, grid, group, mold, rod, sweep } from '../geometry';
import { addHair, type Hair } from '../hair';
import { surface } from '../surface';
import { SIDES, V3, bell, lerp, makeRng, mixTint, ramp } from '../utils';
import { BRISTLE, COLOURS, body, relief } from './rig';

const { rr } = makeRng(3344);

const SEGMENTS = 10;
const STEP = 0.175;
const PLATE = 0.235;
/** Half width of each segment, front to back. It is a little taller than wide. */
const widthOf = (i: number) => 0.262 * (1 - 0.6 * (i / (SEGMENTS - 1)) ** 1.35);

/** Lies along +Z, like every chain, then is turned to point backwards. */
export const abdomen = group(body, V3(0, 0.02, 0.06));
abdomen.rotation.y = Math.PI;

/** A curved plate with a rolled hind edge. `middle` is the angle it faces: 0 up, PI down. */
const plate = (width: number, height: number, middle: number, half: number) =>
  grid(18, 60, (u, v) => {
    const along = Math.min(1, u / 0.86);
    const roll = ramp(0.86, 1, u);
    const a = middle + half * (2 * v - 1);
    const swell = 1 + 0.045 * along + 0.014 * bell(along - 0.93, 0.05) - 0.06 * roll;
    // A low keel along the back.
    const keel = middle === 0 ? 0.03 * bell(a, 0.13) : 0;
    return V3(width * swell * Math.sin(a), height * (swell + keel) * Math.cos(a), PLATE * (along - 0.05 * roll));
  });

const skin = new Part({ rough: 0.32, coat: 0.75 });
const fringe: Hair[] = [];
for (let i = 0; i < SEGMENTS; i++) {
  const width = widthOf(i);
  const at = V3(0, 0, i * STEP);
  /** A dark band ahead of a pale hind rim. */
  const banded = (z: number) => {
    const t = (z - at.z) / PLATE;
    return { dark: 0.85 * bell(t - 0.72, 0.13), pale: ramp(0.86, 0.95, t), deep: ramp(0.22, 0.02, t) };
  };
  const paintPlate =
    (base: typeof COLOURS.tergite, spots: number) =>
    ({ x, y, z }: THREE.Vector3) => {
      const { dark, pale, deep } = banded(z + at.z);
      const side = Math.abs(x) / width;
      // Rows of dark flecks, and a pale patch low on each side.
      const fleck = spots * bell(side - 0.55, 0.07) * bell((z / PLATE - 0.42) * 1.2, 0.13);
      const tone = mixTint(mixTint(base, COLOURS.stripe, Math.max(dark, 0.8 * fleck)), COLOURS.trim, 0.75 * pale);
      return { ...tone, glow: base.glow, hue: tone.hue + 0.04 * side * side, light: tone.light * (1 - 0.45 * deep) * (1 + 0.2 * spots * ramp(-0.02, -0.08, y)), open: 1 - 0.55 * deep };
    };
  skin.add(plate(width, width * 1.12, 0, 1.78), paintPlate(COLOURS.tergite, 1), at);
  skin.add(plate(width * 0.95, width * 1.04, Math.PI, 1.3), paintPlate(COLOURS.sternite, 0), at);
  // Soft skin between the plates.
  skin.add(ball(width * 0.95, width * 1.02, 0.16, 12, 28), { ...COLOURS.membrane, rough: 0.7, coat: 0.1, open: 0.55 }, V3(0, 0, at.z + 0.12));
  if (i > 0 && i < 9)
    SIDES.forEach((s) => {
      const hole = aim(V3(s * width * 1.0, -0.075 * (1 - 0.05 * i), at.z + 0.075), V3(s, -0.25, 0));
      skin.add(new THREE.TorusGeometry(0.0115, 0.005, 8, 18), { ...COLOURS.spine, rough: 0.3 }, hole);
    });
  for (let k = 0; k < 110; k++) {
    const a = Math.PI + rr(-2.2, 2.2);
    const out = V3(Math.sin(a), Math.cos(a), 0);
    fringe.push({
      root: V3(width * 1.03 * Math.sin(a), width * 1.1 * Math.cos(a), at.z + PLATE * rr(0.3, 0.95)),
      out,
      dir: out.clone().multiplyScalar(0.4).add(V3(0, 0, 1)),
      length: rr(0.014, 0.036),
      radius: 0.0012,
      colour: dim(COLOURS.sternite, 0.9),
    });
  }
}

/* ---------- eardrums ---------- */

/** A thin clear drum in a dark-rimmed hollow, on either side of the first segment. */
SIDES.forEach((s) => {
  const place = aim(V3(s * 0.262, 0.045, 0.1), V3(s, 0.12, 0));
  const oval = (g: THREE.BufferGeometry) => g.scale(0.72, 1.15, 1);
  skin.add(oval(new THREE.TorusGeometry(0.064, 0.013, 12, 40)), { ...dim(COLOURS.tergite, 0.6), relief: 0.3 }, place);
  skin.add(oval(ball(0.06, 0.06, 0.008, 10, 28)), ({ x, y }) => ({ ...COLOURS.trim, light: lerp(0.3, 0.62, ramp(0, 0.05, Math.hypot(x, y))), rough: 0.12, coat: 1, relief: 0 }), place);
});

/* ---------- tail ---------- */

const TAIL = SEGMENTS * STEP;
const tailWidth = widthOf(SEGMENTS - 1);
skin
  // Shield above the vent, and the keeled plate below.
  .add(mold(ellipsoid(0, 0, 0, tailWidth * 0.75, 0.03, 0.1), { centre: V3(), reach: 0.14, rings: 18, sides: 28 }), dim(COLOURS.tergite, 0.95), V3(0, tailWidth * 0.62, TAIL + 0.02))
  .add(ball(tailWidth * 0.85, tailWidth * 0.8, 0.12, 18, 28), dim(COLOURS.sternite, 0.8), V3(0, 0, TAIL));
SIDES.forEach((s) => {
  // Short cone-shaped feelers.
  skin.add(rod(0.1, capped((t) => 0.021 * (1 - 0.8 * t), 0.1, 0.06), { rings: 10, sides: 12 }), dim(COLOURS.sternite, 1.05), aim(V3(s * tailWidth * 0.72, tailWidth * 0.35, TAIL + 0.03), V3(s * 0.35, 0.2, 1)));
  // Four hooked valves for digging, two above and two below.
  [1, -1].forEach((up) => {
    const hook = new THREE.CatmullRomCurve3([
      V3(s * 0.034, up * 0.03, TAIL + 0.03),
      V3(s * 0.038, up * 0.026, TAIL + 0.13),
      V3(s * 0.034, up * 0.034, TAIL + 0.2),
      V3(s * 0.03, up * 0.07, TAIL + 0.245),
    ]);
    skin.add(sweep(hook, capped((t) => 0.031 * (1 - t) ** 0.7 + 0.004, 0.1, 0.04), { rings: 20, sides: 12 }), ({ z }) => ({ ...mixTint(COLOURS.sternite, COLOURS.jaw, ramp(TAIL + 0.12, TAIL + 0.2, z)), rough: 0.24, coat: 1, relief: 0.3 }));
  });
});

/** The bones, front to back. */
export const segments = chain(skin.geometry(), Array.from({ length: SEGMENTS }, () => STEP), surface({ relief, skinning: true }), abdomen);
// Hair follows the bones too: each strand rides on the segment it grew from.
segments.forEach((bone, i) => {
  const own = fringe.filter(({ root }) => Math.min(SEGMENTS - 1, Math.floor(root.z / STEP)) === i);
  own.forEach(({ root }) => (root.z -= i * STEP));
  addHair(bone, own, BRISTLE);
});
