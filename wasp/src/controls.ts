/**
 * CAMERA / INPUT
 */
import { V3, clamp } from './utils';
import { camera, canvas, renderer } from './scene';

export const cam = { dist: 6.2, yaw: 0.9, pitch: 0.32, tYaw: 0.9, tPitch: 0.32, tDist: 6.2, auto: 0 };
export let dragging = false;
export const camTarget = V3(0, 0.6, 0);
function fitCam() {
  const w = innerWidth;
  camera.fov = w < 480 ? 58 : w < 768 ? 50 : 42;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  if (w < 480) cam.tDist = Math.max(cam.tDist, 8.5);
}
fitCam();
const pts = new Map<number, [number, number]>();
let pinch = 0,
  lx = 0,
  ly = 0;
canvas.addEventListener('pointerdown', (e) => {
  pts.set(e.pointerId, [e.clientX, e.clientY]);
  canvas.setPointerCapture(e.pointerId);
  dragging = true;
  lx = e.clientX;
  ly = e.clientY;
  pinch = 0;
});
canvas.addEventListener('pointermove', (e) => {
  if (!pts.has(e.pointerId)) return;
  pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 2) {
    const [a, b] = [...pts.values()],
      d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) cam.tDist = clamp(cam.tDist + (pinch - d) * 0.015, 1.8, 15);
    pinch = d;
    return;
  }
  cam.tYaw -= (e.clientX - lx) * 0.006;
  cam.tPitch = clamp(cam.tPitch + (e.clientY - ly) * 0.005, 0.05, 1.35);
  lx = e.clientX;
  ly = e.clientY;
});
const upH = (e: PointerEvent) => {
  pts.delete(e.pointerId);
  pinch = 0;
  if (!pts.size) dragging = false;
  else {
    const [p] = [...pts.values()];
    lx = p[0];
    ly = p[1];
  }
};
(['pointerup', 'pointercancel'] as const).forEach((n) => canvas.addEventListener(n, upH));
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    cam.tDist = clamp(cam.tDist + e.deltaY * 0.006, 1.8, 15);
  },
  { passive: false },
);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  fitCam();
});
