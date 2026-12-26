/** Specks adrift in the water, moved entirely by the graphics chip. They settle with the water when it drains. */
import * as THREE from 'three';
import { PERIOD, SHAPE_GLSL } from '../leaf/shape';
import { onQuality } from '../quality';
import { LAYER, scene, uPixel, uTime } from '../scene';
import { V3, makeRng } from '../utils';
import { uLevel, uScroll } from '../world';

const COUNT = 900;
const { rnd, rr } = makeRng(3331);

const geometry = new THREE.BufferGeometry();
const places = Array.from({ length: COUNT }, () => V3(rr(-8, 8), rr(0.05, 2.4), rnd() * PERIOD));
geometry.setAttribute('position', new THREE.Float32BufferAttribute(places.flatMap((p) => p.toArray()), 3));
geometry.setAttribute('aSpeck', new THREE.Float32BufferAttribute(places.flatMap(() => [rr(0.006, 0.02) * (rnd() < 0.06 ? 2.6 : 1), rnd()]), 2));

const motes = new THREE.Points(
  geometry,
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uScroll, uTime, uLevel, uPixel },
    vertexShader: `${SHAPE_GLSL}
      uniform float uTime, uLevel, uPixel;
      attribute vec2 aSpeck;
      varying vec4 vTone;
      void main() {
        vec3 beat = position * 7.0 + uTime * vec3(0.25, 0.4, 0.3);
        vec3 p = vec3(position.x + 0.1 * sin(beat.x), position.y + 0.08 * sin(beat.y), leafZ(position.z) + 0.06 * sin(beat.z));
        p.y = max(leafHeight(vec2(p.x, position.z)) + 0.03, min(p.y, uLevel - 0.04));
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * view;
        float wide = aSpeck.x / (uPixel * -view.z);
        gl_PointSize = clamp(2.0 * wide, 1.6, 60.0);
        // Anything thinner than a pixel, or very close, fades instead.
        float fade = min(1.0, wide * wide * 1.6) * smoothstep(0.3, 1.2, -view.z) * inView(p.z) * exp(-0.005 * view.z * view.z);
        vTone = vec4(mix(vec3(0.6, 0.9, 0.85), vec3(1.0, 0.85, 0.55), aSpeck.y), 0.5 * fade);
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
