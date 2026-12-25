/**
 * IRIDESCENT MATERIAL
 * Hue cycles with time and shifts with viewing angle (thin-film look).
 * Data textures: R = brightness, G = hue offset, B = film strength, A = alpha.
 */
import * as THREE from 'three';

export const U_TIME = { value: 0 };
const HSL_GLSL = `
vec3 hsl2rgb(vec3 c){ vec3 rgb = clamp(abs(mod(c.x*6.0+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);
  return c.z + c.y*(rgb-0.5)*(1.0-abs(2.0*c.z-1.0)); }
`;
export interface IriOptions {
  rough?: number;
  metal?: number;
  side?: THREE.Side;
  env?: number;
  transparent?: boolean;
  depthWrite?: boolean;
  pat?: THREE.Texture;
  bump?: THREE.Texture;
  bumpScale?: number;
  hue?: number;
  sat?: number;
  light?: number;
  iri?: number;
  alpha?: number;
  film?: number;
}
export function iriMat(o: IriOptions = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: o.rough ?? 0.28,
    metalness: o.metal ?? 0.55,
    side: o.side ?? THREE.FrontSide,
    envMapIntensity: o.env ?? 1.3,
    transparent: !!o.transparent,
    depthWrite: o.depthWrite ?? true,
  });
  m.defines = {};
  if (o.pat) {
    m.map = o.pat;
    m.defines.USE_PAT = '';
  }
  if (o.bump) {
    m.bumpMap = o.bump;
    m.bumpScale = o.bumpScale ?? 0.002;
  }
  const u = {
    uTime: U_TIME,
    uHue: { value: o.hue ?? 0 },
    uSat: { value: o.sat ?? 0.85 },
    uLight: { value: o.light ?? 0.5 },
    uIri: { value: o.iri ?? 1 },
    uAlpha: { value: o.alpha ?? 1 },
    uFilm: { value: o.film ?? 0.45 },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader =
      'uniform float uTime; uniform float uHue; uniform float uSat; uniform float uLight; uniform float uIri; uniform float uAlpha; uniform float uFilm;\n' +
      HSL_GLSL +
      sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
#ifdef USE_PAT
  vec4 patS = texture2D(map, vUv);
#else
  vec4 patS = vec4(0.5263, 0.0, 1.0, 1.0);
#endif
  diffuseColor.a *= patS.a * uAlpha;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
  {
    float ndv = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
    float iriS = patS.b * uIri;
    float h = fract(uTime*0.05 + uHue + patS.g + (1.0-ndv)*uFilm*iriS);
    float L = clamp(uLight * patS.r * 1.9, 0.0, 0.82);
    vec3 c = pow(hsl2rgb(vec3(h, uSat*(0.3+0.7*patS.b), L)), vec3(2.2));
    diffuseColor.rgb = c;
    metalnessFactor = mix(metalnessFactor, 0.9, iriS*0.5);
    roughnessFactor = mix(roughnessFactor, 0.14, iriS*0.45);
    totalEmissiveRadiance += c * 0.14 * iriS * pow(1.0-ndv, 1.5) * uAlpha;
  }`,
        );
  };
  m.customProgramCacheKey = () => 'iri' + (o.pat ? 'p' : '') + (o.bump ? 'b' : '');
  return m;
}
