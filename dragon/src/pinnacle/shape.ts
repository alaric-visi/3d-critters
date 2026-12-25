/** The bare form of the pinnacle, as formulas. The dragon's feet and tumbling stones rest on this. */
import { clamp } from '../utils';

/** Radius of the cliff at height `y` (0 at the summit, falling away below) and bearing `a`. */
export const cliffRadius = (y: number, a: number) =>
  3.0 +
  Math.max(0, -y) * 0.17 +
  0.38 * Math.sin(3 * a + y * 0.3) +
  0.22 * Math.sin(7 * a - y * 0.45) +
  0.1 * Math.sin(13 * a + y * 1.1) +
  0.12 * Math.sin(y * 1.7 + a * 2);

/** Height of the summit at a point, rounding off towards the rim. */
export const summitHeight = (x: number, z: number) =>
  0.16 * Math.sin(x * 1.6 + 0.4) * Math.sin(z * 1.3) +
  0.09 * Math.sin(x * 3.1 - z * 2.7) +
  0.05 * Math.sin(x * 6.3 + z * 5.1) -
  0.6 * Math.pow(clamp(Math.hypot(x, z) / cliffRadius(0, Math.atan2(z, x)), 0, 1.2), 6);

/** Bearing the dragon faces when perched, roughly towards where the camera starts. */
export const PERCH_BEARING = Math.atan2(0.55, 0.83);
