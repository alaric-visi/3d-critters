/** Eyes: a deep, fibrous iris around a slit, under a wet surface. */
import * as THREE from 'three';
import { uTime } from '../scene';
import { HUE_GLSL, uSkin } from './hide';
import { followRig, uRig } from './rig';

export function eyeMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.06, metalness: 0, envMapIntensity: 1.6 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uRig, uSkin, uTime });
    shader.vertexShader = 'varying vec2 vEye;\n' + followRig(shader.vertexShader).replace('#include <uv_vertex>', '#include <uv_vertex>\n  vEye = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${HUE_GLSL}\nuniform float uTime; uniform sampler2D uSkin; varying vec2 vEye;\nvoid main() {`)
      .replace(
        '#include <normal_fragment_maps>',
        `
  float r = length(vEye);
  float around = atan(vEye.y, vEye.x);
  float fibres = texture2D(uSkin, vec2(around * 0.8, r * 0.35)).a * 0.6 + texture2D(uSkin, vec2(around * 2.9, r * 0.2)).b * 0.6;
  float slit = 0.13 * sqrt(max(0.0, 1.0 - vEye.y * vEye.y / 0.62)) + 0.004;
  float pupil = smoothstep(slit, slit + 0.035, abs(vEye.x));
  float iris = 1.0 - smoothstep(0.84, 0.92, r);
  vec3 inner = vec3(1.0, 0.62, 0.08), outer = vec3(0.85, 0.1, 0.01);
  vec3 c = mix(inner, outer, smoothstep(0.12, 0.8, r)) * (0.35 + 1.1 * fibres);
  c *= pupil * iris;
  diffuseColor.rgb = c * 0.6 + vec3(0.012, 0.006, 0.004);
  // The iris catches and holds light, as a cat's does.
  totalEmissiveRadiance += c * 0.75 * smoothstep(0.95, 0.2, r);`,
      );
  };
  m.customProgramCacheKey = () => 'eye';
  return m;
}
