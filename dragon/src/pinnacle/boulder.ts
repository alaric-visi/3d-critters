/** The boulder the dragon breathes fire on. It heats from the cracks outwards. */
import * as THREE from 'three';
import { scene } from '../scene';
import { makeRng, V3 } from '../utils';
import { rockMaterial } from './rock';
import { PERCH_BEARING, summitHeight } from './shape';
import { stoneGeometry } from './stone';

const SIZE = V3(0.6, 0.45, 0.66);
const bearing = PERCH_BEARING + 0.75;
const [x, z] = [Math.cos(bearing) * 2.4, Math.sin(bearing) * 2.4];

export const boulderAt = V3(x, summitHeight(x, z) + SIZE.y * 0.55, z);
const boulder = new THREE.Mesh(stoneGeometry(makeRng(611).rnd, 72, 48), rockMaterial({ hot: true }));
boulder.position.copy(boulderAt);
boulder.scale.copy(SIZE);
boulder.rotation.y = 2.2;
boulder.castShadow = boulder.receiveShadow = true;
scene.add(boulder);
