/** Camera and input: drag to look around, scroll or pinch to zoom, slow orbit when left alone. */
import type * as THREE from 'three';
import { heightAt } from './garden/ground';
import { camera, canvas, fitView } from './scene';
import { V3, clamp, ease, ramp, reduceMotion } from './utils';

const ZOOM = { near: 0.8, far: 14 };
/** Closer than this, the camera turns from the whole animal to its face. */
const FACE_FROM = 2.2;
const ORBIT_SPEED = 0.05;
/** The camera stays at least this far above the ground. */
const HEADROOM = 0.12;
const NARROW_SCREEN = 480;

/** The camera eases towards the `t` values; `auto` is the slow orbit. */
const cam = { dist: 4.6, yaw: 0.6, pitch: 0.55, tYaw: 0.6, tPitch: 0.55, tDist: 4.6, auto: 0 };
const centre = V3(-1.3, 0, 0.6);
const target = V3();

const pointers = new Map<number, { x: number; y: number }>();
let pinch = 0;
const zoom = (by: number) => (cam.tDist = clamp(cam.tDist + by, ZOOM.near, ZOOM.far));

canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  pinch = 0;
});
canvas.addEventListener('pointermove', (e) => {
  const last = pointers.get(e.pointerId);
  if (!last) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const gap = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) zoom((pinch - gap) * 0.015);
    pinch = gap;
    return;
  }
  cam.tYaw -= (e.clientX - last.x) * 0.006;
  cam.tPitch = clamp(cam.tPitch + (e.clientY - last.y) * 0.005, 0.06, 1.4);
});
const release = (e: PointerEvent) => {
  pointers.delete(e.pointerId);
  pinch = 0;
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    zoom(e.deltaY * 0.006);
  },
  { passive: false },
);

function fit() {
  fitView();
  if (innerWidth < NARROW_SCREEN) cam.tDist = Math.max(cam.tDist, 7);
}
addEventListener('resize', fit);
fit();

/** Follows `animal`, and `face` when close. Returns the middle of the view. */
export function moveCamera(dt: number, animal: THREE.Vector3, face: THREE.Vector3) {
  if (!pointers.size && !reduceMotion) cam.auto += dt * ORBIT_SPEED;
  const k = ease(5, dt);
  cam.yaw += (cam.tYaw - cam.yaw) * k;
  cam.pitch += (cam.tPitch - cam.pitch) * k;
  cam.dist += (cam.tDist - cam.dist) * k;
  centre.lerp(animal, ease(1.2, dt));
  target.lerpVectors(centre, face, ramp(FACE_FROM, ZOOM.near, cam.dist));
  const yaw = cam.yaw + cam.auto;
  const flat = Math.cos(cam.pitch) * cam.dist;
  camera.position.set(target.x + Math.sin(yaw) * flat, target.y + Math.sin(cam.pitch) * cam.dist, target.z + Math.cos(yaw) * flat);
  camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + HEADROOM);
  camera.lookAt(target);
  return centre;
}
