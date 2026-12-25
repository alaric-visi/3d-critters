/**
 * IRIDESCENT WING MEMBRANE
 * Clear, slightly smoky, and coloured like a soap film: the reflection's hue depends on the baked thickness,
 * the viewing angle and time.
 */
import * as THREE from 'three';
import { uTime } from './scene';

interface Membrane {
  /** From `wingTextures`: brightness, film thickness, smokiness, opacity. */
  pattern: THREE.Texture;
  relief: THREE.Texture;
}

const FRAGMENT_MAP = `
  vec4 film = texture2D(map, vUv);
  diffuseColor.rgb = mix(vec3(0.42, 0.36, 0.24), vec3(0.2, 0.12, 0.06), film.b) * film.r * film.r;
  diffuseColor.a *= film.a;`;

const FRAGMENT_FILM = `
  {
    float facing = saturate(abs(dot(normal, geometry.viewDir)));
    float path = (0.9 + 1.7 * film.g) * sqrt(1.0 - 0.45 * (1.0 - facing * facing)) + 0.02 * sin(uTime * 0.4);
    vec3 bands = 0.5 + 0.5 * cos(6.2832 * (path * vec3(1.5, 1.85, 2.3) + 0.5));
    vec3 tint = bands * bands * 2.6 * film.r * film.r;
    vec3 gleam = min(tint * (reflectedLight.indirectSpecular * 2.2 + reflectedLight.directSpecular * 0.35), 0.7);
    reflectedLight.indirectSpecular = gleam;
    reflectedLight.directSpecular = vec3(0.0);
    // The clear parts still reflect, so shine makes them less see-through.
    diffuseColor.a = min(1.0, diffuseColor.a + 0.9 * linearToRelativeLuminance(gleam));
  }`;

export function membrane({ pattern, relief }: Membrane) {
  const m = new THREE.MeshStandardMaterial({
    map: pattern,
    normalMap: relief,
    roughness: 0.22,
    metalness: 0,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    envMapIntensity: 1.3,
  });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime });
    shader.fragmentShader =
      'uniform float uTime;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', FRAGMENT_MAP).replace('#include <aomap_fragment>', FRAGMENT_FILM);
  };
  m.customProgramCacheKey = () => 'membrane';
  return m;
}

/** Stands in for a wing too fast to see: a faint smear with soft edges, so neighbouring copies run together. */
export function wingBlur(alpha: { value: number }) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { uAlpha: alpha },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal, vView;
      void main() {
        vUv = uv;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalMatrix * normal;
        vView = -view.xyz;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float uAlpha;
      varying vec2 vUv;
      varying vec3 vNormal, vView;
      void main() {
        float edgeOn = 1.0 - abs(dot(normalize(vNormal), normalize(vView)));
        float soft = smoothstep(0.0, 0.35, vUv.y) * smoothstep(0.0, 0.35, 1.0 - vUv.y) * smoothstep(0.0, 0.15, 1.0 - vUv.x);
        vec3 sheen = 0.5 + 0.5 * cos(6.2832 * (vUv.x * vec3(0.9, 1.1, 1.35) + 0.4 * edgeOn + 0.1));
        gl_FragColor = vec4(mix(vec3(0.62, 0.58, 0.46), sheen, 0.3), uAlpha * soft * (0.35 + 0.65 * edgeOn));
      }`,
  });
}
