/** CAMERA / INPUT: drag to look around, scroll or pinch to zoom, slow orbit when left alone. */
import { camera, canvas, fitView } from './scene';
import { clamp, ease, reduceMotion } from './utils';

const ZOOM = { near: 3.5, far: 26 };
const PITCH_LIMIT = 1.3;
const ORBIT_SPEED = 0.04;
const NARROW_SCREEN = 480;

/** The camera eases towards the `t` values; `auto` is the slow orbit. */
const cam = { dist: 10.5, yaw: 0.5, pitch: 0.12, tDist: 10.5, tYaw: 0.5, tPitch: 0.12, auto: 0 };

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
    if (pinch) zoom((pinch - gap) * 0.03);
    pinch = gap;
    return;
  }
  cam.tYaw -= (e.clientX - last.x) * 0.006;
  cam.tPitch = clamp(cam.tPitch + (e.clientY - last.y) * 0.005, -PITCH_LIMIT, PITCH_LIMIT);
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
    zoom(e.deltaY * 0.01);
  },
  { passive: false },
);

function fit() {
  fitView();
  if (innerWidth < NARROW_SCREEN) cam.tDist = Math.max(cam.tDist, 15);
}
addEventListener('resize', fit);
fit();

/** Circles the middle of the scene, where the large diatom floats. */
export function moveCamera(dt: number) {
  if (!pointers.size && !reduceMotion) cam.auto += dt * ORBIT_SPEED;
  const k = ease(5, dt);
  cam.yaw += (cam.tYaw - cam.yaw) * k;
  cam.pitch += (cam.tPitch - cam.pitch) * k;
  cam.dist += (cam.tDist - cam.dist) * k;
  const yaw = cam.yaw + cam.auto;
  const flat = Math.cos(cam.pitch) * cam.dist;
  camera.position.set(Math.sin(yaw) * flat, Math.sin(cam.pitch) * cam.dist, Math.cos(yaw) * flat);
  camera.lookAt(0, 0, 0);
}
