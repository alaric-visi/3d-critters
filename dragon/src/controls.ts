/** Camera: drag to look around, scroll or pinch to zoom. It orbits slowly when left alone. */
import * as THREE from 'three';
import { camera, canvas, fitView } from './scene';
import { clamp, ease, lerp, reduceMotion, V3 } from './utils';

/** `*To` values are where each is heading. */
const view = { yaw: 0.9, yawTo: 0.9, pitch: 0.2, pitchTo: 0.2, distance: 20, zoom: 1, zoomTo: 1, framing: 20, orbit: 0 };
const NEAREST = 3.2;
const FARTHEST = 60;
/** Keeps the camera out of the clouds. */
const LOWEST = -7;

const focus = V3(0, 2, 0);
const wanted = V3();
const SUMMIT = V3(0, 1.5, 0);

const zoomBy = (factor: number) => (view.zoomTo = clamp(view.zoomTo * factor, NEAREST / view.framing, FARTHEST / view.framing));

/** Frames the dragon and the summit together, closer when it is perched; zooming in homes in on the dragon. */
export function moveCamera(dt: number, dragon: THREE.Vector3, perched: boolean) {
  const held = pointers.size > 0;
  const roomy = perched ? 15 : 21;
  if (!held) view.framing = lerp(view.framing, innerWidth < 480 ? Math.max(roomy, 26) : roomy, dt * 0.4);
  if (!held && !reduceMotion) view.orbit += dt * 0.035;
  const quick = ease(5, dt);
  view.yaw = lerp(view.yaw, view.yawTo, quick);
  view.pitch = lerp(view.pitch, view.pitchTo, quick);
  view.zoom = lerp(view.zoom, view.zoomTo, ease(3.7, dt));
  view.distance = view.framing * view.zoom;
  wanted.copy(dragon).lerp(SUMMIT, (perched ? 0.35 : 0.45) * Math.min(1, view.zoom));
  focus.lerp(wanted, ease(1.3 / Math.min(1, view.zoom), dt));

  const yaw = view.yaw + view.orbit;
  const flat = Math.cos(view.pitch) * view.distance;
  camera.position.set(focus.x + Math.sin(yaw) * flat, Math.max(LOWEST, focus.y + Math.sin(view.pitch) * view.distance), focus.z + Math.cos(yaw) * flat);
  camera.lookAt(focus);
}

const pointers = new Map<number, { x: number; y: number }>();
const spread = () => {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};
canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  const from = pointers.get(e.pointerId);
  if (!from) return;
  const apart = pointers.size === 2 ? spread() : 0;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    zoomBy(apart / Math.max(1, spread()));
    return;
  }
  view.yawTo -= (e.clientX - from.x) * 0.006;
  view.pitchTo = clamp(view.pitchTo + (e.clientY - from.y) * 0.005, -0.4, 1.35);
});
const release = (e: PointerEvent) => pointers.delete(e.pointerId);
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    zoomBy(Math.exp(e.deltaY * 0.0011));
  },
  { passive: false },
);
addEventListener('resize', fitView);
