/**
 * HIDE
 * The material behind everything solid on the dragon. Colour and finish come from the vertices; on top it adds
 * baked skin relief, colour that drifts and shifts with viewing angle like oil on water, and a clear glaze.
 */
import * as THREE from 'three';
import { skinRelief } from '../relief';
import { uTime } from '../scene';
import { truerSun } from '../sky';
import { followRig, uRig } from './rig';

/** Turns of the colour wheel per second. */
const HUE_DRIFT = 0.05;
export const HUE_GLSL = `
vec3 hueColour(float h, float s, float l) {
  vec3 rgb = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return pow(clamp(l + s * (rgb - 0.5) * (1.0 - abs(2.0 * l - 1.0)), 0.0, 1.0), vec3(2.2));
}
#define HUE_NOW (uTime * ${HUE_DRIFT})
`;
/** Tilts a normal by a slope given along a texture, using how the texture lies on the screen. */
export const TILT_GLSL = `
vec3 tilt(vec3 n, vec2 uv, vec2 slope) {
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
  vec2 tx = dFdx(uv), ty = dFdy(uv);
  vec3 across = cross(py, n), along = cross(n, px);
  vec3 u = across * tx.x + along * ty.x;
  vec3 v = across * tx.y + along * ty.y;
  float size = inversesqrt(max(max(dot(u, u), dot(v, v)), 1e-20));
  return normalize(n + (u * slope.x + v * slope.y) * size);
}
`;
export const uSkin = { value: skinRelief() as THREE.Texture };

const VERTEX_HEAD = 'attribute vec4 aColour, aFinish; varying vec4 vColour, vFinish; varying vec2 vSkin;\n';

const FRAGMENT_HEAD = `
${HUE_GLSL}${TILT_GLSL}
uniform float uTime;
uniform sampler2D uSkin;
varying vec4 vColour, vFinish;
varying vec2 vSkin;
`;

const FRAGMENT_SURFACE = `
  vec4 skin = texture2D(uSkin, vSkin * 1.6);
  float grain = vFinish.w;
  normal = tilt(normal, vSkin, (skin.xy * 2.0 - 1.0) * 0.85 * grain);
  float facing = saturate(dot(normal, normalize(vViewPosition)));
  float film = vColour.a;
  float mottle = mix(0.5, skin.a, 0.7);
  float open = vFinish.z * mix(1.0, smoothstep(0.2, 0.85, skin.b), grain * 0.8);
  float hue = vColour.x + (film > 0.0 ? HUE_NOW + (mottle - 0.5) * 0.09 : 0.0) + (1.0 - facing) * 0.34 * film;
  vec3 own = hueColour(hue, vColour.y, vColour.z * (0.78 + 0.44 * mottle));
  // Polished edges: thin plates catch a second colour at a glancing angle.
  vec3 edge = hueColour(hue + 0.16, 0.9, 0.55);
  float rim = pow(1.0 - facing, 3.0) * film;
  diffuseColor.rgb = own * (0.3 + 0.7 * open);
  metalnessFactor = vFinish.y;
  roughnessFactor = clamp(vFinish.x + (mottle - 0.5) * 0.22 + (1.0 - open) * 0.25, 0.06, 1.0);
  totalEmissiveRadiance += (own * 0.05 * film + edge * rim * 0.22) * open;`;

/** Creases see less light, and a clear glaze reflects from the smoother outer surface. */
const FRAGMENT_FINISH = `
  reflectedLight.directDiffuse *= 0.35 + 0.65 * open;
  // Capped, or a rim lit from behind breaks up into sparks too bright for antialiasing to smooth.
  reflectedLight.directSpecular = min(reflectedLight.directSpecular * open, vec3(1.6));
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.indirectSpecular *= open;
  float glaze = film * open * (0.04 + 0.6 * pow(1.0 - saturate(dot(geometryNormal, geometry.viewDir)), 5.0));
  vec3 bounce = inverseTransformDirection(reflect(-geometry.viewDir, normalize(mix(geometryNormal, normal, 0.4))), viewMatrix);
  reflectedLight.indirectSpecular += min(glaze * bilinearCubeUV(envMap, bounce, 6.0) * envMapIntensity, vec3(1.2));`;

export function hideMaterial() {
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: 1.15 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uRig, uSkin, uTime });
    shader.vertexShader =
      VERTEX_HEAD +
      followRig(shader.vertexShader).replace('#include <uv_vertex>', '#include <uv_vertex>\n  vColour = aColour; vFinish = aFinish; vSkin = uv;');
    shader.fragmentShader = truerSun(shader.fragmentShader)
      .replace('void main() {', `${FRAGMENT_HEAD}\nvoid main() {`)
      .replace('#include <normal_fragment_maps>', FRAGMENT_SURFACE)
      .replace('#include <aomap_fragment>', FRAGMENT_FINISH);
  };
  m.customProgramCacheKey = () => 'hide';
  return m;
}
