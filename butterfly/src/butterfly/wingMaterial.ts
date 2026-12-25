/**
 * WING MATERIAL
 * A wing is a mosaic: the pattern is looked up at the middle of each scale, so every scale has one colour,
 * tilt and shine. Hue drifts with time and shifts with viewing angle, like thin-film structural colour.
 */
import * as THREE from 'three';
import { FLEX_GLSL, type Flex } from '../flex';
import { HUE_DRIFT, HUE_GLSL } from '../iridescence';
import { uTime } from '../scene';
import { SCALES, SCALE_REACH, scaleTile } from '../textures';

interface WingSkin {
  /** Brightness, hue offset, strength of structural colour, and the cut-out shape. */
  pattern: THREE.Texture;
  /** Slope of the raised veins, how much of each point is vein, and the soft shade beside veins. */
  relief: THREE.Texture;
  /** Wing-space size covered by both. */
  size: THREE.Vector2;
  hue: number;
  flex: Flex;
}

/** Wing-space size of one tile of scales. */
const TILE = 0.54;

const bendVertices = (shader: THREE.Shader, flex: Flex) => {
  Object.assign(shader.uniforms, flex);
  shader.vertexShader =
    FLEX_GLSL +
    shader.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = flexNormal(position, objectNormal);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed.y += flexLift(position);');
};

const FRAGMENT_HEAD = `
uniform float uTime, uHue;
uniform vec2 uTiles;
uniform sampler2D uRelief, uShape, uPlace;
uniform mat3 normalMatrix;
varying vec3 vWingNormal;
${HUE_GLSL}
/** The pattern jumps from scale to scale, so take its blur level from the smooth uv instead. */
vec4 patternAt(vec2 at) {
#if __VERSION__ >= 300
  return textureGrad(map, at, dFdx(vUv), dFdy(vUv));
#else
  return texture2D(map, at);
#endif
}
`;

const FRAGMENT_MAP = `
  float cut = texture2D(map, vUv).a;
  // Sharpens the outline to one pixel, which coverage then smooths.
  diffuseColor.a = clamp((cut - 0.5) / max(fwidth(cut), 1e-4) + 0.5, 0.0, 1.0);
  if (diffuseColor.a < 0.02) discard;
  vec2 tile = vUv * uTiles;
  vec4 place = texture2D(uPlace, tile);
  vec4 plate = texture2D(uShape, tile);
  vec2 middle = vUv + (place.rg - 0.5) * ${SCALE_REACH.toFixed(1)} / (vec2(${SCALES.along}.0, ${SCALES.across}.0) * uTiles);
  vec4 pat = patternAt(middle);
  vec4 veins = texture2D(uRelief, vUv);
  float bare = veins.b;`;

const FRAGMENT_SURFACE = `
  float under = gl_FrontFacing ? 0.0 : 1.0;
  {
    // Slopes run along x and z of the wing.
    vec2 slope = (veins.rg * 2.0 - 1.0) * 1.5 + (1.0 - bare) * ((plate.rg * 2.0 - 1.0) * 0.55 + (place.ba - 0.5) * 0.22);
    vec3 n = normalize(vWingNormal) + vec3(slope.x, 0.0, slope.y);
    normal = normalize(normalMatrix * n) * (1.0 - 2.0 * under);
  }
  float facing = saturate(abs(dot(normal, normalize(vViewPosition))));
  // The underside is duller and paler: camouflage for when the wings are closed.
  float shimmer = pat.b * mix(1.0, 0.45, under);
  float hue = uTime * ${HUE_DRIFT} + uHue + pat.g + (1.0 - facing) * 0.45 * shimmer + (place.b - 0.5) * 0.07 + under * 0.05;
  float light = clamp(0.95 * pat.r, 0.0, 0.8);
  light = mix(light, light * 0.8 + 0.07, under) * (0.72 + 0.42 * plate.a) * (0.62 + 0.5 * plate.b) * (1.0 - 0.45 * veins.a);
  light = mix(light, 0.035, bare);
  vec3 scales = hueColour(hue, 0.9 * (0.35 + 0.65 * pat.b) * mix(1.0, 0.8, under), light);
  diffuseColor.rgb = scales;
  float dark = 1.0 - smoothstep(0.06, 0.3, light);
  metalnessFactor = 0.35 * shimmer * (1.0 - dark);
  roughnessFactor = mix(mix(0.6, 0.34, shimmer), 0.62, dark);
  // A little light of their own keeps the colours alive on the side away from the moon.
  totalEmissiveRadiance += scales * (0.2 + 0.15 * shimmer * pow(1.0 - facing, 1.5));`;

/** Dark scales soak light up; bright ones let it shine through from behind. */
const FRAGMENT_LIGHT = `
  reflectedLight.directDiffuse *= 0.62;
  // Shine takes the colour of the scale, so a wing seen edge-on glows instead of whiting out.
  vec3 gleam = mix(vec3(0.12), min(scales * 2.2 + 0.06, 1.0), 1.0 - dark);
  reflectedLight.directSpecular *= 0.7 * gleam;
  reflectedLight.indirectSpecular *= 1.2 * gleam;
  {
    float behind = saturate(-dot(normal, directionalLights[0].direction));
    vec3 stained = scales * (0.35 + scales);
    reflectedLight.directDiffuse += stained * directionalLights[0].color * behind * 0.75 * (1.0 - bare);
    // Fill in where the moon does not reach, so a turned or shaded wing stays as vivid as a lit one.
    float lit = max(reflectedLight.directDiffuse.r, max(reflectedLight.directDiffuse.g, reflectedLight.directDiffuse.b));
    totalEmissiveRadiance += scales * 0.38 * exp(-6.0 * lit);
  }`;

export function wingMaterial({ pattern, relief, size, hue, flex }: WingSkin) {
  const m = new THREE.MeshStandardMaterial({
    map: pattern,
    side: THREE.DoubleSide,
    alphaToCoverage: true,
    envMapIntensity: 1.1,
  });
  const { shape, place } = scaleTile();
  const uniforms = {
    uTime,
    uHue: { value: hue },
    uTiles: { value: size.clone().divideScalar(TILE) },
    uRelief: { value: relief },
    uShape: { value: shape },
    uPlace: { value: place },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    bendVertices(shader, flex);
    shader.vertexShader =
      'varying vec3 vWingNormal;\n' +
      shader.vertexShader.replace('#include <defaultnormal_vertex>', 'vWingNormal = objectNormal;\n#include <defaultnormal_vertex>');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\n' + FRAGMENT_HEAD)
      .replace('#include <map_fragment>', FRAGMENT_MAP)
      .replace('#include <normal_fragment_maps>', FRAGMENT_SURFACE)
      .replace('#include <aomap_fragment>', FRAGMENT_LIGHT);
  };
  m.customProgramCacheKey = () => 'wing';
  return m;
}

/** The same bent, cut-out shape for the shadow map. */
export function wingShadow(pattern: THREE.Texture, flex: Flex) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: pattern, alphaTest: 0.5 });
  m.onBeforeCompile = (shader) => bendVertices(shader, flex);
  m.customProgramCacheKey = () => 'wingShadow';
  return m;
}
