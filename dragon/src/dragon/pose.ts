/** Everything `behaviour` decides about the dragon's bearing from moment to moment, and the parts here obey. */
import * as THREE from 'three';
import { SIDES, V3 } from '../utils';

/** Local +z is forwards and +y up, with the origin at the shoulders. */
export const root = new THREE.Group();

export const pose = {
  /** 0 stretched out in flight, 1 perched. */
  perched: 0,
  undulation: 1,
  turn: 0,
  climb: 0,
  breath: 0,
  crouch: 0,
  neckLift: 0,
  tailSway: 0,
  jaw: 0,
};

export const wings = SIDES.map((side) => ({ side: -side, fold: 0, raise: 0, lag: 0, billow: 0, pitch: 0 }));
export type Wing = (typeof wings)[number];

export const legs = [true, false].flatMap((front) =>
  SIDES.map((side) => ({
    front,
    side,
    /** Where the foot stands, in the world. */
    plant: V3(),
    /** 0 tucked in flight, 1 standing on the plant. */
    standing: 0,
    grip: 0,
  })),
);
export type Leg = (typeof legs)[number];
