/** THE WASP. Set `intent` to say what she should do, then call `update` once a frame. */
import './skin';
import { moveLegs } from './gait';
import { mouth, moveHead, moveStroke } from './head';
import { body, intent, stroke } from './motion';
import { moveBody } from './pose';
import { moveWings } from './wings';

export { body, intent, mouth, stroke };

export function update(dt: number, t: number) {
  moveStroke(dt);
  moveBody(dt, t);
  moveHead(dt, t);
  moveLegs(dt, t);
  moveWings(dt, intent.buzz ? 1 : 0);
}
