/** CAMERA / INPUT: drag to look around, scroll or pinch to zoom, a slow swing round the front of the web when left alone. */
import type * as THREE from 'three';
import { camera, canvas, uTime } from './scene';
import { clamp, ease, reduceMotion } from './utils';

const ZOOM = { near: 2, far: 22 };
const PITCH = { low: -1.2, high: 1.3 };
const SWING = { reach: 0.55, pace: 0.07 };
/** Narrow windows start further back. */
const start = innerWidth < 480 ? 14 : 9;

/** The camera eases towards the `t` values; `auto` is the slow swing. */
const cam = { dist: start, yaw: 0.32, pitch: 0.1, tDist: start, tYaw: 0.32, tPitch: 0.1, auto: 0 };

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
    zoom(e.deltaY * 0.008);
  },
  { passive: false },
);

export function moveCamera(dt: number, focus: THREE.Vector3) {
  if (!pointers.size && !reduceMotion) cam.auto += (SWING.reach * Math.sin(uTime.value * SWING.pace) - cam.auto) * ease(1.5, dt);
  const k = ease(5, dt);
  cam.yaw += (cam.tYaw - cam.yaw) * k;
  cam.pitch += (cam.tPitch - cam.pitch) * k;
  cam.dist += (cam.tDist - cam.dist) * k;
  const yaw = cam.yaw + cam.auto;
  const flat = Math.cos(cam.pitch) * cam.dist;
  camera.position.set(focus.x + Math.sin(yaw) * flat, focus.y + Math.sin(cam.pitch) * cam.dist, focus.z + Math.cos(yaw) * flat);
  camera.lookAt(focus);
}
