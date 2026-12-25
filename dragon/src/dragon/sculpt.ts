/**
 * SCULPT
 * Builds the dragon's one mesh. Shapes are added as grids of points hung on rig frames; scales, plates and spikes
 * are laid over any surface that can answer "where is this point, lifted by this much?".
 */
import * as THREE from 'three';
import { clamp, type Rng, TAU, V3 } from '../utils';
import { type Chain, frameOn } from './rig';

/** Colour and finish. Hue in turns of the wheel; everything else 0..1. */
export interface Paint {
  hue: number;
  sat: number;
  light: number;
  /** How strongly colour shifts with viewing angle and time. At 0 the hue is fixed. */
  film: number;
  rough: number;
  metal: number;
  /** How much of the sky this point sees. */
  open: number;
  /** Strength of the pebbled skin texture. */
  grain: number;
}
/** Narrows the last bit of a tube to a point, so that no open end shows. */
export const capped = (t: number, over = 0.05) => Math.sqrt(Math.max(0.0025, 1 - Math.max(0, 1 - t / over) ** 2));
export const shade = (p: Paint, open: number, light = 1): Paint => ({ ...p, open: p.open * open, light: p.light * light });

/** A point on the body: which frame it follows, and where it is from there. */
interface Spot {
  frame: number;
  x: number;
  y: number;
  z: number;
  /** Position along the resting shape. Only differences matter; used to work out which way surfaces face. */
  rest: number;
}
/** `t` runs along (0 at the head end), `a` around (0 = the +side, a quarter turn = up), and `lift` outwards. */
export type Surface = (t: number, a: number, lift: number) => Spot;

/** Skin around a chain of frames. */
export const tube =
  (chain: Chain, length: number, radius: (t: number, a: number) => number): Surface =>
  (t, a, lift) => {
    const s = clamp(t, 0, 1);
    const r = radius(s, a) + lift;
    return { frame: frameOn(chain, s), x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0, rest: -t * length };
  };

/** Skin around a fixed curve carried by a single frame, for horns, toes and teeth. `flatten` narrows it sideways. */
export function rigidTube(frame: number, points: THREE.Vector3[], radius: (t: number, a: number) => number, flatten = 1): Surface {
  const curve = new THREE.CatmullRomCurve3(points);
  const STEPS = 48;
  const { tangents, normals } = curve.computeFrenetFrames(STEPS, false);
  const centres = curve.getSpacedPoints(STEPS);
  // Turn the frames so that `a` starts from the same side on every tube, with a quarter turn facing up.
  const lead = tangents[0];
  const up = V3(0, 1, 0).addScaledVector(lead, -lead.y);
  if (up.lengthSq() < 0.05) up.set(0, 0, 1).addScaledVector(lead, -lead.z);
  up.normalize();
  const turn = Math.atan2(V3().crossVectors(lead, normals[0]).dot(up), normals[0].dot(up));
  const ups = normals.map((n, i) => n.clone().applyAxisAngle(tangents[i], turn));
  const sides = ups.map((u, i) => V3().crossVectors(tangents[i], u));
  const [p, side, high] = [V3(), V3(), V3()];
  return (t, a, lift) => {
    const s = clamp(t, 0, 1) * STEPS;
    const i = Math.min(STEPS - 1, Math.floor(s));
    const k = s - i;
    const r = radius(s / STEPS, a) + lift;
    p.lerpVectors(centres[i], centres[i + 1], k)
      .addScaledVector(side.lerpVectors(sides[i], sides[i + 1], k), Math.cos(a) * r * flatten)
      .addScaledVector(high.lerpVectors(ups[i], ups[i + 1], k), Math.sin(a) * r);
    return { frame, x: p.x, y: p.y, z: p.z, rest: 0 };
  };
}

interface ScaleStyle {
  /** Scales in a full turn, and their spacing along as a fraction of the length. */
  around: number;
  pitch: (t: number) => number;
  /** Length and width of a scale relative to its spacing. Above 1 they overlap. */
  long: number;
  wide: number;
  /** How far the tip stands off, and the height of the ridge down the middle. */
  lift: (t: number) => number;
  keel: number;
  paint: (t: number, a: number) => Paint | null;
  from?: number;
  to?: number;
  /** Facets each way: 4, or 2 for small ones. */
  facets?: 2 | 4;
}

/** Half-width of a scale from root to tip. */
const OUTLINE = [0.72, 0.98, 1, 0.78, 0.1];

export class Sculpture {
  private position: number[] = [];
  private frame: number[] = [];
  private uv: number[] = [];
  private colour: number[] = [];
  private finish: number[] = [];
  private index: number[] = [];
  /** The same shapes through every other point, a quarter of the triangles. */
  private coarse: number[] = [];
  private rest: number[] = [];
  private seams: [number, number][] = [];

  constructor(private rng: Rng) {}

  private add(s: Spot, u: number, v: number, p: Paint) {
    this.position.push(s.x, s.y, s.z);
    this.rest.push(s.rest);
    this.frame.push(s.frame);
    this.uv.push(u, v);
    const hue = p.hue - Math.floor(p.hue);
    this.colour.push(hue * 255, clamp(p.sat, 0, 1) * 255, clamp(p.light, 0, 1) * 255, clamp(p.film, 0, 1) * 255);
    this.finish.push(clamp(p.rough, 0, 1) * 255, clamp(p.metal, 0, 1) * 255, clamp(p.open, 0, 1) * 255, clamp(p.grain, 0, 1) * 255);
  }

  /** A sheet of points. `flip` turns it inside out. */
  grid(nu: number, nv: number, at: (u: number, v: number) => { spot: Spot; paint: Paint; uv?: [number, number] }, flip = false) {
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const { spot, paint, uv = [i / nu, j / nv] } = at(i / nu, j / nv);
        this.add(spot, uv[0], uv[1], paint);
      }
    const first = this.frame.length - (nu + 1) * (nv + 1);
    const join = (index: number[], step: number) => {
      for (let i = step; i <= nu; i += step)
        for (let j = step; j <= nv; j += step) {
          const c = first + i * (nv + 1) + j;
          const [a, b, d] = [c - step * (nv + 1) - step, c - step * (nv + 1), c - step];
          if (flip) index.push(a, b, d, b, c, d);
          else index.push(a, d, b, b, d, c);
        }
    };
    join(this.index, 1);
    join(this.coarse, nu % 2 || nv % 2 ? 1 : 2);
  }

  /** Plain skin over a whole surface. `metres` is its size, so the texture keeps its scale. */
  skin(surface: Surface, nt: number, na: number, metres: [along: number, around: number], paint: (t: number, a: number) => Paint, sink = 0) {
    const start = this.frame.length;
    for (let i = 0; i <= nt; i++) this.seams.push([start + i * (na + 1), start + i * (na + 1) + na]);
    this.grid(nt, na, (u, v) => {
      const a = v * TAU;
      return { spot: surface(u, a, -sink), paint: paint(u, a), uv: [u * metres[0], v * metres[1]] };
    });
  }

  /** Overlapping scales in staggered rows, tips pointing along `t`. `paint` returns null where there are none. */
  scales(surface: Surface, style: ScaleStyle) {
    const { around, pitch, long, wide, lift, keel, paint, from = 0, to = 1, facets = 4 } = style;
    const { rr } = this.rng;
    const half = (TAU / around / 2) * wide;
    for (let t = from, row = 0; t < to; t += pitch(t), row++)
      for (let k = 0; k < around; k++) {
        const a = ((k + (row % 2) / 2) / around) * TAU;
        const base = paint(t, a);
        if (!base) continue;
        const [grow, tip, tone, hue] = [rr(0.92, 1.08), lift(t) * rr(0.7, 1.35), rr(0.8, 1.18), rr(-0.022, 0.022)];
        const own = { ...base, hue: base.hue + hue, light: base.light * tone };
        const length = pitch(t) * long * grow;
        const jog = rr(-0.08, 0.08) * half;
        this.grid(facets, facets, (u, v) => {
          const x = v * 2 - 1;
          const crown = 1 - Math.abs(x);
          const up = tip * (u * 1.25 - 0.25) - tip * 0.55 * x * x + keel * tip * crown * crown * (0.4 + 0.6 * u);
          return {
            spot: surface(t + u * length, a + jog + x * half * OUTLINE[u * 4], up),
            // Roots are tucked under the row above; edges are worn paler.
            paint: shade(own, 0.22 + 0.78 * Math.min(1, u * 1.9), 0.72 + 0.3 * u + 0.16 * Math.abs(x) * u),
            uv: [t * 8 + u * 0.12, a + x * 0.1],
          };
        });
      }
  }

  /** A thin sheet with two faces, `thick` apart. `at` answers for a point on the middle, moved outwards by its third value. */
  sheet(nu: number, nv: number, thick: number, at: (u: number, v: number, out: number) => { spot: Spot; paint: Paint; uv?: [number, number] }) {
    this.grid(nu, nv, (u, v) => at(u, v, thick / 2));
    this.grid(nu, nv, (u, v) => at(u, v, -thick / 2), true);
  }

  /** Smooth tapering spike: horns, teeth and claws. `rings` cuts growth ridges into it. */
  spike(frame: number, points: THREE.Vector3[], girth: (t: number) => number, paint: (t: number) => Paint, o: { rings?: number; flatten?: number; nt?: number; na?: number } = {}) {
    const { rings = 0, flatten = 1, nt = 10, na = 8 } = o;
    const ridge = (t: number) => (rings ? 1 - 0.13 * Math.pow(Math.abs(Math.sin(t * rings * Math.PI)), 6) * (1 - t) : 1);
    const surface = rigidTube(frame, points, (t) => girth(t) * ridge(t), flatten);
    this.skin(surface, nt, na, [0.6, 0.3], (t) => shade(paint(t), rings ? 0.45 + 0.55 * ((ridge(t) - 0.87) / 0.13) : 1));
  }

  /** The finished shape, and a lighter version of it for shadows and slower machines. They share their points. */
  geometry() {
    const g = new THREE.BufferGeometry();
    const position = new THREE.Float32BufferAttribute(this.position, 3);
    g.setIndex(this.index);
    g.setAttribute('position', this.stretched());
    g.computeVertexNormals();
    this.closeSeams(g.attributes.normal);
    g.setAttribute('normal', packNormals(g.attributes.normal));
    g.setAttribute('position', position);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aFrame', new THREE.Float32BufferAttribute(this.frame, 1));
    g.setAttribute('aColour', new THREE.Uint8BufferAttribute(this.colour, 4, true));
    g.setAttribute('aFinish', new THREE.Uint8BufferAttribute(this.finish, 4, true));
    const coarse = new THREE.BufferGeometry();
    Object.assign(coarse.attributes, g.attributes);
    coarse.setIndex(this.coarse);
    return { fine: g, coarse };
  }

  /** The body pulled out straight, which is enough to tell which way every surface faces. */
  private stretched() {
    const p = Float32Array.from(this.position);
    this.rest.forEach((z, i) => (p[i * 3 + 2] += z));
    return new THREE.BufferAttribute(p, 3);
  }

  /** Where skin wraps round to meet itself, both edges face the same way, so no join shows. */
  private closeSeams(normal: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
    const [a, b] = [V3(), V3()];
    for (const [i, j] of this.seams) {
      a.fromBufferAttribute(normal, i).add(b.fromBufferAttribute(normal, j)).normalize();
      normal.setXYZ(i, a.x, a.y, a.z);
      normal.setXYZ(j, a.x, a.y, a.z);
    }
  }
}

function packNormals(normal: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const packed = new Int8Array(normal.count * 4);
  for (let i = 0; i < normal.count; i++) packed.set([normal.getX(i) * 127, normal.getY(i) * 127, normal.getZ(i) * 127], i * 4);
  return new THREE.BufferAttribute(packed, 4, true);
}
