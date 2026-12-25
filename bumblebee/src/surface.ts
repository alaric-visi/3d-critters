/**
 * SURFACE
 * The one material behind shell, wax, silk, soil and leaves. Colour and finish come from vertices painted
 * by `Part`; on top of the standard lighting it adds baked micro-relief, a clear lacquer reflection, and
 * light that seeps through wax.
 */
import * as THREE from 'three';

interface SurfaceOptions {
  /** Tiling micro-relief, projected from three sides so it needs no uv. */
  relief?: { texture: THREE.Texture; scale: number; strength: number };
  /** Relief wrapped on a ball, from `eyeRelief`. */
  ball?: THREE.Texture;
  /** Colour from a texture as well, for things with their own uv. */
  map?: THREE.Texture;
  /** Tangent-space relief to go with `map`. */
  mapRelief?: THREE.Texture;
  side?: THREE.Side;
  /** Brightness of reflections. */
  env?: number;
  /** For soil, bark and leaves: lit by an even sky instead of reflections, which costs far less. */
  matte?: boolean;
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
  vColour = vec4(pow(aColour.rgb, vec3(2.2)), aColour.a);
  vFinish = aFinish;
`;

const FRAGMENT_HEAD = `
varying vec3 vShape;
varying vec3 vShapeNormal;
varying vec4 vColour;
varying vec4 vFinish;
#ifdef RELIEF
  uniform sampler2D uRelief;
  uniform vec2 uReliefScale;
#endif
#ifdef BALL
  uniform sampler2D uBall;
#endif
#if defined(RELIEF) || defined(BALL)
  uniform mat3 normalMatrix;
#endif
`;

const FRAGMENT_SURFACE = `
  float open = vFinish.z;
  float mottle = 0.5;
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
    normal = normalize(normalMatrix * (n + slope * uReliefScale.y * relief));
  #ifdef DOUBLE_SIDED
    normal *= float(gl_FrontFacing) * 2.0 - 1.0;
  #endif
    vec2 extra = w.x * rx.ba + w.y * ry.ba + w.z * rz.ba;
    open *= mix(1.0, 0.35 + 0.65 * smoothstep(0.1, 0.7, extra.x), relief);
    mottle = mix(0.5, extra.y, relief);
  }
#endif
#ifdef BALL
  {
    vec4 r = texture2D(uBall, vUv);
    normal = normalize(normalMatrix * (r.xyz * 2.0 - 1.0));
    open *= r.a;
  }
#endif
  diffuseColor.rgb *= vColour.rgb * (0.4 + 0.6 * open) * (0.6 + 0.8 * mottle);
  roughnessFactor = clamp(roughnessFactor + (mottle - 0.5) * 0.25 + (1.0 - open) * 0.2, 0.04, 1.0);`;

/** Crevices see less of the surroundings; the lacquer reflects from the smoother outer surface. */
const FRAGMENT_FINISH = `
#define LACQUER_BLUR 6.0
  reflectedLight.directDiffuse *= 0.4 + 0.6 * open;
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.indirectSpecular *= open;
#if defined(ENVMAP_TYPE_CUBE_UV) && !defined(MATTE)
  if (vFinish.y > 0.0) {
    vec3 smoothNormal = normalize(mix(geometryNormal, normal, 0.35));
    vec3 bounce = inverseTransformDirection(reflect(-geometry.viewDir, smoothNormal), viewMatrix);
    float grazing = pow(1.0 - saturate(dot(smoothNormal, geometry.viewDir)), 5.0);
    reflectedLight.indirectSpecular +=
      vFinish.y * open * (0.04 + 0.5 * grazing) * bilinearCubeUV(envMap, bounce, LACQUER_BLUR) * envMapIntensity;
  }
#endif
  if (vColour.a > 0.0) {
    // Light that entered elsewhere: wraps past the terminator, and shines through towards the viewer.
    vec3 deep = diffuseColor.rgb * sqrt(diffuseColor.rgb);
    vec3 toKey = directionalLights[0].direction;
    float lit = dot(normal, toKey);
    float wrap = saturate((lit + 0.7) / 1.7) - saturate(lit);
    float through = pow(saturate(-dot(geometry.viewDir, toKey)), 3.0);
    float thin = 1.0 - saturate(dot(normal, geometry.viewDir));
    reflectedLight.directDiffuse += vColour.a * open * deep * (directionalLights[0].color * (0.9 * wrap + 0.6 * through) + 0.35 + 0.8 * thin * thin);
  }`;

/** Sky above, soil below. */
const FRAGMENT_SKY = `
  iblIrradiance += PI * mix(vec3(0.05, 0.045, 0.03), vec3(0.3, 0.31, 0.25), 0.5 + 0.5 * inverseTransformDirection(normal, viewMatrix).y);`;

export function surface(o: SurfaceOptions = {}) {
  const m = new THREE.MeshStandardMaterial({
    metalness: 0,
    envMapIntensity: o.env ?? 1,
    side: o.side ?? THREE.FrontSide,
    // Three.js only provides uv when something uses a map, so the ball lends it one.
    map: o.map ?? o.ball ?? null,
    normalMap: o.mapRelief ?? null,
  });
  const used = Object.entries({ RELIEF: o.relief, BALL: o.ball, MATTE: o.matte }).flatMap(([name, on]) => (on ? [name] : []));
  m.defines = { ...m.defines, ...Object.fromEntries(used.map((name) => [name, ''])) };
  const uniforms = {
    uBall: { value: o.ball ?? null },
    uRelief: { value: o.relief?.texture ?? null },
    uReliefScale: { value: new THREE.Vector2(o.relief?.scale, o.relief?.strength) },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace('#include <begin_vertex>', VERTEX_BODY);
    shader.fragmentShader =
      FRAGMENT_HEAD +
      shader.fragmentShader
        .replace('#include <map_fragment>', o.map ? '#include <map_fragment>' : '')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + FRAGMENT_SURFACE)
        .replace('#include <lights_fragment_maps>', o.matte ? FRAGMENT_SKY : '#include <lights_fragment_maps>')
        .replace('#include <aomap_fragment>', FRAGMENT_FINISH);
  };
  m.customProgramCacheKey = () => 'surface' + used.join() + !!o.map;
  return m;
}
