/** Thorax, waist and abdomen. */
import * as THREE from 'three';
import { ball, sweep, track, wrapped } from '../geometry';
import { TAU, V3, bell, blend, lerp, ramp, smooth } from '../utils';
import { ABDOMEN_Z, HEAD_AT, NECK, RINGS, RING_COUNT, SIDES, WAIST, girth } from './anatomy';
import { TONE, fuzz, part, type Look } from './look';
import { BONE, between, rigid } from './rig';

/** Distance inside a box or an oval centred on the origin; negative outside. */
const inBox = (x: number, y: number, wide: number, tall: number) => Math.min(wide - Math.abs(x), tall - Math.abs(y));
const inOval = (x: number, y: number, wide: number, tall: number) => (1 - Math.hypot(x / wide, y / tall)) * Math.min(wide, tall);
const onBlack = (inside: number, look: Partial<Look> = {}): Look => ({ tint: TONE.black, mark: { tint: TONE.yellow, inside }, gloss: 0.62, sheen: 1, grain: 0.8, ...look });

/* ---------- thorax ---------- */

const [FRONT, REAR] = [0.33, -0.335];
const top = track([[-0.335, -0.02], [-0.29, 0.045], [-0.235, 0.125], [-0.2, 0.158], [-0.16, 0.19], [-0.12, 0.224], [-0.075, 0.226], [-0.05, 0.236], [0.05, 0.246], [0.17, 0.222], [0.25, 0.172], [0.3, 0.115], [0.33, 0.06]]);
const bottom = track([[-0.335, -0.095], [-0.28, -0.135], [-0.2, -0.18], [-0.1, -0.205], [0.05, -0.215], [0.2, -0.19], [0.29, -0.13], [0.33, -0.06]]);
const half = track([[-0.335, 0.045], [-0.29, 0.12], [-0.22, 0.178], [-0.15, 0.203], [-0.05, 0.228], [0.05, 0.232], [0.15, 0.215], [0.24, 0.175], [0.3, 0.12], [0.33, 0.065]]);

/** The seams between plates, as signed distances: [distance, depth, how wide, where it exists]. */
function seams(x: number, y: number, z: number) {
  const out = Math.abs(x);
  const above = ramp(0.02, 0.09, y);
  const collar = z - (0.2 - 3.1 * x * x + 0.8 * Math.max(0, 0.07 - y));
  return {
    /** Positive on the collar, which wraps the front and runs back to the wing roots. */
    collar,
    grooves: [
      [collar, 0.011, 0.007, 1],
      [z + 0.074 + 0.35 * x * x, 0.013, 0.008, above],
      [z + 0.158, 0.012, 0.007, above],
      [z + 0.214, 0.01, 0.007, ramp(-0.05, 0.05, y)],
      [out - 0.085 - 0.12 * z, 0.0035, 0.005, above * ramp(-0.05, -0.02, z) * ramp(0.02, -0.02, collar)],
      [x, 0.0025, 0.004, above * ramp(-0.05, -0.02, z) * ramp(0.02, -0.02, collar)],
      [z + 0.09 - 0.35 * y, 0.01, 0.007, ramp(0.1, 0.04, y)],
      [z - 0.09 + 0.3 * y, 0.006, 0.006, ramp(0.05, 0, y) * ramp(-0.2, -0.14, y)],
    ] as const,
  };
}

function thorax() {
  const shape = wrapped(136, 180, (u, v) => {
    const z = lerp(FRONT, REAR, v);
    const angle = u * TAU;
    const close = Math.sqrt(Math.min(1, v / 0.025, (1 - v) / 0.025));
    const [high, low] = [top(z), bottom(z)];
    const n = V3(Math.sin(angle), Math.cos(angle), 0);
    const p = V3(Math.sign(n.x) * Math.abs(n.x) ** 0.92 * half(z) * close, (high + low) / 2 + ((high - low) / 2) * n.y * close, z);
    const { collar, grooves } = seams(p.x, p.y, z);
    let push = 0.007 * bell(collar - 0.022, 0.018);
    for (const [distance, depth, width, share] of grooves) push -= depth * bell(distance, width) * share;
    return p.addScaledVector(n, push * close);
  });
  const look = (p: THREE.Vector3): Look => {
    const out = Math.abs(p.x);
    const { collar, grooves } = seams(p.x, p.y, p.z);
    const shade = Math.max(...grooves.map(([distance, , width, share]) => bell(distance, width * 1.3) * share));
    const inside = Math.max(
      // Stripes along the collar, widest at the shoulders.
      Math.min(0.004 + 0.013 * ramp(0.02, 0.15, out) - Math.abs(collar - 0.023), p.y - 0.03),
      p.y > 0 ? inBox(out - 0.07, p.z + 0.116, 0.046, 0.021) : -1,
      p.y > 0 ? inBox(out - 0.062, p.z + 0.186, 0.05, 0.011) : -1,
      p.y > -0.1 ? inOval(out - 0.082, p.z + 0.27, 0.035, 0.03) : -1,
      out > 0.1 ? inOval(p.z - 0.045, p.y - 0.045, 0.038, 0.028) : -1,
    );
    return onBlack(inside, { open: 1 - 0.75 * shade, grain: 1 });
  };
  const body = part(shape, rigid(BONE.thorax), look);
  return [
    body,
    ...fuzz(body, rigid(BONE.thorax), { count: 2600, long: [0.022, 0.058], comb: V3(0, 0.15, -0.35) }),
    ...SIDES.flatMap((side) => [
      // A cap over each wing root, and the knuckle beneath it.
      part(ball(V3(0.03, 0.021, 0.046), 16, 22).translate(side * 0.212, 0.132, 0.085), rigid(BONE.thorax), (p) => ({ tint: TONE.amber, mark: { tint: TONE.yellow, inside: p.z - 0.075 }, gloss: 0.8, grain: 0.3 })),
      part(ball(V3(0.024, 0.026, 0.05), 10, 14).translate(side * 0.2, 0.1, 0.02), rigid(BONE.thorax), { tint: TONE.brown, gloss: 0.5, open: 0.7 }),
    ]),
  ];
}

/** Ends in a ball at the point her head turns about, so that it never comes away. */
const neck = () => {
  const end = HEAD_AT.clone().add(NECK);
  const look: Look = { tint: TONE.skin, open: 0.4, gloss: 0.4 };
  return [
    part(sweep([V3(0, 0, 0.29), V3(0, 0.004, 0.32), end], (t) => 0.06 - 0.012 * Math.sin(Math.PI * t), 16, 20), rigid(BONE.thorax), look),
    part(ball(V3(0.06, 0.06, 0.05), 12, 20).translate(end.x, end.y, end.z), rigid(BONE.thorax), look),
  ];
};

/* ---------- abdomen ---------- */

/** Bends between the thorax and the first ring. */
const waist = () =>
  part(
    sweep([V3(0, WAIST.y, WAIST.z + 0.05), WAIST.clone(), V3(0, WAIST.y, ABDOMEN_Z - 0.03)], (t) => 0.05 - 0.012 * Math.sin(Math.PI * t), 24, 24),
    (p) => between(BONE.thorax, BONE.ring(0), ramp(WAIST.z + 0.03, ABDOMEN_Z - 0.01, p.z)),
    { tint: TONE.black, gloss: 0.6, sheen: 0.6, open: 0.7 },
  );

/** How far each ring reaches forward beneath the one before. */
const TUCK = 0.06;
const LIP = 0.012;
/** The back plate meets the belly plate this far round from the top. */
const SEAM = 1.98;

/** How far back the black at the front of each ring reaches, and its point along the middle. */
const BANDS = [
  { black: 0.105, point: 0.045, wide: 0.05, dot: 0 },
  { black: 0.062, point: 0.09, wide: 0.075, dot: 0.021 },
  { black: 0.05, point: 0.082, wide: 0.07, dot: 0.021 },
  { black: 0.044, point: 0.075, wide: 0.062, dot: 0.019 },
  { black: 0.034, point: 0.062, wide: 0.05, dot: 0.014 },
  { black: 0.012, point: 0.05, wide: 0.026, dot: 0 },
] as const;

/** Distance inside the yellow of ring `i`, at `along` the abdomen and `x` across it. */
function yellow(i: number, x: number, along: number, belly: boolean) {
  const { black, point, wide, dot } = BANDS[i];
  const out = Math.abs(x);
  const since = along - RINGS[i];
  if (belly) return Math.min(since - 0.45 * black, Math.hypot(out - 0.085, since - 0.45 * black - 0.03) - 0.6 * dot);
  // The edge dips a little on each flank, and runs back to a point in the middle.
  const edge = black - 0.012 * Math.sin(out * 22) ** 2;
  const spear = point * Math.max(0, 1 - out / wide);
  const steep = spear > 0 ? Math.hypot(1, point / wide) : 1;
  const band = (since - edge - spear) / steep;
  return dot ? Math.min(band, Math.hypot(out - 0.62 * girth(along), since - black - 0.052) - dot) : band;
}

function ring(i: number) {
  const from = RINGS[i] - (i ? TUCK : 0);
  const to = RINGS[i + 1] + (i < RING_COUNT - 1 ? LIP : 0);
  /** Of the way from front to back; the rest curls in under the edge. */
  const outer = 0.88;
  const places: { along: number; angle: number; hidden: number }[] = [];
  const shape = wrapped(100, 44, (u, v) => {
    const angle = u * TAU;
    const round = Math.min(angle, TAU - angle);
    const t = Math.min(1, v / outer);
    const curl = Math.max(0, (v - outer) / (1 - outer));
    const along = lerp(from, to, t) - 0.03 * curl;
    // Slimmer where it slides under the ring in front, with a rolled edge at the back.
    const tucked = i ? 1 - ramp(0, TUCK * 1.1, along - from) : 0;
    const rolled = i < RING_COUNT - 1 ? 0.007 * ramp(0.9, 0.97, t) : 0;
    const belly = ramp(SEAM - 0.02, SEAM + 0.02, round);
    let r = girth(along) * (1 - 0.075 * tucked) + rolled - 0.007 * belly - 0.006 * bell(round - SEAM, 0.03);
    r *= 1 - 0.3 * smooth(curl);
    places.push({ along, angle: round, hidden: Math.max(0.9 * tucked, curl) });
    return V3(Math.sin(angle) * r, WAIST.y + Math.cos(angle) * r * 0.93, ABDOMEN_Z - along);
  });
  const look = (p: THREE.Vector3, vertex: number): Look => {
    const { along, angle, hidden } = places[vertex];
    const edge = ramp(0.012, 0, to - along);
    return {
      ...onBlack(yellow(i, p.x, along, angle > SEAM)),
      tint: blend(TONE.black, TONE.brown, 0.7 * edge * ramp(0.3, 0, hidden)),
      open: (1 - 0.85 * hidden) * (1 - 0.55 * bell(angle - SEAM, 0.05)),
      gloss: 0.78,
      grain: 0.45,
    };
  };
  const shell = part(shape, rigid(BONE.ring(i)), look);
  const coat = { comb: V3(0, 0, -1.6), where: (p: THREE.Vector3) => ABDOMEN_Z - p.z > RINGS[i] + 0.01 && ABDOMEN_Z - p.z < RINGS[i + 1] };
  return [
    shell,
    ...fuzz(shell, rigid(BONE.ring(i)), { ...coat, count: 460, long: [0.012, 0.03], radius: 0.0013 }),
    // Longer bristles towards the tip.
    ...fuzz(shell, rigid(BONE.ring(i)), { ...coat, count: 30 + 26 * i, long: [0.035, 0.065], tint: TONE.dark, comb: V3(0, 0, -0.9) }),
  ];
}

const sting = () => {
  const root = V3(0, WAIST.y - 0.004, ABDOMEN_Z - 0.985);
  return part(
    sweep([root, root.clone().add(V3(0, -0.004, -0.04)), root.clone().add(V3(0, -0.016, -0.085))], (t) => 0.0085 * (1 - t) + 0.0006, 12, 8),
    rigid(BONE.ring(RING_COUNT - 1)),
    { tint: TONE.jaw, gloss: 1, grain: 0 },
  );
};

export const trunk = () => [...thorax(), ...neck(), waist(), ...RINGS.slice(0, -1).flatMap((_, i) => ring(i)), sting()];
