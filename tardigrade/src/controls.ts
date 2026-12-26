/** CAMERA / INPUT: drag to look around, scroll or pinch to zoom, slow orbit when left alone. */
import { heightAt } from './leaf/shape';
import { NARROW, camera, canvas, fitView } from './scene';
import { V3, clamp, ease, reduceMotion } from './utils';
import { uScroll } from './world';

const ZOOM = { near: 1.9, far: 13 };
const PITCH = { low: 0.02, high: 1.4 };
const ORBIT_SPEED = 0.05;
const TARGET = V3(0, 0.48, 0.1);
/** Keeps the camera out of the leaf. */
const CLEARANCE = 0.3;

/** The camera eases towards the `t` values; `auto` is the slow orbit. */
const cam = { dist: 4.7, yaw: 0.85, pitch: 0.24, tDist: 4.7, tYaw: 0.85, tPitch: 0.24, auto: 0 };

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

function fit() {
  fitView();
  if (innerWidth < NARROW) cam.tDist = Math.max(cam.tDist, 8);
}
addEventListener('resize', fit);
fit();

export function moveCamera(dt: number) {
  if (!pointers.size && !reduceMotion) cam.auto += dt * ORBIT_SPEED;
  const k = ease(5, dt);
  cam.yaw += (cam.tYaw - cam.yaw) * k;
  cam.pitch += (cam.tPitch - cam.pitch) * k;
  cam.dist += (cam.tDist - cam.dist) * k;
  const yaw = cam.yaw + cam.auto;
  const flat = Math.cos(cam.pitch) * cam.dist;
  const { position } = camera;
  position.set(Math.sin(yaw) * flat, Math.sin(cam.pitch) * cam.dist, Math.cos(yaw) * flat).add(TARGET);
  position.y = Math.max(position.y, heightAt(position.x, position.z + uScroll.value) + CLEARANCE);
  camera.lookAt(TARGET);
}
