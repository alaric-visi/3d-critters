/**
 * HINDWING MEMBRANE
 * Clear and smoky, and coloured like a soap film: the reflection's hue depends on the baked thickness, the
 * viewing angle and time.
 */
import * as THREE from 'three';
import { iridescent } from '../finish';
import { HUE_DRIFT, HUE_GLSL } from '../iridescence';
import { uTime } from '../scene';

const FRAGMENT_MAP = `
  vec4 film = texture2D(map, vUv);
  diffuseColor.rgb = mix(${iridescent ? `hueColour(0.62 + uTime * ${HUE_DRIFT} + 0.25 * film.g, 0.8, 0.5)` : 'vec3(0.46, 0.27, 0.12)'}, vec3(0.16, 0.07, 0.03), film.b) * film.r * film.r;
  diffuseColor.a *= film.a;`;

const FRAGMENT_FILM = `
  {
    float facing = saturate(abs(dot(normal, geometry.viewDir)));
    float path = (0.9 + 1.7 * film.g) * sqrt(1.0 - 0.45 * (1.0 - facing * facing)) + uTime * ${HUE_DRIFT};
    vec3 bands = 0.5 + 0.5 * cos(6.2832 * (path * vec3(1.5, 1.85, 2.3) + 0.5));
    vec3 tint = bands * bands * 2.6 * film.r * film.r;
    vec3 gleam = min(tint * (reflectedLight.indirectSpecular * 2.2 + reflectedLight.directSpecular * 0.35), 0.7);
    reflectedLight.indirectSpecular = gleam;
    reflectedLight.directSpecular = vec3(0.0);
    // The clear parts still reflect, so shine makes them less see-through.
    diffuseColor.a = min(1.0, diffuseColor.a + 0.9 * linearToRelativeLuminance(gleam));
  }`;

export function membrane({ pattern, relief }: { pattern: THREE.Texture; relief: THREE.Texture }) {
  const m = new THREE.MeshStandardMaterial({
    map: pattern,
    normalMap: relief,
    roughness: 0.24,
    metalness: 0,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    envMapIntensity: 1.3,
  });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime });
    shader.fragmentShader =
      `uniform float uTime;\n${HUE_GLSL}\n` +
      shader.fragmentShader.replace('#include <map_fragment>', FRAGMENT_MAP).replace('#include <aomap_fragment>', FRAGMENT_FILM);
  };
  m.customProgramCacheKey = () => 'membrane';
  return m;
}
