/** Entry point: runs the frame loop. */
import './style.css';
import { updateEffects } from './behaviour/effects';
import { breath, flight, fly, isPerched } from './behaviour/flight';
import { updateStones } from './behaviour/stones';
import { moveCamera } from './controls';
import { poseDragon } from './dragon';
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
  fly(dt, uTime.value);
  poseDragon(uTime.value);
  updateEffects(dt, breath);
  updateStones(dt);
  moveCamera(dt, flight.at, isPerched());
  drawFrame();
}
frame();
