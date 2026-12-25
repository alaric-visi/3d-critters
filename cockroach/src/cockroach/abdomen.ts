/** Abdomen: overlapping plates that breathe, breathing holes, and the feelers at the tail. */
import * as THREE from 'three';
import { dim } from '../finish';
import { Part, aim, ball, between, capped, ellipsoid, grid, group, mold, rod, rodX } from '../geometry';
import { addHair, type Hair } from '../hair';
import { SIDES, V3, bell, lerp, makeRng, ramp } from '../utils';
import { BRISTLE, COLOURS, abdomen, chitin } from './rig';

const { rnd, rr, dir } = makeRng(3344);

/** Half width, then height of the upper and lower plates, front to back. */
const SEGMENTS = [
  [0.5, 0.16, 0.14],
  [0.55, 0.17, 0.16],
  [0.57, 0.17, 0.17],
  [0.56, 0.165, 0.17],
  [0.53, 0.155, 0.16],
  [0.48, 0.14, 0.145],
  [0.41, 0.12, 0.125],
  [0.33, 0.1, 0.1],
  [0.24, 0.08, 0.075],
] as const;
const STEP = 0.235;
const FRONT = 0.08;
const PLATE = 0.31;

/** A curved plate with a rolled hind edge. `middle` is the angle it faces: 0 up, PI down. */
const plate = (width: number, height: number, middle: number, half: number) =>
  grid(16, 56, (u, v) => {
    const along = Math.min(1, u / 0.86);
    const roll = ramp(0.86, 1, u);
    const a = middle + half * (1 - 2 * v);
    const swell = 1 + 0.035 * along + 0.012 * bell(along - 0.93, 0.06) - 0.05 * roll;
    // The hind corners sweep back.
    const sweep = 0.045 * Math.abs(1 - 2 * v) ** 4;
    return V3(width * swell * Math.sin(a), height * swell * Math.cos(a), -PLATE * (along - 0.06 * roll) - sweep * along);
  });

const fringe: Hair[] = [];
export const tergites = SEGMENTS.map(([width, top, bottom], i) => {
  const at = V3(0, -0.03 - i * 0.014, FRONT - i * STEP);
  const segment = group(abdomen, at);
  const banded = (z: number) => {
    const t = -z / PLATE;
    // Dark band near the hind edge, then a pale rim.
    return (1 - 0.6 * bell(t - 0.84, 0.13)) * lerp(1, 1.5, ramp(0.95, 1, t)) * lerp(0.6, 1, ramp(0.05, 0.3, t));
  };
  const part = new Part({ rough: 0.32, coat: 0.75 })
    .add(plate(width, top, 0, 1.72), ({ x, z }) => {
      const side = Math.abs(x) / width;
      return { ...dim(COLOURS.tergite, banded(z) * (1 + 0.35 * ramp(0.75, 1, side))), hue: COLOURS.tergite.hue + 0.06 * side * side };
    })
    .add(plate(width * 0.98, bottom, Math.PI, 1.56), ({ x, z }) => ({
      ...dim(COLOURS.sternite, banded(z) * (1 - 0.35 * bell(Math.abs(x) / width - 0.62, 0.1))),
      relief: 0.7,
    }))
    .add(ball(width * 0.97, Math.min(top, bottom) * 0.92, 0.2, 14, 28), { ...COLOURS.membrane, rough: 0.7, coat: 0.1, open: 0.6 }, V3(0, -0.01, -0.16));
  // Breathing holes in the soft skin between the plates.
  SIDES.forEach((s) => {
    const hole = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(s * width * 0.985, -0.035, -0.1);
    part.add(new THREE.TorusGeometry(0.017, 0.007, 8, 18), { ...COLOURS.spine, rough: 0.3 }, hole);
  });
  part.build(segment, chitin);

  for (let k = 0; k < 90; k++) {
    const a = Math.PI + rr(-1.5, 1.5);
    const out = V3(Math.sin(a), Math.cos(a), 0);
    fringe.push({
      root: V3(width * Math.sin(a), bottom * 1.02 * Math.cos(a), -PLATE * rr(0.6, 0.97)).add(at),
      out,
      dir: out.clone().multiplyScalar(0.35).add(V3(0, 0, -1)),
      length: rr(0.02, 0.05),
      radius: 0.0012,
      colour: dim(COLOURS.sternite, 0.9),
    });
  }
  return segment;
});

/** Where the last segment ends. */
const TAIL = FRONT - (SEGMENTS.length - 1) * STEP - 0.3;
const tail = new Part({ rough: 0.34, coat: 0.7 });
/** Notched plate above the vent, and the keeled one below. */
tail
  .add(
    mold(
      (p) => Math.max(ellipsoid(0, 0, 0, 0.17, 0.035, 0.15)(p), 0.035 - Math.hypot(p.x, (p.z + 0.155) * 0.8)),
      { centre: V3(), reach: 0.2, rings: 24, sides: 36 },
    ),
    dim(COLOURS.tergite, 0.9),
    V3(0, -0.075, TAIL + 0.02),
  )
  .add(ball(0.18, 0.05, 0.15, 20, 30), COLOURS.sternite, V3(0, -0.135, TAIL + 0.06));
SIDES.forEach((s) =>
  tail.add(rod(0.1, capped((t) => 0.0085 * (1 - 0.5 * t), 0.05, 0.2), { rings: 8, sides: 8 }), COLOURS.cercus, aim(V3(s * 0.05, -0.14, TAIL - 0.05), V3(s * 0.2, -0.1, -1))),
);
tail.build(abdomen, chitin);
addHair(abdomen, fringe, BRISTLE);

/* ---------- cerci ---------- */

const RINGS = 14;
/** Tapering tail feelers of cupped rings, with long hairs that sense moving air. */
export const cerci = SIDES.map((s) => {
  const g = group(abdomen, V3(s * 0.09, -0.07, TAIL + 0.02));
  const part = new Part({ rough: 0.35, coat: 0.6, relief: 0.6 });
  const hairs: Hair[] = [];
  const heading = V3(s * 0.42, 0.22, -1).normalize();
  let from = V3();
  for (let k = 0; k < RINGS; k++) {
    const length = 0.05 - k * 0.0012;
    const wide = 0.034 * (1 - k / (RINGS + 1)) + 0.006;
    const to = from.clone().addScaledVector(heading, length);
    part.add(
      // Waisted at the joint, swollen in the middle, flattened top to bottom.
      rodX(length * 1.12, capped((t) => wide * (0.72 + 0.32 * Math.sin(Math.PI * t) ** 0.8), 0.1, 0.12), { rings: 10, sides: 14, section: (a) => 1 - 0.22 * Math.abs(Math.sin(a)) }),
      ({ x }) => ({ ...dim(COLOURS.cercus, lerp(0.55, 1.15, ramp(0.1, 0.6, x / length))), hue: COLOURS.cercus.hue + 0.012 * k }),
      between(from, to),
    );
    for (let h = 0; h < 26; h++) {
      const out = dir().projectOnPlane(heading).normalize();
      const long = h < 5;
      hairs.push({
        root: from.clone().lerp(to, rnd()).addScaledVector(out, wide * 0.8),
        out,
        dir: out.clone().addScaledVector(heading, long ? 0.15 : 0.7),
        length: long ? rr(0.07, 0.13) : rr(0.02, 0.05),
        radius: long ? 0.0011 : 0.0013,
        colour: dim(COLOURS.cercus, long ? 1.25 : 0.9),
      });
    }
    from = to;
    heading.y -= 0.012;
    heading.normalize();
  }
  part.build(g, chitin);
  addHair(g, hairs, { ...BRISTLE, sway: 0.25 });
  return { g, s };
});
