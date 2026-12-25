/** Entry point: runs the frame loop. */
import './style.css';
import './garden';
import { focus, moveFocus, update } from './behaviour';
import { moveCamera } from './controls';
import { lightAround } from './environment';
import { watchFrameRate } from './quality';
import { uTime } from './scene';
import { drawFrame, warmUp } from './view';

const LONGEST_STEP = 1 / 20;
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
  moveFocus(dt);
  moveCamera(dt, focus);
  lightAround(focus);
  drawFrame();
}
warmUp();
frame();
