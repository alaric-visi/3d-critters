/** Entry point: runs the frame loop. */
import './style.css';
import { updateGliders } from './aggregate/gliders';
import { updateSnowball } from './aggregate/snowball';
import { sortBodies } from './bodies';
import { updateBubbles } from './bubbles';
import { updateChains } from './colonies/chains';
import { updateDrifters } from './colonies/drifters';
import { moveCamera } from './controls';
import { updateHero } from './hero';
import { focusAt } from './ocean';
import { watchFrameRate } from './quality';
import { camera, uTime } from './scene';
import { drawFrame } from './view';

/** Slower frames than this slow the animation rather than making it jump. */
const LONGEST_STEP = 1 / 30;
const updates = [updateHero, updateBubbles, updateChains, updateDrifters, updateSnowball, updateGliders];
let last = performance.now();

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  const elapsed = now - last;
  last = now;
  watchFrameRate(elapsed);
  const dt = Math.min(elapsed / 1000, LONGEST_STEP);
  uTime.value += dt;
  moveCamera(dt);
  focusAt(camera.position.length());
  updates.forEach((update) => update(dt, uTime.value));
  sortBodies();
  drawFrame();
}
frame();
