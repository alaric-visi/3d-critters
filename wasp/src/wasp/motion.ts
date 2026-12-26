/** What the wasp is asked to do, and where that leaves her body. `behaviour.ts` sets the intent; the rest of her works out how. */
import * as THREE from 'three';
import { V3 } from '../utils';

type Work = 'none' | 'scrape' | 'knead' | 'groom';
export const intent = {
  /** Where to be. Its height only counts in the air. */
  goal: V3(0, 1, 0),
  /** Way to face, or null to face the way she flies. */
  heading: null as number | null,
  /** Stand on the wood. */
  perch: false,
  /** Wings beating. */
  buzz: true,
  /** Legs bent, ready to spring: 0 to 1. */
  crouch: 0,
  work: 'none' as Work,
  /** Size of the ball of pulp: 0 to 1. */
  pulp: 0,
};

/** Middle of the thorax. */
export const body = {
  at: V3(1.6, 1.3, 1.2),
  velocity: V3(),
  acceleration: V3(),
  yaw: 0,
  turn: new THREE.Quaternion(),
  /** How much of her weight is on her feet: 0 flying, 1 standing. */
  weight: 0,
};

/** Where she is in a stroke of scraping: 0 reaching forward, rising to 1 as the jaws bite and pull back. */
export const stroke = {
  phase: 0,
  pull: 0,
  biting: false,
  /** How far her mouth is above where it should be. Her legs bend to close it. */
  gap: 0,
};
