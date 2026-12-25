/**
 * SURFACE
 * The one material behind every solid piece of the locust and the stones. Colour and finish come from vertices painted by
 * `Part`; on top of the standard lighting it adds baked micro-relief, a clear lacquer reflection, and either
 * colour that drifts and shifts with viewing angle or light that seeps through amber chitin.
 */
import * as THREE from 'three';
import { iridescent } from './finish';
import { HUE_DRIFT, HUE_GLSL } from './iridescence';
import { uTime } from './scene';
import { switches } from './utils';

interface SurfaceOptions {
  /** For meshes bent by bones. */
  skinning?: boolean;
  /** For meshes that blend between shapes. */
  morphing?: boolean;
  /** Tiling micro-relief, projected from three sides so it needs no uv. */
  relief?: { texture: THREE.Texture; scale: number; strength: number };
  /** Relief wrapped on a ball, from `eyeRelief`. Also gives it the dark spot that follows the viewer. */
  eye?: THREE.Texture;
  /** Things drawn in uv space, from `forewingTextures`. Red: hue shift, green: brightness, blue: how open, alpha: roughness. */
  pattern?: THREE.Texture;
  /** Tangent-space relief to go with `pattern`. */
  patternRelief?: THREE.Texture;
  side?: THREE.Side;
  /** Brightness of reflections. */
  env?: number;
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
  vShapeNormal = objectNormal;
  vColour = vec4(aColour.x * 2.0 - 0.5, aColour.yzw);
  vFinish = aFinish;
`;

const FRAGMENT_HEAD = `
${HUE_GLSL}
uniform float uTime;
varying vec3 vShape;
varying vec3 vShapeNormal;
varying vec4 vColour;
varying vec4 vFinish;
#ifdef RELIEF
  uniform sampler2D uRelief;
  uniform vec2 uReliefScale;
#endif
#ifdef EYE
  uniform sampler2D uEye;
#endif
#if defined(RELIEF) || defined(EYE)
  uniform mat3 normalMatrix;
#endif
`;

const FRAGMENT_SURFACE = `
  float open = vFinish.z;
  float mottle = 0.5;
  float hue = vColour.x;
  float light = vColour.z;
  roughnessFactor = vFinish.x;
#if defined(USE_MAP) && !defined(EYE)
  {
    vec4 drawn = texture2D(map, vUv);
    hue += (drawn.r - 0.5) * ${iridescent ? '0.4' : '0.08'};
    light *= drawn.g * 2.0;
    open *= drawn.b;
    roughnessFactor = drawn.a;
  }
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
    float relief = vFinish.w;
    normal = normalize(normal + normalMatrix * slope * uReliefScale.y * relief);
    vec2 extra = w.x * rx.ba + w.y * ry.ba + w.z * rz.ba;
    open *= mix(1.0, 0.4 + 0.6 * smoothstep(0.1, 0.7, extra.x), relief);
    mottle = mix(0.5, extra.y, relief);
  }
#endif
#ifdef EYE
  {
    vec4 r = texture2D(uEye, vUv);
    normal = normalize(normalMatrix * (r.xyz * 2.0 - 1.0));
    open *= r.a;
    light *= 1.0 - 0.75 * smoothstep(0.85, 0.985, dot(geometryNormal, normalize(vViewPosition)));
  }
#endif
#ifdef IRIDESCENT
  float facing = saturate(abs(dot(normal, normalize(vViewPosition))));
  hue += vColour.a * (uTime * ${HUE_DRIFT} + (mottle - 0.5) * 0.08 + (1.0 - facing) * 0.32);
#endif
  vec3 own = hueColour(hue, vColour.y, light);
#ifdef IRIDESCENT
  metalnessFactor = 0.6 * vColour.a;
  totalEmissiveRadiance += own * 0.08 * vColour.a * open * pow(1.0 - facing, 1.5);
#endif
  diffuseColor.rgb *= own * (0.35 + 0.65 * open) * (0.6 + 0.8 * mottle);
  roughnessFactor = clamp(roughnessFactor + (mottle - 0.5) * 0.2 + (1.0 - open) * 0.2, 0.04, 1.0);`;

/** Crevices see less of the surroundings; the lacquer reflects from the smoother outer surface. */
const FRAGMENT_FINISH = `
#define LACQUER_BLUR 6.0
  reflectedLight.directDiffuse *= 0.4 + 0.6 * open;
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.indirectSpecular *= open;
#ifdef ENVMAP_TYPE_CUBE_UV
  if (vFinish.y > 0.0) {
    vec3 smoothNormal = normalize(mix(geometryNormal, normal, 0.35));
    vec3 bounce = inverseTransformDirection(reflect(-geometry.viewDir, smoothNormal), viewMatrix);
    float grazing = pow(1.0 - saturate(dot(smoothNormal, geometry.viewDir)), 5.0);
    reflectedLight.indirectSpecular +=
      vFinish.y * open * (0.04 + 0.5 * grazing) * bilinearCubeUV(envMap, bounce, LACQUER_BLUR) * envMapIntensity;
  }
#endif
#ifndef IRIDESCENT
  if (vColour.a > 0.0) {
    // Light that entered on the far side: wraps past the terminator, and shines through towards the viewer.
    vec3 deep = diffuseColor.rgb * sqrt(diffuseColor.rgb);
    vec3 toKey = directionalLights[0].direction;
    float lit = dot(normal, toKey);
    float wrap = saturate((lit + 0.7) / 1.7) - saturate(lit);
    float through = pow(saturate(-dot(geometry.viewDir, toKey)), 3.0);
    reflectedLight.directDiffuse += vColour.a * open * deep * directionalLights[0].color * (0.9 * wrap + 0.8 * through);
  }
#endif`;

export function surface(o: SurfaceOptions = {}) {
  const m = new THREE.MeshStandardMaterial({
    metalness: 0,
    envMapIntensity: o.env ?? 1.1,
    side: o.side ?? THREE.FrontSide,
    normalMap: o.patternRelief ?? null,
    // Three.js only provides uv when something uses a map, so the eye lends it one.
    map: o.pattern ?? o.eye ?? null,
    skinning: !!o.skinning,
    morphTargets: !!o.morphing,
    morphNormals: !!o.morphing,
  });
  Object.assign(m.defines, switches({ RELIEF: o.relief, EYE: o.eye, IRIDESCENT: iridescent }));
  const uniforms = {
    uTime,
    uEye: { value: o.eye ?? null },
    uRelief: { value: o.relief?.texture ?? null },
    uReliefScale: { value: new THREE.Vector2(o.relief?.scale, o.relief?.strength) },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace('#include <begin_vertex>', VERTEX_BODY);
    shader.fragmentShader =
      FRAGMENT_HEAD +
      shader.fragmentShader
        // The pattern is data, not colour, so it is read in FRAGMENT_SURFACE instead.
        .replace('#include <map_fragment>', '')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + FRAGMENT_SURFACE)
        .replace('#include <aomap_fragment>', FRAGMENT_FINISH);
  };
  // Three.js already tells programs apart by their switches.
  m.customProgramCacheKey = () => 'surface';
  return m;
}
