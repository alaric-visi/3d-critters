/** Renderer, scene, camera and the uniforms every shader shares. */
import * as THREE from 'three';
import { onQuality } from './quality';

export const canvas = document.getElementById('c') as HTMLCanvasElement;
/** `view.ts` draws the scene in a buffer of its own, so the page's needs no antialiasing, depth or stencil. */
export const renderer = new THREE.WebGLRenderer({ canvas, depth: false, stencil: false, powerPreference: 'high-performance' });
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
/** Enough to keep grazing surfaces sharp; more costs bandwidth for little gain. */
export const ANISO = Math.min(4, renderer.capabilities.getMaxAnisotropy());

export const scene = new THREE.Scene();
/** Given as finished display colour, which is what fog blends to. */
export const FOG = { color: new THREE.Color(0x03100f), density: 0.075 };
scene.fog = new THREE.FogExp2(FOG.color.getHex(), FOG.density);
export const camera = new THREE.PerspectiveCamera(42, 1, 0.03, 100);

/** Below this width the camera stands further back. */
export const NARROW = 480;
/** Drawing order, after everything solid. What is hidden behind the animal and the leaf can then be skipped. */
export const LAYER = { leaf: 1, backdrop: 2, leavesBelow: 3, skinDepth: 4, skin: 5, water: 6, motes: 7 };

export const uTime = { value: 0 };
/** World size of one pixel at unit distance, for sizing drifting specks. */
export const uPixel = { value: 0.001 };

const MAX_PIXEL_RATIO = 2;
let pixelBudget = Infinity;

export function fitView() {
  const fits = Math.sqrt(pixelBudget / (innerWidth * innerHeight));
  renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO, fits));
  renderer.setSize(innerWidth, innerHeight);
  camera.fov = innerWidth < NARROW ? 58 : innerWidth < 768 ? 50 : 42;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  uPixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / renderer.domElement.height;
}
onQuality((q) => {
  pixelBudget = q.pixels;
  fitView();
});
