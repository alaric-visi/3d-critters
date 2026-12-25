/** The skeleton everything hangs from, and the finish most hard parts share. */
import { group } from '../geometry';
import type { HairStyle } from '../hair';
import { scene } from '../scene';
import { surface } from '../surface';
import { hornRelief, scaleTile } from '../textures';
import { V3 } from '../utils';

/** World pose. */
export const fly = group(scene);
fly.scale.setScalar(0.7);
/** Flight bob. */
export const body = group(fly);
/** Parts built for the right side and hung here come out on the left. */
const mirrored = group(body);
mirrored.scale.x = -1;
export const sides = [body, mirrored];
export const head = group(body, V3(0, 0.16, 0.84));

/** Scales cover the body and legs as well as the wings. Negative, so their free ends point towards the tail. */
export const scaly = surface({ drift: true, relief: { texture: scaleTile().shape, scale: -1.7, strength: -0.5 }, env: 1.1 });
/** Bare parts: claws and tongue. */
export const horn = surface({ drift: true, relief: { texture: hornRelief(), scale: 6, strength: 0.4 }, env: 1.1 });

export const PILE: HairStyle = { drift: true, curl: 0.22, rootShade: 0.25, coat: 0.72, shine: 0.2, sway: 0.1, thinFrom: 1.8 };
