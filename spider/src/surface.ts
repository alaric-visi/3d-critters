/**
 * SURFACE
 * The one material behind every solid piece of both animals and the plants. Colour and finish come from vertices painted by
 * `Part`; on top of the standard lighting it adds baked micro-relief, a clear lacquer reflection, and either
 * colour that drifts and shifts with viewing angle or light that seeps through thin shell.
 */
import * as THREE from 'three';
import { iridescent } from './finish';
import { HUE_DRIFT, HUE_GLSL } from './iridescence';
import { uTime } from './scene';
import { switches } from './utils';

interface SurfaceOptions {
  /** For meshes bent by bones. */
  skinning?: boolean;
  /** Tiling micro-relief, projected from three sides so it needs no uv. */
  relief?: { texture: THREE.Texture; scale: number; strength: number };
  side?: THREE.Side;
  /** Brightness of reflections. */
  env?: number;
  /** Shader code that moves `transformed` before it is placed. */
  move?: string;
  /** Hides the parts that have not been covered in silk yet: 0 none of it shows, 1 all of it. */
  cover?: { value: number };
}

const VERTEX_HEAD = `
uniform float uTime;
attribute vec4 aColour;
attribute vec4 aFinish;
varying vec3 vShape;
varying vec3 vShapeNormal;
varying mat3 vTurn;
varying vec4 vColour;
varying vec4 vFinish;
`;
/** Relief is projected in the shape's own frame, then turned to face the way the joint does. */
const VERTEX_BODY = `#include <begin_vertex>
  vShape = position;
  vShapeNormal = normal;
  vTurn = normalMatrix;
#ifdef USE_SKINNING
  vTurn = normalMatrix * mat3(skinMatrix);
#endif
#ifdef USE_INSTANCING
  vTurn = normalMatrix * mat3(instanceMatrix);
  vTurn = mat3(normalize(vTurn[0]), normalize(vTurn[1]), normalize(vTurn[2]));
#endif
  vColour = vec4(aColour.x * 2.0 - 0.5, aColour.yzw);
  vFinish = aFinish;
`;

const FRAGMENT_HEAD = `
${HUE_GLSL}
uniform float uTime;
varying vec3 vShape;
varying vec3 vShapeNormal;
varying mat3 vTurn;
varying vec4 vColour;
varying vec4 vFinish;
#ifdef RELIEF
  uniform sampler2D uRelief;
  uniform vec2 uReliefScale;
#endif
#ifdef COVER
  uniform float uCover;
#endif
`;

const FRAGMENT_SURFACE = `
  float open = vFinish.z;
  float mottle = 0.5;
  float hue = vColour.x;
  float light = vColour.z;
  roughnessFactor = vFinish.x;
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
    normal = normalize(normal + vTurn * slope * uReliefScale.y * relief);
    vec2 extra = w.x * rx.ba + w.y * ry.ba + w.z * rz.ba;
    open *= mix(1.0, 0.4 + 0.6 * smoothstep(0.1, 0.7, extra.x), relief);
    mottle = mix(0.5, extra.y, relief);
  #ifdef COVER
    // Silk goes on in bands round the prey, thickening as it is wound.
    float bands = 0.5 + 0.5 * sin(vShape.z * 21.0 + 5.0 * vShape.x + 3.0 * vShape.y);
    if (uCover < 0.999 && 0.45 * bands + 0.55 * extra.x > uCover * 1.25 - 0.1) discard;
  #endif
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
    skinning: !!o.skinning,
  });
  Object.assign(m.defines, switches({ RELIEF: o.relief, COVER: o.cover, IRIDESCENT: iridescent }));
  const uniforms = {
    uTime,
    uRelief: { value: o.relief?.texture ?? null },
    uReliefScale: { value: new THREE.Vector2(o.relief?.scale, o.relief?.strength) },
    uCover: o.cover ?? { value: 1 },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace('#include <begin_vertex>', VERTEX_BODY + (o.move ?? ''));
    shader.fragmentShader =
      FRAGMENT_HEAD +
      shader.fragmentShader
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + FRAGMENT_SURFACE)
        .replace('#include <aomap_fragment>', FRAGMENT_FINISH);
  };
  // Three.js already tells programs apart by their switches.
  m.customProgramCacheKey = () => 'surface' + (o.move ?? '');
  return m;
}
