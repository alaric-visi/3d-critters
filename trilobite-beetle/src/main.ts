/** Entry point: assembles the scene in order and runs the frame loop. */
import * as THREE from 'three';
import './style.css';
// Modules build their part of the scene when first imported, and the seeded random generator
// is shared, so this import order is significant.
import { reduceMotion, V3 } from './utils';
import { camera, renderer, scene } from './scene';
import { U_TIME } from './iridescence';
import './helpers';
import './textures';
import './beetle';
import './log';
import { update } from './behaviour';
import { dragging, cam } from './controls';

const clock = new THREE.Clock();
let time = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 1 / 30);
  time += dt;
  U_TIME.value = time;
  update(dt, time);
  if (!dragging && !reduceMotion) cam.auto += dt * 0.07;
  cam.yaw += (cam.tYaw - cam.yaw) * 0.08;
  cam.pitch += (cam.tPitch - cam.pitch) * 0.08;
  cam.dist += (cam.tDist - cam.dist) * 0.08;
  const y = cam.yaw + cam.auto,
    p = cam.pitch,
    tg = V3(0, 0.15, 0.1);
  camera.position.set(
    tg.x + Math.sin(y) * Math.cos(p) * cam.dist,
    tg.y + Math.sin(p) * cam.dist,
    tg.z + Math.cos(y) * Math.cos(p) * cam.dist,
  );
  camera.lookAt(tg);
  renderer.render(scene, camera);
}
frame();
