/** BEHAVIOUR: one step of the simulation. */
import { moveSurroundings } from '../environment';
import { movePlace } from '../ground';
import { stepFeet } from './gait';
import { motion, move, type Footing } from './motion';
import { pose } from './pose';

/** Short enough for the jump, which is over in a third of a second, to play out alike at any frame rate. */
const LONGEST_STEP = 1 / 90;
let footing: Footing = { settled: true, stretch: 0 };

export function update(dt: number, t: number) {
  const steps = Math.ceil(dt / LONGEST_STEP);
  for (let i = 1; i <= steps; i++) {
    const step = dt / steps;
    move(step, footing);
    footing = stepFeet(step);
    pose(step, t - dt + i * step);
  }
  const { place, heading, rise } = motion;
  movePlace(place.x, place.z, heading, rise);
  moveSurroundings(place.x, place.z, heading, Math.max(0, rise));
}
