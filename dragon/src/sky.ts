/** The sunset: sky dome, high cloud, reflections and the lights. */
import * as THREE from 'three';
import { onQuality } from './quality';
import { cloudShapes } from './relief';
import { renderer, scene, SUN_DIR, uTime } from './scene';
import { V3 } from './utils';

/** Shared by the dome, the clouds and the far peaks, so they melt into each other. Values are linear light. */
export const SKY_GLSL = `
uniform vec3 uSun;
vec3 skyBase(vec3 d) {
  float up = max(d.y, 0.0);
  float side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(uSun.xz));
  vec3 horizon = mix(vec3(0.42, 0.2, 0.3), vec3(1.12, 0.4, 0.13), side * side);
  vec3 middle = mix(vec3(0.15, 0.12, 0.34), vec3(0.46, 0.2, 0.3), side);
  vec3 c = mix(horizon, middle, smoothstep(0.0, 0.24, up));
  return mix(c, vec3(0.03, 0.055, 0.19), smoothstep(0.1, 0.8, up));
}
vec3 skyColour(vec3 d) {
  float s = max(dot(d, uSun), 0.0);
  return skyBase(d) + vec3(1.2, 0.42, 0.11) * pow(s, 9.0) * 0.4 + vec3(2.4, 1.1, 0.38) * pow(s, 90.0);
}
/** What distance fades to: the sky at the horizon, so there is no line where they meet. */
vec3 hazeColour(vec3 d) { return skyColour(normalize(vec3(d.x, 0.0, d.z))); }
`;
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin;
const SUN_FOUND = 'getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );';
/**
 * Fine relief can tilt towards the sun on faces that really point away from it, where the shadow map cannot tell and
 * lets specks of light through. This fades sunlight out by the direction of the true surface.
 */
export const truerSun = (fragmentShader: string) =>
  fragmentShader.replace('#include <lights_fragment_begin>', LIGHTS.replace(SUN_FOUND, `${SUN_FOUND}\n directLight.color *= smoothstep(0.0, 0.14, dot(geometryNormal, directLight.direction));`));

export const uSun = { value: SUN_DIR };
export const uShapes = { value: cloudShapes() as THREE.Texture };

const domeGeo = new THREE.SphereGeometry(1, 48, 32);
const domeMaterial = (body: string) =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uSun, uShapes, uTime },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
        gl_Position.z = gl_Position.w * 0.999999;
      }`,
    fragmentShader: `
      ${SKY_GLSL}
      uniform sampler2D uShapes;
      uniform float uTime;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = d.y > 0.0 ? skyColour(d) : mix(hazeColour(d), vec3(0.3, 0.15, 0.2), smoothstep(0.0, -0.6, d.y));
        ${body}
        // Alpha 0 marks open sky: the view uses it to smooth outlines against the clouds.
        gl_FragColor = vec4(c, 0.0);
        #include <encodings_fragment>
      }`,
  });

/** Streaks of ice cloud far above, lit from below by the sun, then the sun itself. */
const dome = new THREE.Mesh(
  domeGeo,
  domeMaterial(`
        if (d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.16);
          p = mat2(0.79, 0.61, -0.61, 0.79) * p;
          vec2 drift = vec2(uTime * 0.0006, 0.0);
          float torn = texture2D(uShapes, p * vec2(0.09, 0.3) + drift).b;
          float fine = texture2D(uShapes, p * vec2(0.31, 1.1) - drift).b;
          float bank = texture2D(uShapes, p * 0.045 + drift).a;
          float veil = smoothstep(0.5, 1.05, torn * 0.7 + fine * 0.35 + bank * 0.25) * smoothstep(0.02, 0.2, d.y);
          float s = max(dot(d, uSun), 0.0);
          vec3 lit = mix(vec3(0.62, 0.27, 0.34), vec3(1.9, 0.85, 0.42), 0.25 + 0.75 * pow(s, 3.0));
          c = mix(c, lit, veil * 0.75);
        }
        c += vec3(14.0, 9.0, 5.0) * smoothstep(0.99955, 0.9998, dot(d, uSun));`),
);
dome.frustumCulled = false;
// After everything solid, so covered pixels are skipped.
dome.renderOrder = 100;
scene.add(dome);

/* ---------- reflections ---------- */

/** The sky, with a cyan and a pink glow added on either side: these are what make the scales gleam. */
function reflections() {
  const room = new THREE.Scene();
  const sky = new THREE.Mesh(domeGeo, domeMaterial('c = min(c, vec3(5.0));'));
  sky.scale.setScalar(50);
  room.add(sky);
  const panel = (at: THREE.Vector3, w: number, h: number, colour: THREE.Color) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: colour, side: THREE.DoubleSide }));
    m.position.copy(at);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  panel(V3(14, 9, 14), 13, 9, new THREE.Color(1.9, 1.6, 1.7));
  panel(V3(-15, 8, 12), 7, 16, new THREE.Color(0.25, 1.7, 2.4));
  panel(V3(17, 3, -10), 8, 14, new THREE.Color(2.4, 0.4, 1.4));
  panel(V3(0, 20, -4), 18, 6, new THREE.Color(0.7, 0.8, 1.7));
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.015, 0.1, 100);
  generator.dispose();
  return texture;
}
scene.environment = reflections();

/* ---------- lights ---------- */

const sun = new THREE.DirectionalLight(new THREE.Color(1, 0.66, 0.4), 3.4);
sun.position.copy(SUN_DIR).multiplyScalar(40);
scene.add(sun);
/** Light scattered back up by the clouds. */
scene.add(new THREE.HemisphereLight(new THREE.Color(0.5, 0.45, 0.75), new THREE.Color(0.75, 0.42, 0.4), 0.55));
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 13, bottom: -9, near: 5, far: 75 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.025;
sun.shadow.radius = 1.6;

/** Three.js makes the shadow map itself, at the right size; its typings hide that. */
const shadow = sun.shadow as unknown as { map: THREE.WebGLRenderTarget | null };
onQuality((q) => {
  sun.shadow.mapSize.set(q.shadow, q.shadow);
  shadow.map?.dispose();
  shadow.map = null;
});

