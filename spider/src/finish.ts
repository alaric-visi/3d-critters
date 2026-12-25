/**
 * FINISH
 * Which look the spider and its silk wear. Everything that depends on it is decided here, once, at load.
 * Add ?finish=natural or ?finish=iridescent to the address to try the other one.
 */
import { lerp, mixTint, tint, type Tint } from './utils';

type Finish = 'iridescent' | 'natural';
/** The look when the address does not ask for one. */
const finish: Finish = 'iridescent';

const FINISHES: readonly string[] = ['iridescent', 'natural'] satisfies Finish[];
const asked = new URLSearchParams(location.search).get('finish') ?? '';
export const iridescent = (FINISHES.includes(asked) ? asked : finish) === 'iridescent';

export interface Paint extends Tint {
  /** Iridescent: how far the colour drifts and shifts with viewing angle. Natural: how much light seeps through. */
  glow: number;
}

/** Colour of a body part in the chosen finish. `hue` and `light` belong to the iridescent one. */
export const shell = (hue: number, light: number, natural: number, seep = 0.15): Paint =>
  iridescent ? { hue, sat: 0.85, light, glow: 1 } : { ...tint(natural), glow: seep };

/** Colour of a part that looks the same in both finishes. */
export const plain = (natural: number): Paint => ({ ...tint(natural), glow: 0 });

/** Part of the way from one colour to another. */
export const mixPaint = (a: Paint, b: Paint, t: number): Paint => ({ ...mixTint(a, b, t), glow: lerp(a.glow, b.glow, t) });

/** Bleached towards white without passing through other colours. */
export const bleach = (paint: Paint, by: number): Paint => ({ ...paint, sat: lerp(paint.sat, 0.3, by), light: lerp(paint.light, 0.88, by), glow: lerp(paint.glow, paint.glow * 0.35, by) });

/** The same colour, lighter or darker. */
export const dim = (paint: Paint, by: number): Paint => ({ ...paint, light: paint.light * by });
