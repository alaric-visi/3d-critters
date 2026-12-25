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
/** Given as finished display colour, which is what fog blends to and what the backdrop meets the ground with. */
export const FOG = { color: new THREE.Color(0x2b2c1c), density: 0.05 };
scene.fog = new THREE.FogExp2(FOG.color.getHex(), FOG.density);
export const camera = new THREE.PerspectiveCamera(42, 1, 0.03, 200);

export const uTime = { value: 0 };
/** World size of one pixel at unit distance; keeps hairs from thinning into noise. */
export const uPixel = { value: 0.001 };

const MAX_PIXEL_RATIO = 2;
let pixelBudget = Infinity;

export function fitView() {
  const fits = Math.sqrt(pixelBudget / (innerWidth * innerHeight));
  renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO, fits));
  renderer.setSize(innerWidth, innerHeight);
  camera.fov = innerWidth < 480 ? 58 : innerWidth < 768 ? 50 : 42;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  uPixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / renderer.domElement.height;
}
onQuality((q) => {
  pixelBudget = q.pixels;
  fitView();
});
