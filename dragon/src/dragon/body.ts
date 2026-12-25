/** Neck, trunk and tail: muscled skin under overlapping scales, broad plates below, a webbed crest above. */
import { bell, clamp, DEG, elevation, lerp, ramp, SIDES, smooth, TAU, V3 } from '../utils';
import { CREASE, FIN, HORN, PLATE, SCALE } from './paints';
import { frameOn } from './rig';
import { type Paint, type Sculpture, shade, tube } from './sculpt';
import { LENGTH, radiusAt, spineChain } from './spine';

/** Half the angle the belly plates cover. */
const BELLY = 47;

function radius(t: number, a: number) {
  const s = Math.sin(a);
  const tall = s > 0 ? 1.08 : 0.9;
  const high = elevation(a);
  const muscle =
    0.07 * bell(t - 0.235, 0.035) * bell(high - 35, 30) + // wing root
    0.1 * bell(t - 0.3, 0.04) * bell(high + 18, 32) + // shoulder
    0.16 * bell(t - 0.5, 0.05) * bell(high + 8, 36) - // haunch
    0.06 * bell(t - 0.42, 0.04) * bell(high + 30, 40) + // waist
    0.05 * bell(high - 90, 14) - // backbone
    0.05 * bell(high - 62, 14) * ramp(0.2, 0.3, t); // the hollow beside it
  return (radiusAt(t) / Math.hypot(Math.cos(a), s / tall)) * (1 + muscle);
}
const surface = tube(spineChain, LENGTH, radius);

/** Darker down the back, in soft saddles; shifting hue from neck to tail. */
function scalePaint(t: number, a: number): Paint | null {
  const high = elevation(a);
  if (high < -90 + BELLY) return null;
  const back = ramp(10, 85, high);
  const saddle = 0.5 + 0.5 * Math.sin(t * 74 + 1.4 * Math.sin(t * 31));
  return {
    ...SCALE,
    hue: SCALE.hue + 0.13 * t - 0.05 * back + 0.05 * (1 - ramp(-45, 0, high)),
    light: SCALE.light * (1.12 - 0.42 * back - 0.3 * saddle * ramp(-10, 40, high)),
    sat: SCALE.sat * (1 - 0.15 * back),
  };
}

function scales(sculpture: Sculpture) {
  const rows = (around: number, from: number, to: number, facets: 2 | 4) =>
    sculpture.scales(surface, {
      around,
      from,
      to,
      facets,
      pitch: (t) => Math.max(0.0022, (0.72 * TAU * radiusAt(t)) / around / LENGTH),
      long: 1.95,
      wide: 1.12,
      lift: (t) => 0.012 + 0.055 * radiusAt(t),
      keel: 0.75,
      paint: scalePaint,
    });
  rows(44, 0, 0.6, 4);
  rows(32, 0.597, 0.8, 4);
  rows(22, 0.797, 0.985, 2);
}

function bellyPlates(sculpture: Sculpture) {
  for (let t = 0.004; t < 0.93; ) {
    const long = clamp(radiusAt(t) * 0.2, 0.034, 0.12) / LENGTH;
    const start = t;
    const tone = 0.94 + 0.12 * Math.abs(Math.sin(start * 911));
    sculpture.grid(5, 18, (u, v) => {
      const x = v * 2 - 1;
      const lift = radiusAt(start) * 0.05 * (u * 1.3 - 0.15) - (u > 0.9 ? 0.012 : 0) - 0.02 * Math.abs(x) ** 6;
      return {
        spot: surface(start + u * long * 1.28, -TAU / 4 + x * (BELLY + 9) * DEG, lift),
        paint: shade({ ...PLATE, hue: PLATE.hue + 0.1 * start, light: PLATE.light * tone }, (0.3 + 0.7 * smooth(u * 2.2)) * (1 - 0.4 * Math.abs(x) ** 5), 0.86 + 0.18 * u),
        uv: [start * 7 + u * 0.1, x * 0.4],
      };
    });
    t += long;
  }
}

const SPIKES = 52;
const spikeT = (k: number) => 0.06 + (0.86 * k) / (SPIKES - 1);
const crestHeight = (t: number) => Math.max(0.06, radiusAt(t) * 0.9) * (t < 0.6 ? 1 : 0.75);

function crest(sculpture: Sculpture) {
  for (let k = 0; k < SPIKES; k++) {
    const t = spikeT(k);
    const h = crestHeight(t) * (k % 2 ? 0.7 : 1);
    const r = radius(t, TAU / 4);
    const path = [V3(0, r - 0.03, h * 0.12), V3(0, r + h * 0.42, -h * 0.06), V3(0, r + h * 0.82, -h * 0.4), V3(0, r + h * 1.02, -h * 0.86)];
    const own = { ...FIN, hue: FIN.hue + 0.12 * t };
    sculpture.spike(frameOn(spineChain, t), path, (s) => h * 0.2 * Math.pow(1 - s, 0.8) + 0.002, (s) => shade(own, 0.5 + 0.5 * smooth(s * 3), 0.55 + 0.75 * s), { rings: 5, flatten: 0.42, nt: 12 });
  }
  // Skin stretched between the spikes.
  const FINE = 5;
  sculpture.sheet((SPIKES - 1) * FINE, 5, 0.012, (u, v, out) => {
    const k = u * (SPIKES - 1);
    const t = spikeT(k);
    const sag = 1 - 0.38 * Math.sin((k % 1) * Math.PI);
    const h = crestHeight(t) * 0.62 * sag * v;
    return {
      spot: { frame: frameOn(spineChain, t), x: out * (1 - 0.7 * v), y: radius(t, TAU / 4) - 0.02 + h, z: -h * 0.42, rest: -t * LENGTH },
      paint: shade({ ...FIN, hue: FIN.hue + 0.1 + 0.12 * t, film: 1 }, 0.45 + 0.55 * v, 0.62 + 0.6 * v),
      uv: [t * 9, v * 0.4],
    };
  });
}

/** A double row of short thorns down each side of the back. */
function thorns(sculpture: Sculpture) {
  for (const side of SIDES)
    for (let k = 0; k < 40; k++) {
      const t = lerp(0.05, 0.86, k / 39);
      const h = 0.05 + 0.14 * radiusAt(t);
      const a = TAU / 4 + side * 34 * DEG;
      const at = (lift: number, back: number) => {
        const s = surface(t, a, lift);
        return V3(s.x, s.y, -back);
      };
      const path = [at(-0.02, 0), at(h * 0.45, h * 0.35), at(h * 0.62, h * 1.1)];
      sculpture.spike(frameOn(spineChain, t), path, (s) => h * 0.24 * (1 - s) + 0.002, (s) => shade({ ...HORN, film: 0.3 }, 0.5 + 0.5 * s, 0.75 + 0.35 * s), { nt: 6, na: 6 });
    }
}

/** A barbed arrowhead with a raised midrib. */
function tailBlade(sculpture: Sculpture) {
  const frame = frameOn(spineChain, 1);
  sculpture.sheet(26, 20, 2, (u, v, out) => {
    const x = v * 2 - 1;
    const wide = 0.56 * Math.pow(1 - u, 0.72) * (0.35 + 0.65 * ramp(0, 0.16, u));
    const barb = 0.62 * Math.abs(x) ** 1.7 * (1 - u) ** 2;
    const rib = 0.045 * bell(x, 0.16) * (1 - 0.7 * u) + 0.02 * (1 - x * x);
    const veins = 0.006 * Math.sin((u * 1.4 + Math.abs(x) * 0.6) * 38) * Math.abs(x);
    return {
      spot: { frame, x: x * wide, y: Math.sign(out) * (rib + veins + 0.003), z: 0.2 - 0.95 * u + barb, rest: 0 },
      paint: shade({ ...FIN, hue: FIN.hue + 0.02 }, 0.75 + 0.25 * Math.abs(x), 0.7 + 0.6 * Math.abs(x)),
      uv: [u * 0.9, x * 0.5],
    };
  });
}

export function buildBody(sculpture: Sculpture) {
  sculpture.skin(surface, 190, 44, [LENGTH, 2], (t, a) => ({ ...CREASE, hue: CREASE.hue + 0.13 * t, light: elevation(a) < -40 ? 0.3 : CREASE.light }), 0.012);
  scales(sculpture);
  bellyPlates(sculpture);
  crest(sculpture);
  thorns(sculpture);
  tailBlade(sculpture);
}
