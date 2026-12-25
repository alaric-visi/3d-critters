/** The skeleton everything hangs from, and the finish most hard parts share. */
import * as THREE from 'three';
import { group } from '../geometry';
import { scene } from '../scene';
import { surface } from '../surface';
import { shellRelief } from '../textures';
import { V3 } from '../utils';

/** World pose. */
export const bee = group(scene);
bee.scale.setScalar(0.55);
/** Bob and vibration. */
export const body = group(bee);
/** Parts built for the right side and hung here come out on the left. */
const mirrored = group(body);
mirrored.scale.x = -1;
export const sides = [body, mirrored];
export const abdomen = group(body, V3(0, 0, 0.2));

export const SHELL = 0x1b140f;
export const CLAW = 0x4a2c16;
export const BLACK = 0x17120d;
export const AMBER = 0x9a621c;
export const shell: THREE.Material = surface({ relief: { texture: shellRelief(), scale: 5, strength: 0.5 } });
