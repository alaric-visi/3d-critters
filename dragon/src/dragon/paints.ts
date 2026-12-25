/** The dragon's colours and finishes. */
import type { Paint } from './sculpt';

const base = { film: 0.7, rough: 0.34, metal: 0.42, open: 1, grain: 0.35 };
export const SCALE: Paint = { ...base, hue: 0, sat: 0.86, light: 0.46 };
export const CREASE: Paint = { ...base, hue: 0, sat: 0.7, light: 0.16, film: 0.4, rough: 0.6, metal: 0.1, open: 0.5, grain: 1 };
export const PLATE: Paint = { ...base, hue: 0.09, sat: 0.62, light: 0.62, film: 0.45, rough: 0.36, metal: 0.25, grain: 0.3 };
export const FIN: Paint = { ...base, hue: 0.58, sat: 0.85, light: 0.44, film: 0.9, rough: 0.38, metal: 0.3 };
export const BONE: Paint = { ...base, hue: 0.46, sat: 0.8, light: 0.4, film: 0.8, rough: 0.36, metal: 0.35, grain: 0.7 };
export const HORN: Paint = { hue: 0.095, sat: 0.32, light: 0.62, film: 0.12, rough: 0.38, metal: 0, open: 1, grain: 0.35 };
export const TOOTH: Paint = { hue: 0.12, sat: 0.35, light: 0.83, film: 0, rough: 0.22, metal: 0, open: 1, grain: 0.1 };
export const CLAW: Paint = { hue: 0.7, sat: 0.3, light: 0.17, film: 0.3, rough: 0.2, metal: 0.3, open: 1, grain: 0.15 };
export const MOUTH: Paint = { hue: 0.985, sat: 0.6, light: 0.3, film: 0, rough: 0.28, metal: 0, open: 0.75, grain: 0.7 };
export const TONGUE: Paint = { hue: 0.98, sat: 0.55, light: 0.46, film: 0, rough: 0.3, metal: 0, open: 0.9, grain: 0.9 };
