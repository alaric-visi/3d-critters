/** Entry point: runs the frame loop. */
import './style.css';
import { moveFloor } from './environment';
import './log/bark';
import './log/fungi';
import './log/moss';
import './motes';
import { movePieces } from './log/pieces';
import { update } from './behaviour';
import { moveCamera } from './controls';
import { watchFrameRate } from './quality';
import { uTime } from './scene';
import { drawFrame } from './view';
import { uScroll } from './world';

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
  movePieces(uScroll.value);
  moveFloor(uScroll.value);
  moveCamera(dt);
  drawFrame();
}
frame();
