/** THE BEETLE. Set `intent` to say what she should do, then call `update` once a frame. */
import './skin';
import { moveLegs } from './gait';
import { lookYaw, mouth, poseHead } from './head';
import { CYCLE, intent, stride } from './motion';
import { poseBody } from './pose';

export { intent, mouth };

export function update(dt: number, t: number) {
  stride.cycles += (intent.speed * dt) / CYCLE;
  poseBody(dt, t, lookYaw());
  poseHead(dt, t);
  moveLegs(dt);
}
