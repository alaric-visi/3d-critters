/** The hollow the nest sits in: its place in the world and the lie of the land. */
import { group } from '../geometry';
import { scene } from '../scene';
import { V3, bell, ramp } from '../utils';

export const NEST_SCALE = 0.72;
export const nest = group(scene, V3(0, -1.4, 0));
nest.scale.setScalar(NEST_SCALE);
// Other modules convert nest positions to world positions as they load.
nest.updateMatrixWorld();

/** Distance from the middle to the crest of the bank that shelters the nest. */
export const BANK = 4.4;

/** Height of the soil: level in the middle, a mossy bank around it, rolling ground beyond. */
export function soilY(x: number, z: number) {
  const r = Math.hypot(x, z);
  const roll = Math.sin(x * 0.7 + 1.3) * Math.cos(z * 0.6) * 0.5;
  const fine = (Math.sin(x * 1.9 - z * 1.3) * 0.25 + Math.sin(z * 2.7 + x) * 0.12) * ramp(12, 6, r);
  const bank = bell(r - BANK, 1.15) * (0.75 + 0.35 * (roll + fine));
  return bank + ramp(1.8, 4, r) * 0.12 * (roll + fine) + ramp(6, 14, r) * 0.4 * roll;
}
