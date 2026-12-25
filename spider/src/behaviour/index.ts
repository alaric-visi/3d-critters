/** Runs one step of the story: decide, place the feet, then pose everything that hangs from them. */
import { spider } from '../spider';
import { V3, ease } from '../utils';
import { feet, stepFeet } from './gait';
import { motion, move } from './motion';
import { carryBody, poseLegs, poseMouth } from './pose';
import { spinSilk } from './spinning';
import { shakeWeb } from './tasks';

export function update(dt: number, t: number) {
  move(dt, t);
  stepFeet(dt, t);
  shakeWeb((pair, s) => feet.find(({ leg }) => leg.pair === pair && leg.s === s)!.toe);
  carryBody(dt, t);
  spider.updateMatrixWorld(true);
  poseLegs();
  poseMouth(dt, t);
  spinSilk(t);
}

const wanted = V3();
/** What to look at: between the hub and the spider. Eases there. */
export const focus = V3(0, -0.1, 0.1);
export function moveFocus(dt: number) {
  focus.lerp(wanted.set(motion.x * 0.55, motion.y * 0.55 - 0.05, 0.1), ease(1.2, dt));
}
