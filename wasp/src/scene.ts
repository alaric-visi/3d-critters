/**
 * RENDERER / SCENE / ENVIRONMENT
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
scene.fog = new THREE.FogExp2(0x0b1220, 0.045);
export const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.03, 200);
(function () {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#3a2a63');
  g.addColorStop(0.3, '#1a1030');
  g.addColorStop(0.5, '#0a0612');
  g.addColorStop(0.62, '#1c1024');
  g.addColorStop(1, '#040208');
  x.fillStyle = g;
  x.fillRect(0, 0, 1024, 512);
  (
    [
      [190, 110, 210, '#7a55ff', 0.6],
      [800, 80, 230, '#22d3ff', 0.5],
      [560, 300, 280, '#ff3fa4', 0.34],
      [960, 250, 200, '#ffd36e', 0.3],
      [80, 340, 240, '#2affc2', 0.2],
      [400, 400, 300, '#5522ff', 0.22],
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
