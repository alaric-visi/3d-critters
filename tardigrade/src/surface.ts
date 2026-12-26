/**
 * SURFACE
 * The material behind everything solid or gel-like. Each use supplies a little GLSL saying what its surface is
 * like; the shared part lights it, darkens its hollows, and covers it in a wet film that reflects the surroundings.
 */
import * as THREE from 'three';
import { uTime } from './scene';
import { CUTICLE } from './textures';
import { V3, glsl, glslVec } from './utils';

interface SurfaceOptions {
  /** Declared in both shaders. */
  varyings?: string;
  /** Extra declarations, for the vertex and fragment shaders. */
  vertexHead?: string;
  head?: string;
  /** May change `objectNormal`, before the skeleton bends it. */
  normal?: string;
  /** May change `transformed`, the position, before the skeleton bends it. */
  shape?: string;
  /** Runs last in the vertex shader. */
  vertex?: string;
  /** Is given `toEye`, `facing` (1 where the surface faces the viewer, worked out before any change to `normal`) and
   * `uRelief`. May change `normal`, `own` (colour), `rough`, `open` (1 on a peak, 0 in a hollow), `film` (wetness),
   * `through` (light passing through), `glow`, `cover` (opacity) and `dazzle` (how bright a reflection may get). */
  paint: string;
  uniforms?: Record<string, THREE.IUniform>;
  /** For things only ever seen through something else: leaves out reflections, which would hardly show. */
  within?: boolean;
}

/** Light from all around, as nine terms that vary smoothly with direction. `environment.ts` fills them in. */
export const AROUND = 9;
export const uAround = { value: Array.from({ length: AROUND }, () => V3()) };

const HEAD = `
uniform float uTime;
uniform sampler2D uRelief;
uniform vec3 uAround[${AROUND}];
vec3 toView(vec3 way) { return normalize((viewMatrix * vec4(way, 0.0)).xyz); }
vec3 hueColour(float h, float s, float l) {
  vec3 rgb = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return pow(clamp(l + s * (rgb - 0.5) * (1.0 - abs(2.0 * l - 1.0)), 0.0, 1.0), vec3(2.2));
}
/** Moving net of light under rippling water. */
float caustic(vec2 p) {
  float c = 0.0;
  for (int i = 0; i < 2; i++) {
    float k = float(i);
    vec2 q = p * (1.7 + k) + 1.5 * vec2(sin(uTime * 0.4 + k * 2.1), cos(uTime * 0.33 + k * 1.3));
    float wave = abs(sin(q.x + sin(q.y * 1.3 + uTime * 0.7)) * sin(q.y + sin(q.x * 1.1 - uTime * 0.6)));
    c += pow(wave, 6.0);
  }
  return c;
}
`;

const LIGHT_GLSL = `
  reflectedLight.directDiffuse *= 0.35 + 0.65 * open;
  reflectedLight.directSpecular = min(reflectedLight.directSpecular * open, vec3(dazzle));
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular * open, vec3(0.5 * dazzle));
#ifdef ENVMAP_TYPE_CUBE_UV
  if (film > 0.0) {
    // The film is smoother than what lies under it.
    vec3 skin = normalize(mix(geometryNormal, normal, 0.5));
    vec3 bounce = inverseTransformDirection(reflect(-geometry.viewDir, skin), viewMatrix);
    float grazing = pow(1.0 - saturate(dot(skin, geometry.viewDir)), 5.0);
    reflectedLight.indirectSpecular += min(film * open * (0.045 + 0.55 * grazing) * bilinearCubeUV(envMap, bounce, 6.0) * envMapIntensity, vec3(0.6 * dazzle));
  }
#endif
  if (through > 0.0) {
    // Light that entered on the far side wraps past the edge of the shadow and shines towards the viewer.
    vec3 toKey = directionalLights[0].direction;
    float lit = dot(normal, toKey);
    float wrap = saturate((lit + 0.8) / 1.8) - saturate(lit);
    float behind = pow(saturate(-dot(geometry.viewDir, toKey)), 2.0);
    reflectedLight.directDiffuse += through * open * own * directionalLights[0].color * (0.7 * wrap + 0.8 * behind);
  }
  // A highlight on clear jelly is as bright as on a solid.
  vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
  diffuseColor.a = saturate(cover + 1.3 * max(shine.r, max(shine.g, shine.b)));`;

/** Reading the surroundings' own blurriest level instead looks the same, but takes four texture reads. */
const AMBIENT_GLSL = `
  vec3 n = inverseTransformDirection(geometry.normal, viewMatrix);
  iblIrradiance += PI * envMapIntensity * max(vec3(0.0), uAround[0] + uAround[1] * n.x + uAround[2] * n.y + uAround[3] * n.z
    + uAround[4] * n.x * n.y + uAround[5] * n.y * n.z + uAround[6] * n.z * n.x + uAround[7] * (n.x * n.x - n.y * n.y) + uAround[8] * (3.0 * n.z * n.z - 1.0));`;
const REFLECTION_GLSL = `
  radiance += getLightProbeIndirectRadiance(geometry.viewDir, geometry.normal, material.specularRoughness, maxMipLevel);`;

/** Nine reads in a disc, where Three.js takes seventeen. The blur is so narrow that the two look alike. */
const SHADOW_DISC = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
const SHADOWS_GLSL = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  /shadow = \([^;]*\) \* \( 1\.0 \/ 17\.0 \);/,
  `shadow = (${SHADOW_DISC.map((at) => `texture2DCompare(shadowMap, shadowCoord.xy + dx1 * ${glslVec(at)}, shadowCoord.z)`).join(' + ')}) / ${glsl(SHADOW_DISC.length)};`,
);

/** For `replace`: adds lines after one of the chunks that make up a Three.js shader. */
export const after = (chunk: string, extra = '') => [`#include <${chunk}>`, `#include <${chunk}>\n${extra}`] as const;

export function surface(o: SurfaceOptions, settings: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: 0.8, roughness: 0.5, ...settings });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime, uAround, uRelief: { value: CUTICLE } }, o.uniforms);
    shader.vertexShader =
      `uniform float uTime;\n${o.varyings ?? ''}\n${o.vertexHead ?? ''}\n` +
      shader.vertexShader
        .replace(...after('beginnormal_vertex', o.normal))
        .replace(...after('begin_vertex', o.shape))
        .replace(...after('project_vertex', o.vertex));
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${HEAD}${o.varyings ?? ''}\n${o.head ?? ''}\nvoid main() {`)
      .replace(
        '#include <normal_fragment_maps>',
        `
        vec3 own = diffuseColor.rgb, glow = vec3(0.0), toEye = normalize(vViewPosition);
        float facing = saturate(dot(normal, toEye)), rough = roughness, open = 1.0, film = 0.0, through = 0.0, cover = opacity, dazzle = 1.0;
        ${o.paint}
        diffuseColor.rgb = own;
        roughnessFactor = clamp(rough + (1.0 - open) * 0.2, 0.05, 1.0);
        totalEmissiveRadiance += glow;`,
      )
      .replace('#include <shadowmap_pars_fragment>', SHADOWS_GLSL)
      .replace('#include <lights_fragment_maps>', AMBIENT_GLSL + (o.within ? '' : REFLECTION_GLSL))
      .replace('#include <aomap_fragment>', LIGHT_GLSL);
  };
  // Materials with the same GLSL share a program.
  const key = [o.varyings, o.vertexHead, o.head, o.normal, o.shape, o.vertex, o.paint, o.within].join('|');
  m.customProgramCacheKey = () => key;
  return m;
}
