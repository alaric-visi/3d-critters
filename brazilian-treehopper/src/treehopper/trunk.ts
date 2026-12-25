/** Trunk: the pitted shield over the thorax, and a segmented abdomen that breathes. */
import { Part, aim, ball, blend, capped, ellipsoid, group, mold, rod, scatter } from '../geometry';
import { addHair, type Hair } from '../hair';
import { SIDES, TAU, V3, bell, lerp, makeRng, ramp } from '../utils';
import { body, pittedShell, shell } from './rig';

const rng = makeRng(3301);
const { rr, rnd } = rng;

/* ---------- shield ---------- */
const dome = ellipsoid(0, 0.08, 0.3, 0.36, 0.27, 0.46);
const shoulder = ellipsoid(0.32, 0.07, 0.36, 0.1, 0.075, 0.11);
const shoulderTip = ellipsoid(0.4, 0.09, 0.345, 0.05, 0.028, 0.035);
const rear = ellipsoid(0, 0.15, -0.08, 0.14, 0.08, 0.22);
/** Height of the shield's lower edge, which dips towards the back. */
const hem = (z: number) => -0.035 - 0.05 * ramp(0.3, 0.7, z);

const shield = mold(
  (p) => {
    const m = V3(Math.abs(p.x), p.y, p.z);
    const mass = blend(0.045, dome(p), blend(0.03, shoulder(m), shoulderTip(m)), rear(p));
    const keel = 0.011 * bell(p.x, 0.014) * ramp(0.05, 0.25, p.y);
    const lip = 0.009 * bell(p.y - hem(p.z) - 0.022, 0.012);
    const waist = 0.006 * bell(p.z - 0.62 + 0.4 * p.x * p.x, 0.012);
    return -blend(0.02, -(mass - keel - lip + waist), p.y - hem(p.z));
  },
  { centre: V3(0, 0.07, 0.26), reach: 0.75, rings: 110, sides: 128 },
);
new Part({ hue: 0.06, rough: 0.3, metal: 0.68 })
  .add(shield, (p) => {
    const lip = bell(p.y - hem(p.z) - 0.02, 0.02);
    return {
      hue: 0.06 + 0.1 * ramp(0.28, 0.42, Math.abs(p.x)) - 0.05 * bell(p.x, 0.03),
      light: 0.48 * (1 - 0.35 * lip),
      open: 0.45 + 0.55 * ramp(-0.08, 0.05, p.y),
      relief: 1 - 0.8 * Math.max(lip, bell(p.x, 0.014)),
    };
  })
  .build(body, pittedShell);
addHair(
  body,
  scatter(shield, 620, rng, (p) => p.y > -0.02).map(({ point, normal }) => ({
    root: point,
    dir: normal.add(V3(0, 0.1, -0.55)),
    length: rr(0.02, 0.058),
    radius: 0.0015,
  })),
  { hue: 0.2, light: 0.64 },
);

/* ---------- underside plates ---------- */
const chestMass = ellipsoid(0, -0.06, 0.24, 0.27, 0.2, 0.4);
const chest = mold(
  (p) => {
    const seams = [0.42, 0.24, 0.06].reduce((sum, z) => sum + bell(p.z - z - 0.25 * (p.y + 0.1), 0.009), 0);
    return chestMass(p) + 0.01 * seams;
  },
  { centre: V3(0, -0.06, 0.24), reach: 0.42, rings: 80, sides: 60 },
);
new Part({ hue: 0.1, light: 0.34, iri: 0.7, rough: 0.4 })
  .add(chest, (p) => ({ open: 0.35 + 0.45 * ramp(-0.26, -0.05, p.y) }))
  .build(body, shell);

/* ---------- abdomen ---------- */
const SEGMENTS = 7;
const PITCH = 0.13;
const abdomen = group(body, V3(0, -0.06, -0.05));

export const abdomenRings = Array.from({ length: SEGMENTS }, (_, i) => {
  const t = i / (SEGMENTS - 1);
  const w = 0.24 * (1 - t * 0.55);
  const h = 0.18 * (1 - t * 0.45);
  const last = i === SEGMENTS - 1;
  const ring = group(abdomen, V3(0, -t * 0.03, -i * PITCH));
  const part = new Part({ hue: 0.14 + i * 0.035, light: i % 2 ? 0.5 : 0.43, rough: 0.32, metal: 0.62 });

  // Each plate swells backwards to a lip that overlaps the soft skin before the next.
  const length = PITCH * (last ? 1.5 : 1.22);
  const plate = capped(
    (u) => (last ? 1 - 0.62 * u * u : 0.93 + 0.07 * Math.sin(Math.PI * Math.min(1, u * 1.15))) + 0.035 * bell(u - 0.86, 0.05),
    0.16,
    last ? 0.3 : 0.09,
  );
  const shape = rod(length, plate, { rings: 30, sides: 64, section: (a) => 1 + 0.012 * bell(Math.sin(a) + 1, 0.02) });
  shape.scale(w, h, 1).rotateY(Math.PI).translate(0, 0, length * 0.45);
  part.add(shape, (p) => {
    const back = ramp(0.03, -length * 0.42, p.z);
    return {
      hue: 0.14 + i * 0.035 + 0.07 * back,
      light: lerp(i % 2 ? 0.52 : 0.45, 0.2, bell(p.z + length * 0.36, 0.013)),
      open: 0.5 + 0.5 * ramp(-h, 0, p.y),
      relief: 0.9,
    };
  });
  if (!last) part.add(ball(w * 0.88, h * 0.88, 0.055), { hue: 0.1, light: 0.13, iri: 0.35, rough: 0.6, open: 0.6 }, V3(0, 0, -0.075));
  // Breathing pores.
  if (i > 0 && !last)
    SIDES.forEach((s) => part.add(ball(0.008, 0.012, 0.014, 8, 12), { light: 0.05, iri: 0.1, rough: 0.3, relief: 0 }, V3(s * w * 0.98, -0.02, 0.01)));
  if (last)
    part.add(rod(0.2, capped((u) => 0.03 * (1 - 0.8 * u), 0.08), { rings: 12 }), { hue: 0.1, light: 0.28 }, aim(V3(0, -0.04, -0.03), V3(0, -0.3, -1)));
  part.build(ring, shell);

  const fringe: Hair[] = Array.from({ length: 64 }, () => {
    const a = rnd() * TAU;
    return {
      root: V3(Math.cos(a) * w * 0.98, Math.sin(a) * h * 0.98, -length * rr(0.2, 0.42)),
      dir: V3(Math.cos(a) * 0.5, Math.sin(a) * 0.5, -1),
      length: rr(0.02, 0.05),
      radius: 0.0012,
    };
  });
  addHair(ring, fringe, { hue: 0.2 + i * 0.03 });
  return ring;
});
