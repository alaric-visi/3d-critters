/**
 * IRIDESCENT MATERIAL
 * Hue drifts with time and shifts with viewing angle, like a beetle's thin-film shell.
 * On top of the standard lighting it adds baked micro-relief and a clear lacquer reflection.
 */
import * as THREE from 'three';
import { uTime } from './scene';

/** Shared so hair and cuticle drift through the colours together. */
export const HUE_GLSL = `
vec3 hueColour(float h, float s, float l) {
  vec3 rgb = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return pow(l + s * (rgb - 0.5) * (1.0 - abs(2.0 * l - 1.0)), vec3(2.2));
}
`;
/** Turns of the colour wheel per second. */
export const HUE_DRIFT = 0.05;

interface IriOptions {
  hue?: number;
  sat?: number;
  light?: number;
  iri?: number;
  rough?: number;
  metal?: number;
  env?: number;
  /** Strength of the clear lacquer reflection. */
  coat?: number;
  /** Read hue, finish and openness from vertices painted by `Part`. */
  painted?: boolean;
  /** Tiling micro-relief, projected from three sides so it needs no uv. */
  relief?: { texture: THREE.Texture; scale: number; strength: number };
  /** Relief wrapped on a ball, from `globeRelief` or `eyeRelief`. */
  ball?: THREE.Texture;
  /** Dark spot that follows the viewer, as in a compound eye. */
  pupil?: boolean;
  /** Wing membrane: colour data and raised veins. */
  membrane?: { pattern: THREE.Texture; relief: THREE.Texture };
}

interface IriUniforms {
  uHue: { value: number };
  uAlpha: { value: number };
}
export type IriMaterial = THREE.MeshStandardMaterial & { userData: { uniforms: IriUniforms } };

const VERTEX_HEAD = `
varying vec3 vShape;
varying vec3 vShapeNormal;
#ifdef PAINTED
  attribute vec4 aColour;
  attribute vec4 aFinish;
  varying vec4 vColour;
  varying vec4 vFinish;
#endif
`;
const VERTEX_BODY = `#include <begin_vertex>
  vShape = position;
  vShapeNormal = normal;
#ifdef PAINTED
  vColour = aColour;
  vFinish = aFinish;
#endif
`;

const FRAGMENT_HEAD = `
uniform float uTime, uHue, uSat, uLight, uIri, uAlpha, uCoat;
varying vec3 vShape;
varying vec3 vShapeNormal;
#ifdef PAINTED
  varying vec4 vColour;
  varying vec4 vFinish;
#endif
#ifdef RELIEF
  uniform sampler2D uRelief;
  uniform vec2 uReliefScale;
#endif
#if defined(RELIEF) || defined(BALL)
  uniform mat3 normalMatrix;
#endif
${HUE_GLSL}`;

/** `film`: brightness, hue offset, structural colour, opacity. */
const FRAGMENT_MAP = `
  vec4 film = vec4(0.5263, 0.0, 1.0, 1.0);
#ifdef MEMBRANE
  film = texture2D(map, vUv);
#endif
  diffuseColor.a *= film.a * uAlpha;`;

const FRAGMENT_SURFACE = `
  float open = 1.0;
  float mottle = 0.5;
  float hue = uHue, sat = uSat, light = uLight, iri = uIri * film.b;
  float relief = 1.0;
#ifdef PAINTED
  hue += vColour.x * 2.0 - 0.5;
  sat = vColour.y;
  light = vColour.z;
  iri = vColour.w;
  roughnessFactor = vFinish.x;
  metalnessFactor = vFinish.y;
  open = vFinish.z;
  relief = vFinish.w;
#endif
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
    open *= mix(1.0, 0.35 + 0.65 * smoothstep(0.1, 0.7, extra.x), min(relief, 1.0));
    mottle = extra.y;
  }
#endif
#ifdef BALL
  {
    vec4 r = texture2D(map, vUv);
    normal = normalize(normalMatrix * (r.xyz * 2.0 - 1.0));
    open *= r.a;
  }
#endif
  float facing = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
  float hueNow = uTime * ${HUE_DRIFT} + hue + film.g + (mottle - 0.5) * 0.16 + (1.0 - facing) * 0.4 * iri;
  float lightNow = clamp(light * film.r * 1.9 * (0.3 + 0.7 * open) * (0.8 + 0.4 * mottle), 0.0, 0.8);
#ifdef PUPIL
  float gaze = dot(geometryNormal, normalize(vViewPosition));
  lightNow *= 1.0 - 0.8 * smoothstep(0.86, 0.985, gaze);
  hueNow += 0.05 * sin(vShape.y * 26.0);
#endif
  vec3 shell = hueColour(hueNow, sat * (0.3 + 0.7 * film.b), lightNow);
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
    vec3 smoothNormal = normalize(mix(geometryNormal, normal, 0.2));
    vec3 bounce = inverseTransformDirection(reflect(-geometry.viewDir, smoothNormal), viewMatrix);
    float grazing = pow(1.0 - saturate(dot(smoothNormal, geometry.viewDir)), 5.0);
    reflectedLight.indirectSpecular +=
      uCoat * open * (0.04 + 0.7 * grazing) * bilinearCubeUV(envMap, bounce, LACQUER_BLUR) * envMapIntensity;
  }
#endif`;

export function iriMat(o: IriOptions = {}) {
  const m = new THREE.MeshStandardMaterial({
    roughness: o.rough ?? 0.32,
    metalness: o.metal ?? 0.6,
    envMapIntensity: o.env ?? 1,
    side: o.membrane ? THREE.DoubleSide : THREE.FrontSide,
    transparent: !!o.membrane,
    depthWrite: !o.membrane,
    map: o.membrane?.pattern ?? o.ball ?? null,
    normalMap: o.membrane?.relief ?? null,
  }) as IriMaterial;
  const flags = {
    PAINTED: !!o.painted,
    RELIEF: !!o.relief,
    BALL: !!o.ball,
    PUPIL: !!o.pupil,
    MEMBRANE: !!o.membrane,
  };
  const used = Object.entries(flags).flatMap(([name, on]) => (on ? [name] : []));
  m.defines = Object.fromEntries(used.map((name) => [name, '']));
  const uniforms = {
    uTime,
    uHue: { value: o.hue ?? 0 },
    uSat: { value: o.sat ?? 0.85 },
    uLight: { value: o.light ?? 0.5 },
    uIri: { value: o.iri ?? 1 },
    uAlpha: { value: 1 },
    uCoat: { value: o.coat ?? 1 },
    uRelief: { value: o.relief?.texture ?? null },
    uReliefScale: { value: new THREE.Vector2(o.relief?.scale, o.relief?.strength) },
  };
  m.userData = { uniforms };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace('#include <begin_vertex>', VERTEX_BODY);
    shader.fragmentShader =
      FRAGMENT_HEAD +
      shader.fragmentShader
        .replace('#include <map_fragment>', FRAGMENT_MAP)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + FRAGMENT_SURFACE)
        .replace('#include <aomap_fragment>', FRAGMENT_LACQUER);
  };
  m.customProgramCacheKey = () => 'iri' + used.join();
  return m;
}
