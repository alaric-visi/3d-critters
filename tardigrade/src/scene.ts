/**
 * RENDERER / SCENE  (dark-field microscope look)
 */
import * as THREE from 'three';

export const canvas = document.getElementById('c') as HTMLCanvasElement;
export const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
export const ANISO = renderer.capabilities.getMaxAnisotropy();
export const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x030a0c, 0.07);
export const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.03, 200);
(function () {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#1c3a40');
  g.addColorStop(0.45, '#0a1416');
  g.addColorStop(0.55, '#123018');
  g.addColorStop(1, '#020604');
  x.fillStyle = g;
  x.fillRect(0, 0, 1024, 512);
  (
    [
      [200, 120, 200, '#7a55ff', 0.55],
      [780, 90, 220, '#22d3ff', 0.55],
      [540, 300, 260, '#ff3fa4', 0.32],
      [960, 260, 200, '#ffd36e', 0.3],
      [80, 330, 240, '#2affc2', 0.3],
      [640, 60, 90, '#ffffff', 0.5],
    ] as const
  ).forEach((b) => {
    const rg = x.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2]);
    rg.addColorStop(0, b[3]);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.globalAlpha = b[4];
    x.fillStyle = rg;
    x.beginPath();
    x.arc(b[0], b[1], b[2], 0, 7);
    x.fill();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.encoding = THREE.sRGBEncoding;
  const pm = new THREE.PMREMGenerator(renderer);
  pm.compileEquirectangularShader();
  scene.environment = pm.fromEquirectangular(tex).texture;
  pm.dispose();
  tex.dispose();
})();
