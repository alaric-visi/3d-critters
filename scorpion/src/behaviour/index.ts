/** Runs one step of the story: decide, place the feet, then pose everything that hangs from them. */
import { moveFlakes } from '../ground';
import { scorpion } from '../scorpion';
import { V3, ease } from '../utils';
import { stepFeet } from './gait';
import { motion, move } from './motion';
import { carryBody, poseArms, poseDetails, poseLegs, poseTail } from './pose';
import { carryPrey, prey } from './prey';

export function update(dt: number, t: number) {
  move(dt, t);
  stepFeet(dt);
  carryBody(dt, t);
  scorpion.updateMatrixWorld(true);
  carryPrey(dt, t);
  poseLegs();
  poseArms(dt, t);
  poseTail(dt, t);
  poseDetails(t);
  moveFlakes(dt);
}

const wanted = V3();
/** What to look at: the scorpion, leaning towards a cricket when there is one. Eases there. */
export const focus = V3(0, 0.8, 0);
export function moveFocus(dt: number) {
  // Midway along the animal, tail included.
  wanted.set(motion.x, scorpion.position.y + 0.45, motion.z);
  if (['crouch', 'hop', 'singing'].includes(prey.mode)) wanted.lerp(prey.at, 0.3);
  focus.lerp(wanted, ease(1.6, dt));
}
