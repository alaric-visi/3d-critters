/** Entry point: assembles the scene in order and runs the frame loop. */
import * as THREE from 'three';
import './style.css';
// Modules build their part of the scene when first imported, and the seeded random generator
// is shared, so this import order is significant.
import { rr, reduceMotion } from './utils';
import { camera, renderer, scene } from './scene';
import { U_TIME } from './iridescence';
import './helpers';
import { S } from './mossLeaf';
import './waterFilm';
import './microFlora';
import './textures';
import { buildBody, LEGS, legHome } from './tardigrade';
import './lights';
import { update } from './behaviour';
import { dragging, cam, camTarget } from './controls';

const clock = new THREE.Clock();
let time = 0,
  TS = 1;
buildBody();
LEGS.forEach((L) => {
  legHome(L, L.toe);
  L.toe.z += rr(-0.15, 0.15);
});
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 1 / 30) * TS;
  time += dt;
  U_TIME.value = time;
  update(dt, time);
  if (!dragging && !reduceMotion) cam.auto += dt * 0.05;
  cam.yaw += (cam.tYaw - cam.yaw) * 0.08;
  cam.pitch += (cam.tPitch - cam.pitch) * 0.08;
  cam.dist += (cam.tDist - cam.dist) * 0.08;
  const y = cam.yaw + cam.auto,
    p = cam.pitch;
  camera.position.set(
    camTarget.x + Math.sin(y) * Math.cos(p) * cam.dist,
    camTarget.y + Math.sin(p) * cam.dist,
    camTarget.z + Math.cos(y) * Math.cos(p) * cam.dist,
  );
  const gy = S(camera.position.x) + 0.3;
  if (camera.position.y < gy) camera.position.y = gy;
  camera.lookAt(camTarget);
  renderer.render(scene, camera);
}
frame();
