/** THE TARDIGRADE. Set `intent` to say what it should do, then call `update` once a frame. */
import './claws';
import './skin';
import { gaitPhase, legs, moveLegs, placeLegs } from './gait';
import { intent, uFullness } from './motion';
import { showOrgans } from './organs';
import { mouth, poseBody, throat } from './pose';

export { intent, mouth, throat };

export function update(dt: number, t: number, landed: (x: number, s: number) => void) {
  uFullness.value = intent.fullness;
  moveLegs(dt, landed);
  poseBody(dt, t, gaitPhase(), legs);
  placeLegs(t);
  showOrgans();
}
