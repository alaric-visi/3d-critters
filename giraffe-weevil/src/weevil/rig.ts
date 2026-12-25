/** The skeleton everything hangs from, and the finishes most parts share. */
import { group } from '../geometry';
import { shellMaterial } from '../iridescence';
import { scene } from '../scene';
import { cuticleRelief, puncturedRelief } from '../textures';
import { V3 } from '../utils';

/** Height the body is carried at. */
export const BODY_Y = 0.3;
/** Moves along the leaf. */
export const weevil = group(scene);
/** Bobs and leans within it. */
export const body = group(weevil, V3(0, BODY_Y, 0));

export const shell = shellMaterial({ relief: { texture: cuticleRelief, scale: 7, strength: 0.3 } });
export const pittedShell = shellMaterial({ relief: { texture: puncturedRelief, scale: 5, strength: 0.55 } });

/** The dark, glossy blue-black of the body, in two shades. */
export const INK = { hue: 0.62, light: 0.22, rough: 0.26, metal: 0.65 };
export const INK_2 = { hue: 0.7, light: 0.26, rough: 0.28, metal: 0.6 };
export const JOINT = { hue: 0.64, light: 0.2, iri: 0.6, rough: 0.34 };
export const CLAW = { hue: 0.02, sat: 0.4, light: 0.06, iri: 0.1, rough: 0.25, metal: 0.4, relief: 0 };
export const PAD = { hue: 0.1, sat: 0.6, light: 0.5, iri: 0.4, rough: 0.65, metal: 0.1 };
/** Fine golden bristles. */
export const SETA = { hue: 0.1, sat: 0.5, light: 0.5, iri: 0.4 };
