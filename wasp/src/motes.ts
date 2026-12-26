/** Pollen and dust adrift in the evening light, moved entirely by the graphics chip. */
import * as THREE from 'three';
import { onQuality } from './quality';
import { LAYER, scene, uPixel, uTime } from './scene';
import { V3, makeRng } from './utils';

const COUNT = 700;
const { rnd, rr } = makeRng(3331);

const geometry = new THREE.BufferGeometry();
const places = Array.from({ length: COUNT }, () => V3(rr(-6, 6), rr(-2.5, 4), rr(-7, 7)));
geometry.setAttribute('position', new THREE.Float32BufferAttribute(places.flatMap((p) => p.toArray()), 3));
geometry.setAttribute('aSpeck', new THREE.Float32BufferAttribute(places.flatMap(() => [rr(0.004, 0.012) * (rnd() < 0.08 ? 3 : 1), rnd()]), 2));

const motes = new THREE.Points(
  geometry,
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime, uPixel },
    vertexShader: `
      uniform float uTime, uPixel;
      attribute vec2 aSpeck;
      varying vec4 vTone;
      void main() {
        vec3 beat = position * 5.0 + uTime * vec3(0.2, 0.31, 0.24);
        vec3 p = position + 0.16 * sin(beat);
        p.y = mod(p.y + 2.5 + uTime * (0.02 + 0.03 * aSpeck.y), 6.5) - 2.5;
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * view;
        float wide = aSpeck.x / (uPixel * -view.z);
        gl_PointSize = clamp(2.0 * wide, 1.6, 40.0);
        // Anything thinner than a pixel, very close, or about to wrap round fades instead.
        float fade = min(1.0, wide * wide * 1.6) * smoothstep(0.4, 1.4, -view.z) * smoothstep(-2.5, -1.5, p.y) * smoothstep(4.0, 3.0, p.y);
        vTone = vec4(mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.8, 0.45), aSpeck.y), 0.32 * fade);
      }`,
    fragmentShader: `
      varying vec4 vTone;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vTone.rgb, vTone.a * (smoothstep(1.0, 0.75, d) * 0.45 + 0.55 * exp(-6.0 * d * d)));
      }`,
  }),
);
motes.frustumCulled = false;
motes.renderOrder = LAYER.motes;
scene.add(motes);
onQuality(({ life }) => geometry.setDrawRange(0, Math.floor(COUNT * life)));
