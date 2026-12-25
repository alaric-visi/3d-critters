/** Entry point: assembles the scene in order and runs the frame loop. */
import * as THREE from 'three';
import './style.css';
// Modules build their part of the scene when first imported, and the seeded random generator
// is shared, so this import order is significant.
import { V3, reduceMotion } from './utils';
import { camera, renderer, scene } from './scene';
import { U_TIME } from './iridescence';
import './helpers';
import './textures';
import { wasp } from './wasp';
import './fence';
import { update } from './behaviour';
import { camTarget, dragging, cam } from './controls';

const clock = new THREE.Clock();
let time = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 1 / 30);
  time += dt;
  U_TIME.value = time;
  update(dt, time);
  camTarget.lerp(V3(0, 0.3, 0).lerp(wasp.position, 0.6), 1 - Math.exp(-dt * 1.6));
  if (!dragging && !reduceMotion) cam.auto += dt * 0.08;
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
  camera.lookAt(camTarget);
  renderer.render(scene, camera);
}
frame();
