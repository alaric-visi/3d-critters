/**
 * WET
 * The material behind everything solid. Each use supplies a little GLSL saying what its surface is like; the
 * shared part lights it, darkens its hollows and covers it in a clear film of rain that reflects the garden.
 */
import * as THREE from 'three';
import { uTime } from './scene';
import type { Spine } from './spine';

interface WetOptions {
  /** Tells programs apart. Two materials with one name must have the same GLSL. */
  name: string;
  /** GLSL for the point on the surface, in the same units both ways. Relief follows it. */
  place?: string;
  /** Extra declarations, for the vertex and fragment shaders. */
  vertexHead?: string;
  head?: string;
  /** Extra vertex GLSL. */
  vertex?: string;
  /** Sets `slope`, and `open`: 1 for a peak, 0 for a hollow. */
  relief?: string;
  /** Changes `own` (colour), `rough`, `metal`, `film` (wetness), `through` (light passing through),
   * `glow`, and `dazzle` (how bright a reflection may get). */
  paint?: string;
  uniforms?: Record<string, THREE.IUniform>;
  /** Bends with an animal, after moving as `flex` says. */
  spine?: Spine;
  flex?: string;
}

/** Tilts a normal by a slope given along `at`, using how `at` lies on the screen. */
const TILT_GLSL = `
vec3 tilt(vec3 n, vec2 at, vec2 slope) {
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
  vec2 tx = dFdx(at), ty = dFdy(at);
  vec3 across = cross(py, n), along = cross(n, px);
  vec3 u = across * tx.x + along * ty.x;
  vec3 v = across * tx.y + along * ty.y;
  float size = inversesqrt(max(max(dot(u, u), dot(v, v)), 1e-20));
  return normalize(n - (u * slope.x + v * slope.y) * size);
}
vec2 slopeOf(vec4 relief) { return relief.xy * 2.0 - 1.0; }
`;
export const HUE_GLSL = `
vec3 hueColour(float h, float s, float l) {
  vec3 rgb = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return pow(clamp(l + s * (rgb - 0.5) * (1.0 - abs(2.0 * l - 1.0)), 0.0, 1.0), vec3(2.2));
}
`;

const FILM_GLSL = `
  reflectedLight.directDiffuse *= 0.4 + 0.6 * open;
  // Capped, or edges lit from behind break up into sparks too bright for antialiasing to smooth.
  reflectedLight.directSpecular = min(reflectedLight.directSpecular * open, vec3(dazzle));
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular * open, vec3(0.45 * dazzle));
#ifdef ENVMAP_TYPE_CUBE_UV
  if (film > 0.0) {
    vec3 skin = normalize(mix(geometryNormal, normal, 0.45));
    vec3 bounce = inverseTransformDirection(reflect(-geometry.viewDir, skin), viewMatrix);
    float grazing = pow(1.0 - saturate(dot(skin, geometry.viewDir)), 5.0);
    reflectedLight.indirectSpecular += min(film * open * (0.045 + 0.6 * grazing) * bilinearCubeUV(envMap, bounce, 6.0) * envMapIntensity, vec3(0.5 * dazzle));
  }
#endif
  if (through > 0.0) {
    // Light that entered on the far side wraps past the edge of the shadow and shines towards the viewer.
    vec3 toKey = directionalLights[0].direction;
    float lit = dot(normal, toKey);
    float wrap = saturate((lit + 0.8) / 1.8) - saturate(lit);
    float behind = pow(saturate(-dot(geometry.viewDir, toKey)), 2.0);
    reflectedLight.directDiffuse += through * open * own * directionalLights[0].color * (0.7 * wrap + 0.8 * behind);
  }`;

export function wet(o: WetOptions, settings: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: 1.1, ...settings });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime }, o.uniforms);
    o.spine?.attach(shader, o.flex);
    const time = o.spine ? '' : 'uniform float uTime;\n';
    shader.vertexShader =
      `${time}varying vec2 vPlace;\n${o.vertexHead ?? ''}\n` +
      shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n vPlace = ${o.place ?? 'uv'};\n${o.vertex ?? ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform float uTime;\nvarying vec2 vPlace;\n${TILT_GLSL}${o.head ?? ''}\nvoid main() {`)
      .replace(
        '#include <normal_fragment_maps>',
        `
        vec3 own = diffuseColor.rgb, glow = vec3(0.0);
        float rough = roughness, metal = metalness, open = 1.0, film = 1.0, through = 0.0, dazzle = 1.0;
        vec2 slope = vec2(0.0);
        ${o.relief ?? ''}
        normal = tilt(normal, vPlace, slope);
        float facing = saturate(dot(normal, normalize(vViewPosition)));
        ${o.paint ?? ''}
        diffuseColor.rgb = own;
        roughnessFactor = clamp(rough + (1.0 - open) * 0.2, 0.05, 1.0);
        metalnessFactor = metal;
        totalEmissiveRadiance += glow;`,
      )
      .replace('#include <aomap_fragment>', FILM_GLSL);
  };
  m.customProgramCacheKey = () => 'wet ' + o.name;
  return m;
}
