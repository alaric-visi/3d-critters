/** Renderer, scene, camera and the uniforms every shader shares. */
import * as THREE from 'three';
import { onQuality } from './quality';

export const canvas = document.getElementById('c') as HTMLCanvasElement;
/** `view.ts` draws the scene in a buffer of its own, so the page's needs no antialiasing, depth or stencil. */
export const renderer = new THREE.WebGLRenderer({ canvas, depth: false, stencil: false, powerPreference: 'high-performance' });
// Textures are drawn at load and shapes leave memory once uploaded, so if the graphics chip resets, start again.
canvas.addEventListener('webglcontextrestored', () => location.reload());
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
/** Enough to keep grazing surfaces sharp; more costs bandwidth for little gain. */
export const ANISO = Math.min(4, renderer.capabilities.getMaxAnisotropy());

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 300);

export const uTime = { value: 0 };
/** World size of one pixel at unit distance; turns particle sizes into pixels. */
export const uPixel = { value: 0.001 };

const MAX_PIXEL_RATIO = 2;
let pixelBudget = Infinity;

export function fitView() {
  const fits = Math.sqrt(pixelBudget / (innerWidth * innerHeight));
  renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO, fits));
  renderer.setSize(innerWidth, innerHeight);
  camera.fov = innerWidth < 480 ? 62 : innerWidth < 768 ? 52 : 45;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  uPixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / renderer.domElement.height;
}
onQuality((q) => {
  pixelBudget = q.pixels;
  fitView();
});
