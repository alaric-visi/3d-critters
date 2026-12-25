/** Renderer, scene, camera and the uniforms every shader shares. */
import * as THREE from 'three';
import { onQuality } from './quality';

export const canvas = document.getElementById('c') as HTMLCanvasElement;
/** `view.ts` draws the scene in a buffer of its own, so the page's needs no antialiasing, depth or stencil. */
export const renderer = new THREE.WebGLRenderer({ canvas, depth: false, stencil: false, powerPreference: 'high-performance' });
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
/** Enough to keep grazing surfaces sharp; more costs bandwidth for little gain. */
export const ANISO = Math.min(4, renderer.capabilities.getMaxAnisotropy());

export const scene = new THREE.Scene();
/** Given as finished display colour, which is what fog blends to. The sky matches it at the horizon. */
export const FOG = { color: new THREE.Color(0x1d2440), density: 0.045 };
scene.fog = new THREE.FogExp2(FOG.color.getHex(), FOG.density);
export const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 260);

export const uTime = { value: 0 };
/** World size of one pixel at unit distance; keeps hairs from thinning into noise. */
export const uPixel = { value: 0.001 };

const MAX_PIXEL_RATIO = 2;
/** Angle of view in degrees: up and down, and the least from side to side, so tall screens still show the whole scorpion. */
const VIEW = { tall: 40, wide: 44 };
const halfTan = (degrees: number) => Math.tan((degrees * Math.PI) / 360);
let pixelBudget = Infinity;

function fitView() {
  const fits = Math.sqrt(pixelBudget / (innerWidth * innerHeight));
  renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO, fits));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  const reach = Math.max(halfTan(VIEW.tall), halfTan(VIEW.wide) / camera.aspect);
  camera.fov = (Math.atan(reach) * 360) / Math.PI;
  camera.updateProjectionMatrix();
  uPixel.value = (2 * reach) / renderer.domElement.height;
}
onQuality((q) => {
  pixelBudget = q.pixels;
  fitView();
});
addEventListener('resize', fitView);
