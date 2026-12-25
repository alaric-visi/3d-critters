/** THE OCEAN: water in every direction, the rippling surface above, shafts of light and drifting particles. */
import * as THREE from 'three';
import { IN_FRONT } from './bodies';
import { merge } from './geometry';
import { onQuality } from './quality';
import { SEA_GLSL, seaUniforms } from './sea';
import { camera, scene, uPixel } from './scene';
import { TAU, V3, makeRng, times } from './utils';

const { rnd, rr } = makeRng(7331);
const SURFACE_Y = 16;

/* ---------- water and surface ---------- */

const uUnproject = { value: new THREE.Matrix4() };
/** Fills the screen behind everything. The surface is worked out per pixel, so it stays sharp to the horizon. */
const backdrop = new THREE.Mesh(
  new THREE.PlaneGeometry(2, 2),
  new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { ...seaUniforms, uUnproject },
    vertexShader: `
      uniform mat4 uUnproject;
      varying vec3 vRay;
      void main() {
        vec4 far = uUnproject * vec4(position.xy, 1.0, 1.0);
        vRay = far.xyz / far.w - cameraPosition;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      ${SEA_GLSL}
      varying vec3 vRay;
      void main() {
        vec3 d = normalize(vRay);
        vec3 c = water(d);
        if (d.y > 0.03) {
          float away = (${SURFACE_Y.toFixed(1)} - cameraPosition.y) / d.y;
          vec2 p = (cameraPosition + d * away).xz;
          // Smooth waves of two sizes tilt the surface; the bias leaves out finer noise that would look like cloud.
          vec4 wave = texture2D(uCaustics, p * vec2(0.055, 0.038) + uTime * vec2(0.008, 0.005), 3.5);
          vec4 ripple = texture2D(uCaustics, p * vec2(0.15, 0.11) - uTime * vec2(0.016, 0.021), 2.5);
          vec4 lines = texture2D(uCaustics, p * 0.045 + 0.06 * vec2(wave.g, ripple.g) + uTime * vec2(0.006, -0.004));
          float tilt = (wave.g - 0.5) * 0.7 + (ripple.g - 0.5) * 0.6;
          // Overhead the sky shows through; farther out the surface mirrors the deep.
          float sky = smoothstep(0.52, 0.8, d.y + tilt * 0.4);
          float glint = lines.r;
          vec3 mirrored = water(vec3(d.x, -d.y * 0.5 + tilt * 0.4, d.z)) * 1.3 + vec3(0.02, 0.14, 0.19) * max(tilt + 0.1, 0.0);
          vec3 above = vec3(0.09, 0.42, 0.56) * (0.75 + 1.5 * tilt);
          vec3 toSun = normalize(d + vec3(tilt, 0.0, 0.7 * (ripple.g - 0.5)) * 0.4);
          above += vec3(1.5, 1.4, 1.1) * pow(max(dot(toSun, SUN), 0.0), 60.0);
          vec3 surface = mix(mirrored, above, sky) + vec3(0.4, 0.85, 0.9) * glint * glint * (0.2 + 0.5 * sky);
          c = mix(surface, c, 1.0 - exp(-away * 0.021));
        }
        // A little noise stops the gradients from banding.
        gl_FragColor = vec4(shown(c) + (speck() - 0.5) / 255.0, 1.0);
      }`,
  }),
);
backdrop.frustumCulled = false;
backdrop.renderOrder = -1;
backdrop.onBeforeRender = () => uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
scene.add(backdrop);

/* ---------- light shafts ---------- */

/** Soft cones hanging from the surface, all in one mesh. */
function addShafts(count: number) {
  const LENGTH = 44;
  const cones = times(count, () => {
    const cone = new THREE.CylinderGeometry(rr(0.8, 1.6), rr(2.2, 4), LENGTH, 32, 1, true);
    const { count: vertices } = cone.attributes.position;
    const lean = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rr(-0.12, 0.12), 0, rr(-0.15, 0.15)));
    lean.setPosition(rr(-14, 14), SURFACE_Y - 20, rr(-14, 10));
    const phase = rnd() * TAU;
    cone.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(vertices).fill(phase), 1));
    return cone.applyMatrix4(lean);
  });
  const shafts = new THREE.Mesh(
    merge(cones),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: seaUniforms,
      vertexShader: `
        attribute float aPhase;
        uniform float uTime;
        varying vec3 vNormal, vOffset;
        varying vec3 vShaft;
        void main() {
          vec3 p = position + normal * 0.3 * sin(uTime * 0.3 + aPhase);
          vNormal = normal;
          vOffset = p - cameraPosition;
          vShaft = vec3(uv, aPhase);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        ${SEA_GLSL}
        varying vec3 vNormal, vOffset;
        varying vec3 vShaft;
        void main() {
          float facing = pow(abs(dot(normalize(vNormal), normalize(vOffset))), 2.5);
          float ends = smoothstep(0.0, 0.6, vShaft.y) * (1.0 - smoothstep(0.85, 1.0, vShaft.y));
          // Each shaft is a bundle of finer ones that slide past each other.
          float a = texture2D(uGrain, vec2(vShaft.x * 2.0 + uTime * 0.006, vShaft.z + uTime * 0.004)).g;
          float b = texture2D(uGrain, vec2(vShaft.x * 3.0 - uTime * 0.008, vShaft.z + 0.4)).r;
          float strands = smoothstep(0.3, 0.75, a) * (0.4 + b);
          vec3 c = vec3(0.5, 0.88, 1.0) * facing * ends * strands * 0.12 * smoothstep(0.5, 4.0, length(vOffset));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  shafts.frustumCulled = false;
  scene.add(shafts);
}
addShafts(9);

/* ---------- marine snow ---------- */

const uFocus = { value: 10 };

/** Specks, flakes and fibres sinking through a box around the scene. They blur away from the middle, as in a photograph. */
function addSnow(count: number) {
  const HALF = V3(22, 14, 22);
  const at = new Float32Array(times(count, () => [rr(-HALF.x, HALF.x), rr(-HALF.y, HALF.y), rr(-HALF.z, HALF.z)]).flat());
  const seeds = new Float32Array(times(count, () => [rnd(), rnd(), 0.008 + 0.03 * rnd() ** 3, rnd()]).flat());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
  onQuality((q) => geometry.setDrawRange(0, Math.round(count * q.particles)));

  /** Drawn in two halves, behind and in front of the bodies in the middle. */
  const half = (nearer: boolean) => {
    const points = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...seaUniforms, uPixel, uFocus, uNearer: { value: nearer } },
        vertexShader: `
          attribute vec4 seed;
          uniform float uTime, uPixel, uFocus;
          uniform bool uNearer;
          varying vec4 vLook;
          varying vec3 vOffset;
          void main() {
            vec3 p = position;
            float phase = seed.x * 6.2831853;
            p.y = mod(p.y - uTime * 0.08 * (0.5 + seed.y) + ${HALF.y.toFixed(1)}, ${(HALF.y * 2).toFixed(1)}) - ${HALF.y.toFixed(1)};
            p.x += 0.1 * (cos(phase) - cos(uTime * 0.2 + phase));
            p.z += 0.08 * sin(uTime * 0.17 + phase * 2.0);
            vOffset = p - cameraPosition;
            vec4 view = viewMatrix * vec4(p, 1.0);
            float away = length(vOffset);
            float blur = abs(-view.z - uFocus) * 0.0055;
            float size = seed.z + blur;
            vLook = vec4(seed.x, seed.w, blur / size, min(1.0, 1.6 * seed.z / size) * smoothstep(0.4, 2.0, away));
            gl_PointSize = clamp(2.0 * size / (-view.z * uPixel), 1.5, 90.0);
            gl_Position = (away < uFocus) == uNearer ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
          }`,
        fragmentShader: `
          ${SEA_GLSL}
          varying vec4 vLook;
          varying vec3 vOffset;
          void main() {
            vec2 p = gl_PointCoord * 2.0 - 1.0;
            float turn = vLook.x * 6.2831853 + uTime * (vLook.y - 0.5) * 0.4;
            p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
            // In focus it is a ragged flake or a fibre; out of focus, a disc of light.
            float ragged = texture2D(uGrain, p * 0.16 + vLook.xy).g - 0.5;
            vec2 stretched = vLook.y > 0.82 ? p * vec2(1.0, 5.0) + vec2(0.0, 1.4 * sin(p.x * 2.5)) : p;
            float flake = 1.0 - smoothstep(0.35, 0.8, length(stretched) + 1.5 * ragged);
            float r = length(p);
            float disc = (1.0 - smoothstep(0.86, 1.0, r)) * (0.65 + 0.35 * r);
            float cover = mix(flake, disc, smoothstep(0.35, 0.7, vLook.z)) * vLook.w;
            vec3 c = mix(vec3(0.5, 0.72, 0.75), vec3(0.75, 0.62, 0.42), step(0.7, vLook.x)) * caustics(cameraPosition + vOffset);
            c = mix(c, water(normalize(vOffset)), haze(vOffset));
            gl_FragColor = vec4(shown(c), cover * 0.75);
          }`,
      }),
    );
    points.frustumCulled = false;
    const layer = new THREE.Group();
    layer.renderOrder = nearer ? IN_FRONT : 0;
    layer.add(points);
    scene.add(layer);
  };
  half(false);
  half(true);
}
addSnow(5200);

/** Keeps the middle of the scene in focus. */
export const focusAt = (distance: number) => (uFocus.value = distance);
