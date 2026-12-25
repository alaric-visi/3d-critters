/**
 * THE WATER FILM  (its level drops when the moss dries out, then returns)
 */
import * as THREE from 'three';
import { TAU, lin, DS } from './utils';
import { scene } from './scene';
import { makeCanvas } from './helpers';

const waveC = makeCanvas(256, 256, (g, W, H) => {
  const d = g.createImageData(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const a = (x / W) * TAU,
        b = (y / H) * TAU;
      const nx = 0.5 + 0.25 * Math.cos(a * 3 + Math.sin(b * 2)) + 0.12 * Math.cos(a * 7 + b * 5),
        ny = 0.5 + 0.25 * Math.cos(b * 3 + Math.sin(a * 2)) + 0.12 * Math.sin(b * 6 - a * 4),
        k = (y * W + x) * 4;
      d.data[k] = nx * 255;
      d.data[k + 1] = ny * 255;
      d.data[k + 2] = 255;
      d.data[k + 3] = 255;
    }
  g.putImageData(d, 0, 0);
});
export const waveT = new THREE.CanvasTexture(waveC);
waveT.wrapS = waveT.wrapT = THREE.RepeatWrapping;
waveT.repeat.set(4, 4);
const waterMat = new THREE.MeshPhysicalMaterial({
  color: lin(0x9fdcff),
  transparent: true,
  opacity: 0.14,
  roughness: 0.04,
  metalness: 0,
  normalMap: waveT,
  normalScale: new THREE.Vector2(0.25, 0.25),
  envMapIntensity: 2.2,
  clearcoat: 1,
  depthWrite: false,
  side: DS,
});
export const water = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), waterMat);
water.renderOrder = 5;
scene.add(water);
