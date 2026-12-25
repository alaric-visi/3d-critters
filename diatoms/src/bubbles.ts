/** Oxygen bubbles: perfect spheres, each drawn on a single point. */
import * as THREE from 'three';
import { IN_FRONT } from './bodies';
import { SEA_GLSL, seaUniforms } from './sea';
import { scene, uPixel } from './scene';
import { TAU, V3, makeRng, times } from './utils';

const { rnd, rr } = makeRng(6174);
const COUNT = 70;
/** Share of a bubble's life lost each second. */
const AGEING = 0.07;

interface Bubble {
  at: THREE.Vector3;
  radius: number;
  /** 1 when new, 0 or less when gone. */
  life: number;
  phase: number;
}
const bubbles: Bubble[] = times(COUNT, () => ({ at: V3(), radius: 0, life: 0, phase: rnd() * TAU }));
let next = 0;

export function spawnBubble(at: THREE.Vector3) {
  const bubble = bubbles[next];
  next = (next + 1) % COUNT;
  bubble.at.copy(at);
  bubble.radius = rr(0.025, 0.06);
  bubble.life = 1;
}

/** Position and radius of each bubble. */
const spheres = new THREE.BufferAttribute(new Float32Array(COUNT * 4), 4).setUsage(THREE.DynamicDrawUsage);
const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
geometry.setAttribute('sphere', spheres);

const cloud = new THREE.Points(
  geometry,
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...seaUniforms, uPixel },
    vertexShader: `
      attribute vec4 sphere;
      uniform float uPixel;
      varying vec3 vOffset;
      varying mat3 vAxes;
      void main() {
        vOffset = sphere.xyz - cameraPosition;
        vAxes = transpose(mat3(viewMatrix));
        vec4 view = viewMatrix * vec4(sphere.xyz, 1.0);
        gl_PointSize = 2.0 * sphere.w / (-view.z * uPixel);
        gl_Position = sphere.w > 0.0 ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      ${SEA_GLSL}
      varying vec3 vOffset;
      varying mat3 vAxes;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(p, p);
        if (r2 > 1.0) discard;
        vec3 n = vAxes * vec3(p.x, -p.y, sqrt(1.0 - r2));
        vec3 ray = normalize(vOffset);
        float facing = max(-dot(ray, n), 0.0);
        // Seen from water, air mirrors everything beyond a certain angle, hence the bright rim.
        float mirrored = smoothstep(0.72, 0.58, facing);
        vec3 c = lightFrom(reflect(ray, n), 0.5) * (0.08 + 0.92 * mirrored) + lightFrom(refract(ray, n, 0.75), 2.5) * 0.35 * (1.0 - mirrored);
        c += vec3(1.0, 0.98, 0.9) * (smoothstep(0.985, 0.997, dot(n, SUN)) * 2.0);
        c = mix(c, water(ray), haze(vOffset));
        gl_FragColor = vec4(shown(c), (0.18 + 0.72 * mirrored) * smoothstep(1.0, 0.92, r2));
      }`,
  }),
);
cloud.frustumCulled = false;
const front = new THREE.Group();
front.renderOrder = IN_FRONT;
front.add(cloud);
scene.add(front);

export function updateBubbles(dt: number, t: number) {
  bubbles.forEach((b, i) => {
    if (b.life > 0) {
      b.life -= dt * AGEING;
      b.at.x += Math.sin(t * 3 + b.phase) * dt * 0.05;
      b.at.y += dt * (0.35 + b.radius * 3);
      b.at.z += Math.cos(t * 2.6 + b.phase) * dt * 0.05;
    }
    const grown = b.life > 0 ? Math.min(1, (1 - b.life) * 8) : 0;
    spheres.setXYZW(i, b.at.x, b.at.y, b.at.z, b.radius * grown);
  });
  spheres.needsUpdate = true;
}
