/** THE NEST: a mossy hollow with a brood clump and honey pots. */
import * as THREE from 'three';
import { scene } from '../scene';
import './ground';
import './bedding';

export { NEST_SCALE, nest } from './rig';
export { pots } from './pots';
export { emitPollen, movePollen } from './pollen';

/** Warmth given off by the comb. */
export const glow = new THREE.PointLight(0xffa040, 1.6, 9, 2);
glow.position.set(0, 0.6, 0);
scene.add(glow);
