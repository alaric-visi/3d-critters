/**
 * ARMOUR
 * Each plate is a closed shell: a domed top with a raised rim, a keel and rows of tubercles, rolled over at the edge into a
 * hollow underside. It is swept from one side to the other between a front edge and a back edge, which come together at
 * the corners of a thorax plate and at the tips of a tail segment's spines.
 */
import { hair, wrapped } from '../geometry';
import { V3, bell, blend, clamp, lerp, makeRng, ramp, smooth } from '../utils';
import { SEGMENTS, SIDES, type Segment } from './anatomy';
import { TONE, part, type Look } from './look';
import { rigid } from './rig';

/** Front and back edge of a plate, relative to its hinge, at `q` of the way from the middle to the side. */
type Outline = (q: number, segment: Segment) => readonly [front: number, back: number];

const OUTLINES: Record<Segment['kind'], Outline> = {
  /** A hood, round in front, whose back corners sweep into short points. */
  hood: (q, { length }) => {
    const back = -0.3 * length - 0.11 * q ** 4;
    const front = back + 0.11 * q ** 4 + length;
    return [lerp(front, back, 1 - Math.pow(Math.max(0, 1 - q ** 2.3), 0.62)), back];
  },
  thorax: (q, { length }) => {
    const back = -0.55 * length - 0.13 * q ** 5;
    const front = 0.45 * length - 0.03 * q * q;
    return [lerp(front, back, 1 - Math.pow(Math.max(0, 1 - q ** 5), 0.5)), back];
  },
  /** A band that narrows into a spine, swept back and slightly hooked. */
  tail: (q, { length }) => {
    const out = ramp(0.42, 0.8, q);
    const tip = clamp((q - 0.5) / 0.5, 0, 1);
    const middle = -0.05 * length - 0.2 * tip ** 1.6;
    const span = length * lerp(1, 0.3, out) * Math.sqrt(Math.max(0, 1 - tip ** 2.2));
    return [middle + span / 2, middle - span / 2];
  },
  /** Ends in two prongs. */
  tip: (q, { length }) => {
    const notch = 0.4 * length * (bell(q - 0.55, 0.26) - 0.25);
    const back = -0.55 * length - notch;
    return [lerp(0.45 * length, back, 1 - Math.pow(Math.max(0, 1 - q ** 4), 0.5)), back];
  },
};

/** A bump on a plate: `x` and `z` from the hinge, radius and height. */
interface Tubercle {
  x: number;
  z: number;
  r: number;
  h: number;
}
const { rnd, rr } = makeRng(6060);

function tubercles(segment: Segment): Tubercle[] {
  const { kind, half } = segment;
  const edges = (q: number) => OUTLINES[kind](q, segment);
  const mirrored = (q: number, v: number, r: number, h: number) => {
    const [front, back] = edges(q);
    const z = lerp(front, back, v);
    return q < 0.02 ? [{ x: 0, z, r, h }] : SIDES.map((side) => ({ x: side * q * half, z, r, h }));
  };
  const beads = (count: number, to: number, r: number) => Array.from({ length: count }, (_, i) => mirrored(((i + 0.5) / count) * to, 0.93, r * rr(0.85, 1.1), r * 0.62));
  const freckles = (count: number, to: number) => Array.from({ length: count }, () => mirrored(rr(0.12, to), rr(0.22, 0.82), rr(0.009, 0.017), rr(0.004, 0.009)));
  if (kind === 'tail') return [mirrored(0.17, 0.8, 0.036, 0.034), mirrored(0.44, 0.76, 0.028, 0.022), beads(6, 0.56, 0.014), freckles(9, 0.5)].flat(2);
  if (kind === 'tip') return [mirrored(0.3, 0.55, 0.026, 0.022), freckles(5, 0.7)].flat(2);
  const big = kind === 'hood' ? [mirrored(0.18, 0.84, 0.045, 0.04), mirrored(0.2, 0.52, 0.032, 0.022)] : [mirrored(0.13, 0.82, 0.048, 0.044), mirrored(0.42, 0.72, 0.036, 0.026)];
  return [...big, beads(15, 0.9, 0.018), freckles(46, 0.88)].flat(2);
}

/** Height of a bare plate, `q` of the way out from the middle and `v` of the way from front to back. */
function crown({ kind, arch }: Segment, q: number, v: number) {
  // A dome, drooping to the rim and lifting again at the very edge.
  const dome = arch * Math.pow(1 - Math.min(1, q ** 2.1), 0.9) + 0.035 * ramp(0.72, 1, q);
  // The back edge rides up over the next plate; the front dips under the one before, or down over the head.
  const shingle = (kind === 'hood' ? 0.05 : 0.1) * (v - 0.55) * (1 - 0.75 * q);
  return dome + shingle - (kind === 'hood' ? 0.05 * (1 - v) ** 3 * (1 - q) : 0);
}

const THICKNESS = 0.026;
/** Of the loop round a plate, how much is spent on the top. */
const TOP_SHARE = 0.76;
const DETAIL: Record<Segment['kind'], readonly [around: number, across: number]> = {
  hood: [112, 152],
  thorax: [88, 156],
  tail: [52, 116],
  tip: [52, 60],
};

function plate(segment: Segment, index: number) {
  const { kind, half } = segment;
  const bumps = tubercles(segment);
  const [around, across] = DETAIL[kind];
  const looks: Look[] = [];
  const lobe = kind === 'tail' || kind === 'tip' ? 0.3 : 0.36;

  const shape = wrapped(around, across, (loop, over) => {
    const top = loop < TOP_SHARE;
    // Points gather at the edges, where the shell curls over.
    const turn = top ? loop / TOP_SHARE : (1 - loop) / (1 - TOP_SHARE);
    const v = 0.5 - 0.5 * Math.cos(Math.PI * turn);
    const u = 1 - 2 * over;
    const q = Math.abs(u);
    const x = u * half;
    const [front, back] = OUTLINES[kind](q, segment);
    const span = front - back;
    const z = lerp(front, back, v);
    /** Distance from the nearest edge, roughly. */
    const inset = Math.min(v, 1 - v) * span;

    let y = crown(segment, q, v);
    const roll = Math.sqrt(1 - (2 * v - 1) ** 8) * Math.min(1, span / 0.05);
    y += THICKNESS * roll * (top ? 0.5 : -0.5) * (0.35 + 0.65 * Math.min(1, inset / 0.05 + 0.3));

    let knob = 0;
    let trough = 0;
    if (top) {
      const lift = Math.min(1, span / 0.08);
      // Three lobes, as in a trilobite: a trough runs down each side of a keel.
      trough = bell(q - lobe, 0.055) * smooth(inset / 0.05);
      y += 0.014 * bell(q, 0.045) * smooth(inset / 0.03) - 0.017 * trough;
      y += 0.012 * bell(inset - 0.014, 0.01) * lift;
      if (kind !== 'tail') y += 0.005 * Math.sin(q * 34 + v * 5) * ramp(0.5, 0.7, q) * smooth(inset / 0.08);
      for (const b of bumps) {
        const d = Math.hypot(x - b.x, z - b.z) / b.r;
        if (d >= 1) continue;
        const dome = Math.pow(1 - d * d, 1.4);
        y += b.h * dome;
        knob = Math.max(knob, dome * ramp(0.004, 0.02, b.h));
      }
    }
    looks.push(top ? topLook(segment, { q, v, inset, knob, trough }) : { tint: blend(TONE.rust, TONE.trough, 0.6), open: 0.4, gloss: 0.2, grain: 0.3 });
    return V3(x, y, segment.z + z);
  });
  return part(shape, rigid(index), (_, i) => looks[i]);
}

interface Spot {
  q: number;
  v: number;
  inset: number;
  knob: number;
  trough: number;
}
function topLook({ kind }: Segment, { q, v, inset, knob, trough }: Spot): Look {
  const spined = kind === 'tail';
  /** The ember margin: wide on the outer corners, a thin line along the back. */
  const outer = spined ? ramp(0.5, 0.78, q) : ramp(0.03, 0.06, 0.085 * ramp(0.45, 0.95, q) - inset + 0.045);
  const line = v > 0.5 ? ramp(0.02, 0.011, inset) : 0;
  const margin = Math.max(outer, 0.85 * line);
  const ember = blend(TONE.ember, TONE.amber, spined ? ramp(0.75, 1, q) : 0.5 * ramp(0.05, 0.01, inset));
  let tint = blend(TONE.armour, TONE.trough, 0.8 * trough);
  tint = blend(tint, TONE.rust, 0.55 * ramp(0.75, 0, inset / 0.12) * ramp(0.2, 0.6, q));
  tint = blend(tint, ember, margin);
  tint = blend(tint, TONE.amber, 0.9 * ramp(0.25, 0.8, knob));
  return {
    tint,
    open: (1 - 0.45 * trough) * lerp(0.45, 1, ramp(0, kind === 'hood' ? 0.03 : 0.3, v)),
    gloss: 0.45 + 0.35 * knob,
    sheen: 1 - 0.75 * Math.max(margin, knob),
    grain: lerp(1, 0.35, Math.max(knob, 0.6 * margin)),
  };
}

/** Short stiff bristles fringe the margins. */
function fringe(segment: Segment, index: number) {
  const { kind, half } = segment;
  const count = kind === 'hood' ? 34 : kind === 'thorax' ? 26 : 9;
  const hairs = [];
  for (const side of SIDES)
    for (let i = 0; i < count; i++) {
      const q = kind === 'tail' ? lerp(0.55, 0.99, (i + rnd()) / count) : lerp(0.35, 0.99, Math.sqrt((i + rnd()) / count));
      const [front, back] = OUTLINES[kind](q, segment);
      const forward = kind === 'hood' || (kind === 'tail' && i % 2 === 0);
      const from = V3(side * q * half, crown(segment, q, forward ? 0 : 1), segment.z + (forward ? front : back));
      const way = V3(side * rr(0.5, 1), rr(-0.15, 0.35), forward ? rr(0.2, 0.7) : rr(-0.9, -0.3)).normalize();
      hairs.push(hair(from, way, rr(0.03, 0.065)));
    }
  return hairs.map((g) => part(g, rigid(index), { tint: TONE.bristle, gloss: 0.5, grain: 0 }));
}

export const plates = () => SEGMENTS.flatMap((segment, i) => [plate(segment, i), ...fringe(segment, i)]);
