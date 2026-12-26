/** CAMERA / INPUT: drag to look around, scroll or pinch to zoom, slow orbit when left alone. */
import { NARROW, camera, canvas, fitView } from './scene';
import { V3, clamp, ease, lerp, reduceMotion } from './utils';
import { body } from './wasp';

const ZOOM = { near: 1.5, far: 12 };
const PITCH = { low: -0.05, high: 1.4 };
const ORBIT_SPEED = 0.05;
/** What she circles, and how far the camera's aim follows her from there. */
const HOME = V3(0, 0.35, 0);
/** Comes closer to watch her work. */
const CLOSE_UP = 0.66;
/** Keeps the camera out of the rail and its posts. */
const CLEAR = { across: 1.55, above: 0.22 };

/** The camera eases towards the `t` values; `auto` is the slow orbit. */
const cam = { dist: 4.6, yaw: 0.95, pitch: 0.2, tDist: 4.6, tYaw: 0.95, tPitch: 0.2, auto: 0, close: 1 };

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

const target = HOME.clone();
const aim = V3();
export function moveCamera(dt: number) {
  if (!pointers.size && !reduceMotion) cam.auto += dt * ORBIT_SPEED;
  const k = ease(5, dt);
  cam.yaw += (cam.tYaw - cam.yaw) * k;
  cam.pitch += (cam.tPitch - cam.pitch) * k;
  cam.dist += (cam.tDist - cam.dist) * k;
  const { weight, at } = body;
  cam.close += (lerp(1, CLOSE_UP, weight) - cam.close) * ease(0.8, dt);
  target.lerp(aim.copy(HOME).lerp(at, lerp(0.7, 0.96, weight)), ease(lerp(1.7, 2.2, weight), dt));
  const yaw = cam.yaw + cam.auto;
  const far = cam.dist * cam.close;
  const flat = Math.cos(cam.pitch) * far;
  const { position } = camera;
  position.set(Math.sin(yaw) * flat, Math.sin(cam.pitch) * far, Math.cos(yaw) * flat).add(target);
  if (Math.abs(position.x) < CLEAR.across) position.y = Math.max(position.y, CLEAR.above);
  camera.lookAt(target);
}
