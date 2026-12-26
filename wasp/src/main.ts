/** Entry point: runs the frame loop. */
import './style.css';
import { lightFollows } from './environment';
import './fence/moss';
import './fence/wood';
import './grass';
import './motes';
import { update } from './behaviour';
import { moveCamera } from './controls';
import { watchFrameRate } from './quality';
import { uTime } from './scene';
import { drawFrame } from './view';
import { body } from './wasp';

const LONGEST_STEP = 1 / 30;
let last = performance.now();

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  const elapsed = now - last;
  last = now;
  watchFrameRate(elapsed);
  const dt = Math.min(elapsed / 1000, LONGEST_STEP);
  uTime.value += dt;
  update(dt, uTime.value);
  lightFollows(body.at);
  moveCamera(dt);
  drawFrame();
}
frame();
