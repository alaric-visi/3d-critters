/** Thorax and abdomen, with the pile that covers them. */
import * as THREE from 'three';
import { Part, ball, capped, grid, group, rod } from '../geometry';
import { addHair, type Hair } from '../hair';
import { GOLD, SIDES, TAU, V3, bell, lerp, makeRng, onSphere, ramp } from '../utils';
import { PILE, body, horn, scaly, sides } from './rig';

const { rnd, rr } = makeRng(1357);

/** Neighbouring hairs lean together, which gathers the coat into soft tufts. */
const tuft = (p: THREE.Vector3) =>
  V3(Math.sin(p.z * 41 + p.y * 23), Math.sin(p.x * 37 + p.z * 19), Math.sin(p.y * 39 + p.x * 27)).multiplyScalar(0.2);
const fuzz = (amount: number) => V3(rr(-amount, amount), rr(-amount, amount), rr(-amount, amount));

/* ---------- thorax ---------- */

const THORAX = { at: V3(0, 0.12, 0.38), r: V3(0.235, 0.245, 0.39) };
const COLLAR = { at: V3(0, 0.14, 0.7), r: V3(0.155, 0.145, 0.1) };

interface Coat {
  at: THREE.Vector3;
  r: THREE.Vector3;
  count: number;
  length: number;
  comb: THREE.Vector3;
}
/** A spiral spreads hairs evenly over an egg; the jitter hides its pattern. */
const coatHairs = ({ at, r, count, length, comb }: Coat) =>
  Array.from({ length: count }, (_, i): Hair => {
    const unit = onSphere(1 - (2 * (i + rnd())) / count, i * GOLD + rr(-0.05, 0.05));
    const root = unit.clone().multiply(r).add(at);
    const out = unit.clone().divide(r).normalize();
    // Two pale stripes over the back, darker flanks.
    const stripe = bell(Math.abs(unit.x) - 0.4, 0.13) * ramp(0.1, 0.5, unit.y);
    const guard = rnd() < 0.15;
    return {
      root,
      out,
      dir: out.clone().add(comb).add(tuft(root)).add(fuzz(0.16)),
      length: length * (guard ? rr(1, 1.35) : rr(0.6, 1)) * lerp(0.75, 1, ramp(-0.7, 0.4, unit.y)),
      radius: guard ? 0.0021 : 0.0026,
      // Turns from one colour to the next down the back, with odd bright hairs throughout.
      colour: {
        hue: 0.84 + 0.13 * ramp(0.1, 0.75, root.z) + 0.08 * stripe + rr(-0.04, 0.04),
        sat: lerp(0.7, 0.5, stripe),
        light: lerp(rnd() < 0.18 ? 0.55 : rr(0.24, 0.4), 0.68, stripe),
      },
    };
  });

new Part({ hue: 0.9, sat: 0.7, light: 0.16, glow: 0.3, rough: 0.7, open: 0.6 })
  .add(ball(THORAX.r.x, THORAX.r.y, THORAX.r.z, 24, 28), {}, THORAX.at)
  .add(ball(COLLAR.r.x, COLLAR.r.y, COLLAR.r.z, 14, 22), {}, COLLAR.at)
  .build(body, scaly);
addHair(
  body,
  [
    ...coatHairs({ ...THORAX, count: 15000, length: 0.1, comb: V3(0, 0.12, -0.65) }),
    ...coatHairs({ ...COLLAR, count: 3600, length: 0.075, comb: V3(0, 0.3, 0.35) }),
  ],
  { ...PILE, receiveShadow: true },
);

/** Shoulder plates that cover the wing roots, edged with long scales. */
const TEGULA = { at: V3(0.155, 0.275, 0.48), r: V3(0.075, 0.034, 0.15), turn: -0.25 };
const tegulaHairs = coatHairs({ at: V3(), r: TEGULA.r, count: 1500, length: 0.06, comb: V3(0.25, 0.1, -1.1) });
const tegulae = sides.map((side) => {
  const plate = group(side, TEGULA.at);
  plate.rotation.y = TEGULA.turn;
  new Part({ hue: 0.92, sat: 0.85, light: 0.36, glow: 0.7, rough: 0.45, coat: 0.4 }).add(ball(TEGULA.r.x, TEGULA.r.y, TEGULA.r.z, 14, 20)).build(plate, scaly);
  return plate;
});
addHair(tegulae, tegulaHairs, PILE);

/* ---------- abdomen ---------- */

const SEGMENTS = 9;
const LENGTH = 0.15;
/** Each ring pivots a little ahead of where the last one ends. */
const PITCH = LENGTH * 0.92;
/** Radius along the whole abdomen, 0 at the waist and 1 at the tip. */
const girth = (t: number) => lerp(0.125, 0.05, Math.max(0, t) ** 1.35) + 0.042 * bell(t - 0.26, 0.24);

function buildRing(joint: THREE.Group, i: number) {
  const along = (u: number) => (i + u) / SEGMENTS;
  const hue = 0.3 + 0.42 * (i / (SEGMENTS - 1));
  const last = i === SEGMENTS - 1;
  // Tucked under the ring in front, with a lip standing proud at the back.
  const radius = (u: number) => girth(along(u)) * (last ? Math.sqrt(Math.max(0, 1 - ramp(0.45, 1, u) ** 2)) : 1) - 0.014 * ramp(0.2, -0.12, u) + 0.006 * bell(u - 0.92, 0.2);
  const skin = grid(
    14,
    30,
    (step, v) => {
      const u = lerp(-0.12, 1, step);
      const r = radius(u) - (step === 1 && !last ? 0.014 : 0);
      return V3(Math.cos(v * TAU) * r, Math.sin(v * TAU) * r * 0.95, -u * LENGTH);
    },
    { closed: true },
  );
  const shell = new Part({ hue, sat: 0.85, glow: 0.8, rough: 0.36, coat: 0.5 }).add(skin, ({ x, y, z }) => {
    const u = -z / LENGTH;
    const back = ramp(0.2, 0.9, y / Math.hypot(x, y));
    const band = ramp(0.68, 0.86, u);
    return {
      hue: hue + 0.04 * u - 0.1 * ramp(0, -0.9, y / Math.hypot(x, y)),
      light: lerp(0.46, 0.13, Math.max(band * 0.9, back * bell(x, 0.018) * 0.9)),
      open: 1 - 0.65 * ramp(0.12, -0.05, u),
      rough: lerp(0.34, 0.5, band),
    };
  });
  // Breathing holes along each flank.
  SIDES.forEach((s) => shell.add(ball(0.007, 0.015, 0.02, 8, 12), { hue: 0.2, light: 0.05, glow: 0.2, rough: 0.2, relief: 0 }, V3(s * radius(0.45) * 0.985, -0.015, -0.45 * LENGTH)));
  shell.build(joint, scaly);

  const hairs = Array.from({ length: 620 }, (): Hair => {
    const angle = rnd() * TAU;
    // A third of them make a pale fringe along the hind edge.
    const fringe = rnd() < 0.34;
    const u = fringe ? rr(0.84, 0.95) : rnd();
    const out = V3(Math.cos(angle), Math.sin(angle), 0);
    const root = out.clone().multiplyScalar(radius(u) * 0.99).setZ(-u * LENGTH);
    return {
      root,
      out,
      dir: out.clone().multiplyScalar(fringe ? 0.3 : 0.45).add(V3(0, 0, -1)).add(fuzz(0.12)),
      length: (fringe ? 0.045 : 0.036) * rr(0.7, 1.2),
      radius: 0.0021,
      colour: { hue: fringe ? hue + 0.1 : hue + rr(-0.04, 0.04), sat: 0.6, light: fringe ? 0.66 : 0.42 },
    };
  });
  addHair(joint, hairs, { ...PILE, segments: 3, thinFrom: 1.4 });
}

const waist = group(body, V3(0, 0.1, 0.05));
/** From the waist back. Each hangs from the one before. */
export const abdJoints: THREE.Group[] = [];
Array.from({ length: SEGMENTS }).reduce<THREE.Object3D>((parent, _, i) => {
  const joint = group(parent, V3(0, 0, i ? -PITCH : 0));
  buildRing(joint, i);
  abdJoints.push(joint);
  return joint;
}, waist);

// Claspers at the tip
const tip = new Part({ hue: 0.9, sat: 0.85, light: 0.3, glow: 0.6, rough: 0.4, coat: 0.6 });
SIDES.forEach((s) =>
  tip.add(
    rod(0.07, capped((t) => 0.018 * (1 - t) + 0.003, 0.15, 0.1), { rings: 10, sides: 10 }).rotateY(Math.PI + s * 0.25),
    {},
    V3(s * 0.02, -0.012, -PITCH * 0.75),
  ),
);
tip.build(abdJoints[SEGMENTS - 1], horn);
