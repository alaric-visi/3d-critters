/** CAMERA / INPUT: drag to look around, scroll or pinch to zoom, slow orbit when left alone. */
import type * as THREE from 'three';
import { camera, canvas, fitView } from './scene';
import { clamp, ease, reduceMotion } from './utils';

const ZOOM = { near: 2, far: 16 };
const PITCH = { low: 0.05, high: 1.35 };
const ORBIT_SPEED = 0.08;
const NARROW_SCREEN = 480;

/** The camera eases towards the `t` values; `auto` is the slow orbit. */
const cam = { dist: 8.5, yaw: 0.6, pitch: 0.32, tDist: 8.5, tYaw: 0.6, tPitch: 0.32, auto: 0 };
let focus: THREE.Vector3 | null = null;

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
  if (innerWidth < NARROW_SCREEN) cam.tDist = Math.max(cam.tDist, 9);
}
addEventListener('resize', fit);
fit();

/** Follows `target` loosely. */
export function moveCamera(dt: number, target: THREE.Vector3) {
  focus ??= target.clone();
  focus.lerp(target, ease(1.4, dt));
  if (!pointers.size && !reduceMotion) cam.auto += dt * ORBIT_SPEED;
  const k = ease(5, dt);
  cam.yaw += (cam.tYaw - cam.yaw) * k;
  cam.pitch += (cam.tPitch - cam.pitch) * k;
  cam.dist += (cam.tDist - cam.dist) * k;
  const yaw = cam.yaw + cam.auto;
  const flat = Math.cos(cam.pitch) * cam.dist;
  camera.position.set(focus.x + Math.sin(yaw) * flat, focus.y + Math.sin(cam.pitch) * cam.dist, focus.z + Math.cos(yaw) * flat);
  camera.lookAt(focus);
}
