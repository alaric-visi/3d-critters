/** CAMERA / INPUT: drag to look around, scroll or pinch to zoom, slow orbit when left alone. */
import type * as THREE from 'three';
import { camera, canvas } from './scene';
import { heightAt } from './ground';
import { clamp, ease, reduceMotion } from './utils';

const ZOOM = { near: 2.4, far: 16 };
const PITCH = { low: 0.04, high: 1.4 };
/** Closest the camera comes to the clay. */
const CLEARANCE = 0.3;

/** The camera eases towards the `t` values; `auto` is the slow orbit. */
const cam = { dist: 7, yaw: 0.75, pitch: 0.3, tDist: 7, tYaw: 0.75, tPitch: 0.3, auto: 0 };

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
    if (pinch) zoom((pinch - gap) * 0.02);
    pinch = gap;
    return;
  }
  cam.tYaw -= (e.clientX - last.x) * 0.006;
  cam.tPitch = clamp(cam.tPitch + (e.clientY - last.y) * 0.005, PITCH.low, PITCH.high);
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

export function moveCamera(dt: number, focus: THREE.Vector3) {
  if (!pointers.size && !reduceMotion) cam.auto += dt * 0.05;
  const k = ease(5, dt);
  cam.yaw += (cam.tYaw - cam.yaw) * k;
  cam.pitch += (cam.tPitch - cam.pitch) * k;
  cam.dist += (cam.tDist - cam.dist) * k;
  const yaw = cam.yaw + cam.auto;
  const flat = Math.cos(cam.pitch) * cam.dist;
  camera.position.set(focus.x + Math.sin(yaw) * flat, focus.y + Math.sin(cam.pitch) * cam.dist, focus.z + Math.cos(yaw) * flat);
  camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + CLEARANCE);
  camera.lookAt(focus);
}
