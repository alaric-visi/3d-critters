/** The skeleton everything hangs from, and the two shell finishes most parts share. */
import * as THREE from 'three';
import { group } from '../geometry';
import { iriMat } from '../iridescence';
import { scene } from '../scene';
import { cuticleRelief, puncturedRelief } from '../textures';
import { V3 } from '../utils';

export const BODY_Y = 0.66;
export const body = group(scene, V3(0, BODY_Y, 0));

export const shell: THREE.Material = iriMat({
  painted: true,
  relief: { texture: cuticleRelief, scale: 8, strength: 0.32 },
});
export const pittedShell: THREE.Material = iriMat({
  painted: true,
  relief: { texture: puncturedRelief, scale: 3.2, strength: 0.75 },
});
