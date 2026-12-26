/** THE WATER FILM: its level drops when the moss dries out, then returns. It climbs the animal's sides where they meet. */
import * as THREE from 'three';
import { LAYER, scene } from './scene';
import { surface } from './surface';
import { RIPPLES } from './textures';
import { lerp, ramp } from './utils';
import { uLevel, uScroll, uWet } from './world';

const FULL = 1.75;
const GONE = -0.75;
const SIZE = 34;

const film = new THREE.Mesh(
  new THREE.PlaneGeometry(SIZE, SIZE, 180, 180).rotateX(-Math.PI / 2),
  surface(
    {
      varyings: 'varying vec3 vWorld; varying float vClimb;',
      vertexHead: 'uniform float uLevel;',
      shape: `
        // Finer near the animal, where the surface curves most.
        transformed.xz *= 0.12 + 0.88 * smoothstep(0.0, ${SIZE / 2}.0, max(abs(position.x), abs(position.z)));
        float gap = max(0.0, length(transformed.xz / vec2(0.62, 1.45)) - 1.0);
        vClimb = exp(-gap * 5.0) * smoothstep(-0.5, 0.0, uLevel) * smoothstep(1.35, 1.0, uLevel);
        transformed.y += uLevel + 0.16 * vClimb;
        vWorld = transformed;`,
      head: 'uniform sampler2D uRipples; uniform float uScroll;',
      paint: `
        vec2 at = vec2(vWorld.x, vWorld.z + 0.15 * uScroll);
        vec2 slope = texture2D(uRipples, at * 0.21 + uTime * vec2(0.012, 0.008)).xy + texture2D(uRipples, at.yx * 0.33 - uTime * vec2(0.01, 0.014)).xy - 1.0;
        vec2 lean = normalize(vWorld.xz + 1e-4) * vClimb;
        normal = toView(vec3(0.34 * slope.x + 0.5 * lean.x, 1.0, 0.34 * slope.y + 0.5 * lean.y)) * faceDirection;
        float grazing = pow(1.0 - saturate(dot(normal, toEye)), 4.0);
        own = vec3(0.05, 0.16, 0.17);
        cover = 0.03 + 0.3 * grazing + 0.12 * vClimb;
        // Fades far off, and where it is seen so nearly edge-on that its rim would draw a line.
        vec3 away = cameraPosition - vWorld;
        cover *= smoothstep(${SIZE / 2}.0, 9.0, length(vWorld.xz)) * smoothstep(0.0, 0.14, abs(away.y) / length(away) + 0.14 * vClimb);
        film = 0.4;
        dazzle = 0.05;`,
      uniforms: { uLevel, uScroll, uRipples: { value: RIPPLES } },
    },
    { transparent: true, depthWrite: false, roughness: 0.16, envMapIntensity: 0.3, side: THREE.DoubleSide },
  ),
);
film.renderOrder = LAYER.water;
film.frustumCulled = false;
scene.add(film);

/** `amount` runs from 0, dried out, to 1, full. */
export function fill(amount: number) {
  uLevel.value = lerp(GONE, FULL, amount);
  film.visible = amount > 0.001;
  uWet.value = ramp(-0.1, 1.1, uLevel.value);
}
