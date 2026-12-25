/** Pollen shaken loose while the bee unloads. */
import * as THREE from 'three';
import { scene, uPixel } from '../scene';
import { V3, type Rng } from '../utils';

const COUNT = 260;
/** Out of sight until needed. */
const HIDDEN_Y = -99;
const GRAVITY = 2.5;

const place = new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3);
for (let i = 0; i < COUNT; i++) place.setY(i, HIDDEN_Y);
const grains = Array.from({ length: COUNT }, () => ({ velocity: V3(), life: 0 }));
let next = 0;

const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', place);
const points = new THREE.Points(
  geometry,
  new THREE.ShaderMaterial({
    uniforms: { uPixel },
    vertexShader: `
      uniform float uPixel;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(0.026 / (-view.z * uPixel), 1.5, 40.0);
        gl_Position = projectionMatrix * view;
      }`,
    // Lit as a tiny ball from above.
    fragmentShader: `
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = dot(p, p);
        if (r > 1.0) discard;
        gl_FragColor = vec4(mix(vec3(0.62, 0.32, 0.04), vec3(1.0, 0.8, 0.32), 0.5 - 0.5 * p.y * sqrt(1.0 - 0.5 * r)), 1.0);
      }`,
  }),
);
points.frustumCulled = false;
scene.add(points);

/** Takes the caller's random stream, so how much falls stays in step with the animation. */
export function emitPollen(at: THREE.Vector3, count: number, { rr }: Rng) {
  for (let k = 0; k < count; k++) {
    next = (next + 1) % COUNT;
    place.setXYZ(next, at.x + rr(-0.15, 0.15), at.y, at.z + rr(-0.15, 0.15));
    grains[next].velocity.set(rr(-0.2, 0.2), rr(-0.1, 0.2), rr(-0.2, 0.2));
    grains[next].life = rr(0.8, 1.6);
  }
}

export function movePollen(dt: number) {
  grains.forEach((grain, i) => {
    if (grain.life <= 0) return;
    const { velocity: v } = grain;
    grain.life -= dt;
    v.y -= GRAVITY * dt;
    place.setXYZ(i, place.getX(i) + v.x * dt, grain.life > 0 ? place.getY(i) + v.y * dt : HIDDEN_Y, place.getZ(i) + v.z * dt);
    place.needsUpdate = true;
  });
}
