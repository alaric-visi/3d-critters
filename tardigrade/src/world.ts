/** Values that the leaf, the water and the animal share. Shaders read these same objects. */
import { V3 } from './utils';

/** How far the leaf has passed under the animal. */
export const uScroll = { value: 0 };
/** Height of the water where nothing disturbs it. */
export const uLevel = { value: 0 };
/** How wet the leaf is: 0 dry, 1 under water. */
export const uWet = { value: 1 };
/** Feet, for the shade beneath them: x, z, and height above the leaf. */
export const FEET = 8;
export const uFeet = { value: Array.from({ length: FEET }, () => V3()) };
/** The body seen from above: half its width and length, and how dark a shade it casts. */
export const uShade = { value: V3(0.6, 1.4, 0.5) };
