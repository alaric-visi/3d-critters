/**
 * IRIDESCENT SHELL
 * Hue drifts with time and shifts with viewing angle, like a beetle's thin-film cuticle. Colour and finish
 * come from vertices painted by `paint`; on top of the standard lighting it adds baked relief and a clear
 * lacquer reflection.
 */
import * as THREE from 'three';
import { uTime } from './scene';

/** Shared so hair and shell drift through the colours together. */
export const HUE_GLSL = `
vec3 hueColour(float h, float s, float l) {
  vec3 rgb = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return pow(l + s * (rgb - 0.5) * (1.0 - abs(2.0 * l - 1.0)), vec3(2.2));
}
`;
/** Turns of the colour wheel per second. */
export const HUE_DRIFT = 0.05;

interface ShellOptions {
  env?: number;
  /** Strength of the clear lacquer reflection. */
  coat?: number;
  /** Tiling micro-relief, projected from three sides so it needs no uv. */
  relief?: { texture: THREE.Texture; scale: number; strength: number };
  /** Relief laid on by uv, in the same format as `relief`. */
  wrap?: { texture: THREE.Texture; strength: number };
  /** Relief wrapped on a ball, from `eyeRelief`, with a dark spot that follows the viewer. */
  eye?: THREE.Texture;
}

const VERTEX_HEAD = `
attribute vec4 aColour;
attribute vec4 aFinish;
varying vec3 vShape;
varying vec3 vShapeNormal;
varying vec4 vColour;
varying vec4 vFinish;
`;
const VERTEX_BODY = `#include <begin_vertex>
  vShape = position;
  vShapeNormal = normal;
  vColour = aColour;
  vFinish = aFinish;
`;

const FRAGMENT_HEAD = `
uniform float uTime, uCoat;
varying vec3 vShape;
varying vec3 vShapeNormal;
varying vec4 vColour;
varying vec4 vFinish;
#ifdef RELIEF
  uniform sampler2D uRelief;
  uniform vec2 uReliefScale;
#endif
#if defined(RELIEF) || defined(EYE)
  uniform mat3 normalMatrix;
#endif
${HUE_GLSL}`;

/** Every relief texture holds slope in red and green, openness in blue and mottling in alpha. */
const FRAGMENT_SURFACE = `
  float hue = vColour.x * 2.0 - 0.5, sat = vColour.y, light = vColour.z, iri = vColour.w;
  roughnessFactor = vFinish.x;
  metalnessFactor = vFinish.y;
  float open = vFinish.z;
  float relief = vFinish.w;
  float mottle = 0.5;
#ifdef RELIEF
  {
    vec3 n = normalize(vShapeNormal);
    vec3 w = n * n;
    w *= w;
    w /= w.x + w.y + w.z;
    vec3 p = vShape * uReliefScale.x;
    vec4 rx = texture2D(uRelief, p.zy);
    vec4 ry = texture2D(uRelief, p.xz + 0.37);
    vec4 rz = texture2D(uRelief, p.xy + 0.71);
    vec3 slope = w.x * vec3(0.0, rx.yx * 2.0 - 1.0) + w.z * vec3(rz.xy * 2.0 - 1.0, 0.0);
    slope.xz += w.y * (ry.xy * 2.0 - 1.0);
    normal = normalize(normalMatrix * (n + slope * uReliefScale.y * relief));
    vec2 extra = w.x * rx.ba + w.y * ry.ba + w.z * rz.ba;
    open *= mix(1.0, 0.35 + 0.65 * smoothstep(0.1, 0.7, extra.x), relief);
    mottle = extra.y;
  }
#endif
#ifdef WRAP
  {
    vec4 r = texture2D(normalMap, vUv);
    vec2 slope = (r.xy * 2.0 - 1.0) * normalScale * relief;
    normal = perturbNormal2Arb(-vViewPosition, normal, vec3(slope, 1.0), faceDirection);
    open *= mix(1.0, r.b, relief);
    mottle = r.a;
  }
#endif
#ifdef EYE
  {
    vec4 r = texture2D(map, vUv);
    normal = normalize(normalMatrix * (r.xyz * 2.0 - 1.0));
    open *= r.a;
  }
#endif
  float facing = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
  float hueNow = uTime * ${HUE_DRIFT} + hue + (mottle - 0.5) * 0.16 + (1.0 - facing) * 0.4 * iri;
  float lightNow = clamp(light * (0.3 + 0.7 * open) * (0.8 + 0.4 * mottle), 0.0, 0.8);
#ifdef EYE
  float gaze = dot(geometryNormal, normalize(vViewPosition));
  lightNow *= 1.0 - 0.8 * smoothstep(0.86, 0.985, gaze);
#endif
  vec3 shell = hueColour(hueNow, sat, lightNow);
  diffuseColor.rgb = shell;
  roughnessFactor = clamp(roughnessFactor + (mottle - 0.5) * 0.18 + (1.0 - open) * 0.25, 0.05, 1.0);
  totalEmissiveRadiance += shell * 0.1 * iri * open * pow(1.0 - facing, 1.5);`;

/** Crevices see less of the surroundings; the lacquer reflects from the smooth outer surface. */
const FRAGMENT_LACQUER = `
#define LACQUER_BLUR 6.0
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.indirectSpecular *= open;
#ifdef ENVMAP_TYPE_CUBE_UV
  {
    vec3 smoothNormal = normalize(mix(geometryNormal, normal, 0.25));
    vec3 bounce = inverseTransformDirection(reflect(-geometry.viewDir, smoothNormal), viewMatrix);
    float grazing = pow(1.0 - saturate(dot(smoothNormal, geometry.viewDir)), 5.0);
    reflectedLight.indirectSpecular +=
      uCoat * open * (0.04 + 0.7 * grazing) * bilinearCubeUV(envMap, bounce, LACQUER_BLUR) * envMapIntensity;
  }
#endif`;

export function shellMaterial({ env = 1, coat = 1, relief, wrap, eye }: ShellOptions): THREE.Material {
  const m = new THREE.MeshStandardMaterial({
    envMapIntensity: env,
    // Three.js only provides uv when something uses a map, so the eye lends it one.
    map: eye ?? null,
    normalMap: wrap?.texture ?? null,
  });
  if (wrap) m.normalScale.setScalar(wrap.strength);
  const used = Object.entries({ RELIEF: relief, WRAP: wrap, EYE: eye }).flatMap(([name, on]) => (on ? [name] : []));
  m.defines = { ...m.defines, ...Object.fromEntries(used.map((name) => [name, ''])) };
  const uniforms = {
    uTime,
    uCoat: { value: coat },
    uRelief: { value: relief?.texture ?? null },
    uReliefScale: { value: new THREE.Vector2(relief?.scale, relief?.strength) },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace('#include <begin_vertex>', VERTEX_BODY);
    shader.fragmentShader =
      FRAGMENT_HEAD +
      shader.fragmentShader
        .replace('#include <map_fragment>', '')
        .replace('#include <normal_fragment_maps>', FRAGMENT_SURFACE)
        .replace('#include <aomap_fragment>', FRAGMENT_LACQUER);
  };
  m.customProgramCacheKey = () => 'shell' + used.join();
  return m;
}
