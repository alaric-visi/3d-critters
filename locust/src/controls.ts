/** CAMERA / INPUT: drag to look around, scroll or pinch to zoom, slow orbit when left alone. */
import { camera, canvas } from './scene';
import { BODY_Y } from './locust';
import { V3, clamp, ease, reduceMotion } from './utils';

const ZOOM = { near: 3, far: 18 };
/** Never below the sand. */
const PITCH = { low: 0.04, high: 1.4 };
/** What the camera looks at. Its height follows the locust up, though not all the way. */
const focus = V3(0, 0.62, -0.25);
const RESTING = { focus: 0.62, body: BODY_Y };

/** The camera eases towards the `t` values; `auto` is the slow orbit. */
const cam = { dist: 7.6, yaw: 0.8, pitch: 0.2, tDist: 7.6, tYaw: 0.8, tPitch: 0.2, auto: 0 };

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

/** `height` is how high the locust's body is above the sand. */
export function moveCamera(dt: number, height: number) {
  if (!pointers.size && !reduceMotion) cam.auto += dt * 0.07;
  const k = ease(5, dt);
  cam.yaw += (cam.tYaw - cam.yaw) * k;
  cam.pitch += (cam.tPitch - cam.pitch) * k;
  cam.dist += (cam.tDist - cam.dist) * k;
  focus.y += (RESTING.focus + 0.75 * (height - RESTING.body) - focus.y) * ease(4, dt);
  const yaw = cam.yaw + cam.auto;
  const flat = Math.cos(cam.pitch) * cam.dist;
  camera.position.set(Math.sin(yaw) * flat, Math.sin(cam.pitch) * cam.dist + focus.y, Math.cos(yaw) * flat + focus.z);
  camera.lookAt(focus);
}
