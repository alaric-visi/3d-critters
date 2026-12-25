/** CAMERA / INPUT: drag to look around, scroll or pinch to zoom, slow orbit when left alone. */
import { camera, canvas, fitView } from './scene';
import { V3, clamp, ease, reduceMotion } from './utils';

const ZOOM = { near: 3.2, far: 16 };
/** Never below the floor. */
const PITCH = { low: 0.04, high: 1.4 };
const FOCUS = V3(0, 0.35, -0.1);
const NARROW_SCREEN = 480;

/** The camera eases towards the `t` values; `auto` is the slow orbit. */
const cam = { dist: 7.2, yaw: 0.75, pitch: 0.38, tDist: 7.2, tYaw: 0.75, tPitch: 0.38, auto: 0 };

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
  if (innerWidth < NARROW_SCREEN) cam.tDist = Math.max(cam.tDist, 9);
}
addEventListener('resize', fit);
fit();

/** The orbit quickens a little while the cockroach runs. */
export function moveCamera(dt: number, speed: number) {
  if (!pointers.size && !reduceMotion) cam.auto += dt * (0.09 + speed * 0.01);
  const k = ease(5, dt);
  cam.yaw += (cam.tYaw - cam.yaw) * k;
  cam.pitch += (cam.tPitch - cam.pitch) * k;
  cam.dist += (cam.tDist - cam.dist) * k;
  const yaw = cam.yaw + cam.auto;
  const flat = Math.cos(cam.pitch) * cam.dist;
  camera.position.set(Math.sin(yaw) * flat, Math.sin(cam.pitch) * cam.dist + FOCUS.y, Math.cos(yaw) * flat);
  camera.lookAt(FOCUS);
}
