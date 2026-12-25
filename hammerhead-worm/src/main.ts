/** Entry point: runs the frame loop. */
import './style.css';
import './garden/litter';
import { moveCamera } from './controls';
import { lightAround } from './environment';
import { rainOn } from './garden/rain';
import { focus, update } from './hunt';
import { watchFrameRate } from './quality';
import { uTime } from './scene';
import { drawFrame } from './view';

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
  const { animal, face } = focus();
  const centre = moveCamera(dt, animal, face);
  lightAround(centre);
  rainOn(centre);
  drawFrame();
}
frame();
