/** Renderer, scene, camera and the values every shader shares. */
import * as THREE from 'three';
import { onQuality } from './quality';
import { V3 } from './utils';

export const canvas = document.getElementById('c') as HTMLCanvasElement;
/** `view.ts` draws into buffers of its own, so the page's needs no antialiasing or depth. */
export const renderer = new THREE.WebGLRenderer({ canvas, depth: false, stencil: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
/** Enough to keep grazing surfaces sharp; more costs bandwidth for little gain. */
export const ANISO = Math.min(4, renderer.capabilities.getMaxAnisotropy());

/** Everything solid. Clouds, smoke and fire are drawn separately, over the top. */
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(45, 1, 0.2, 900);

export const uTime = { value: 0 };
/** Where the sun is, low over the clouds. */
export const SUN_DIR = V3(-0.78, 0.16, -0.6).normalize();

const MAX_PIXEL_RATIO = 2;
let pixelBudget = Infinity;

export function fitView() {
  const fits = Math.sqrt(pixelBudget / (innerWidth * innerHeight));
  renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO, fits));
  renderer.setSize(innerWidth, innerHeight);
  camera.fov = innerWidth < 480 ? 62 : innerWidth < 768 ? 52 : 45;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
onQuality((q) => {
  pixelBudget = q.pixels;
  fitView();
});
