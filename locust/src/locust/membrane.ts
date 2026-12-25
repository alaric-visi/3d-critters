/**
 * HINDWING MEMBRANE
 * Clear and smoky, and coloured like a soap film: the reflection's hue depends on the baked thickness, the
 * viewing angle and time. The wing is a fan of pleats, opened and bent entirely on the graphics chip.
 */
import * as THREE from 'three';
import { iridescent } from '../finish';
import { HUE_DRIFT, HUE_GLSL } from '../iridescence';
import { uTime } from '../scene';

export const PLEATS = 13;
/** How far the fan is open, 0..1, and how far its outer edge is bent by the air. */
export const fan = { uOpen: { value: 0 }, uBend: { value: 0 } };

/** Where a point of the fan lies. `at.x` runs from the front edge round to the body, `at.y` from the hinge outwards. */
const FAN_GLSL = `
uniform float uOpen, uBend;
vec3 fanAt(vec2 at) {
  float back = at.x;
  float turn = mix(0.05, 1.62, uOpen) - back * mix(0.03, 1.56, uOpen);
  float fold = back * ${PLEATS}.0;
  float crease = abs(fract(fold) * 2.0 - 1.0) * 2.0 - 1.0;
  float reach = 2.62 * (1.0 - 0.22 * smoothstep(0.0, 0.35, back) - 0.18 * smoothstep(0.5, 1.0, back));
  // The edge is scalloped between the folds.
  reach *= 1.0 - 0.025 * smoothstep(0.4, 1.0, at.y) * (1.0 - crease * crease) * step(0.09, back);
  float r = at.y * reach;
  float x = r * sin(turn), z = -r * cos(turn);
  float pleat = 0.032 * r * crease * mix(1.0, 0.4, uOpen) * smoothstep(0.0, 0.1, back);
  float belly = 0.07 * uOpen * sin(3.1416 * at.y) * sin(3.1416 * min(1.0, back * 1.2));
  return vec3(x, pleat + belly - uBend * x * x * (0.55 + 0.9 * back), z);
}
`;
const FAN_NORMAL = `
  vec3 fanHere = fanAt(uv);
  vec3 fanRound = fanAt(uv + vec2(0.004, 0.0)) - fanAt(uv - vec2(0.004, 0.0));
  vec3 fanOut = fanAt(uv + vec2(0.0, 0.01)) - fanAt(uv - vec2(0.0, 0.01));
  vec3 objectNormal = normalize(cross(fanOut, fanRound) + vec3(0.0, 1e-7, 0.0));`;

const FRAGMENT_MAP = `
  vec4 film = texture2D(map, vUv);
  diffuseColor.rgb = mix(${iridescent ? `hueColour(0.86 + uTime * ${HUE_DRIFT} + 0.25 * film.g, 0.8, 0.5)` : 'vec3(0.62, 0.42, 0.16)'}, vec3(0.1, 0.05, 0.04), film.b) * film.r * film.r;
  diffuseColor.a *= film.a;`;

const FRAGMENT_FILM = `
  {
    float facing = saturate(abs(dot(normal, geometry.viewDir)));
    float path = (0.9 + 1.7 * film.g) * sqrt(1.0 - 0.45 * (1.0 - facing * facing)) + uTime * ${HUE_DRIFT};
    vec3 bands = 0.5 + 0.5 * cos(6.2832 * (path * vec3(1.5, 1.85, 2.3) + 0.5));
    // A real wing shows only a hint of the film's colours, over a warm clear sheen.
    bands = mix(vec3(0.5, 0.45, 0.36), bands, ${iridescent ? '1.0' : '0.25'});
    vec3 tint = bands * bands * 2.6 * film.r * film.r;
    vec3 gleam = min(tint * (reflectedLight.indirectSpecular * 2.2 + reflectedLight.directSpecular * 0.35), 0.7);
    reflectedLight.indirectSpecular = gleam;
    reflectedLight.directSpecular = vec3(0.0);
    // The sun shines through from behind.
    float through = saturate(-dot(normal, geometry.viewDir) * dot(normal, directionalLights[0].direction) + 0.15);
    reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * through * 0.3;
    // The clear parts still reflect, so shine makes them less see-through.
    diffuseColor.a = min(1.0, diffuseColor.a + 0.9 * linearToRelativeLuminance(gleam));
  }`;

const openFan = (shader: THREE.Shader) => {
  Object.assign(shader.uniforms, fan);
  shader.vertexShader = FAN_GLSL + shader.vertexShader.replace('#include <beginnormal_vertex>', FAN_NORMAL).replace('#include <begin_vertex>', 'vec3 transformed = fanHere;');
};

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
    openFan(shader);
    shader.fragmentShader =
      `uniform float uTime;\n${HUE_GLSL}\n` +
      shader.fragmentShader.replace('#include <map_fragment>', FRAGMENT_MAP).replace('#include <aomap_fragment>', FRAGMENT_FILM);
  };
  m.customProgramCacheKey = () => 'membrane';
  return m;
}

/** Lets half the light past, so the wing casts a paler shadow than the solid body. */
export function membraneShadow() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, fan);
    shader.vertexShader = FAN_GLSL + shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = fanAt(uv);');
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'void main() {\n  if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5) discard;');
  };
  return m;
}
