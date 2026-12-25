/** Where the coneflower stands, and the finishes its parts share. */
import { group } from '../geometry';
import { scene } from '../scene';
import { surface } from '../surface';
import { fibreRelief } from '../textures';
import { V3 } from '../utils';

/** Sways about the head, which sits at its origin. */
export const flower = group(scene, V3(0, -0.6, 0));

/** The cone is half an egg this wide and tall, resting this far below the origin. */
export const CONE = { radius: 0.55, height: 0.3, base: -0.3 };
/** Height of the bare cone at a distance from the middle. */
export const coneTop = (r: number) => CONE.base + CONE.height * Math.sqrt(Math.max(0, 1 - (r / CONE.radius) ** 2));

export const plant = surface({ relief: { texture: fibreRelief(), scale: 2.2, strength: 0.5 }, env: 0.8 });

export const STEM_CURVE = [V3(0, -0.3, 0), V3(0.04, -2, 0.02), V3(0.2, -5, 0.1), V3(0.45, -11, 0.25)];
