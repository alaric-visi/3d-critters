/** Drops of dew. Each is a flat disc shaded as a ball of water, so it is perfectly round for two triangles. */
import * as THREE from 'three';
import { LIGHTS, backdrop } from '../environment';
import { FOG, scene, uPixel } from '../scene';
import { WEB_GLSL, webUniforms } from './dynamics';
import type { Bead } from './plan';

const VERTEX = `
uniform float uTime, uPixel;
attribute vec4 aDrop; // place, size
varying vec2 vDisc;
varying vec3 vToEye;
varying float vFade, vFar;
${WEB_GLSL}
void main() {
  vec3 p = aDrop.xyz;
  p.z += webDisp(p.xy);
  // It hangs from its thread.
  p.y -= 0.55 * aDrop.w;
  vec4 view = viewMatrix * vec4(p, 1.0);
  float least = 0.8 * -view.z * uPixel;
  float share = min(1.0, aDrop.w / least);
  vFade = share * share * smoothstep(0.2, 0.7, -view.z);
  vToEye = normalize(-view.xyz);
  view.xy += position.xy * max(aDrop.w, least) * 1.06;
  vDisc = position.xy * 1.06;
  vFar = -view.z;
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = `
#include <common>
uniform sampler2D uBackdrop;
uniform float uFogDensity;
uniform vec3 uToLight[${LIGHTS.length}], uLightColour[${LIGHTS.length}];
varying vec2 vDisc;
varying vec3 vToEye;
varying float vFade, vFar;
vec3 behind(vec3 viewDirection) {
  vec3 d = inverseTransformDirection(viewDirection, viewMatrix);
  return texture2D(uBackdrop, equirectUv(d)).rgb;
}
void main() {
  float r = dot(vDisc, vDisc);
  float edge = fwidth(r) + 1e-4;
  float cover = smoothstep(1.0 + edge, 1.0 - edge, r);
  if (cover <= 0.0) discard;
  vec3 N = vec3(vDisc, sqrt(max(0.0, 1.0 - r)));
  // A drop shows the garden behind it upside down and squeezed small.
  vec3 seen = behind(normalize(vec3(-vDisc * 1.5, -1.0)));
  float grazing = pow(1.0 - N.z, 4.0);
  vec3 c = seen * 2.6 * (1.0 - 0.6 * r * r) + behind(reflect(-vToEye, N)) * (0.1 + 1.6 * grazing) + vec3(0.02, 0.028, 0.045);
  for (int i = 0; i < ${LIGHTS.length}; i++) {
    vec3 L = normalize((viewMatrix * vec4(uToLight[i], 0.0)).xyz);
    float spot = pow(max(0.0, dot(N, normalize(L + vToEye))), 160.0);
    // Light gathers on the side away from where it comes in.
    float pool = pow(max(0.0, dot(normalize(vec3(-N.xy, N.z)), L)), 5.0) * smoothstep(0.2, 0.9, r);
    c += uLightColour[i] * (1.2 * spot + 0.34 * pool);
  }
  gl_FragColor = vec4(c, cover * vFade * exp(-uFogDensity * uFogDensity * vFar * vFar));
}`;

export function hangDew(beads: readonly Bead[]) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aDrop', new THREE.InstancedBufferAttribute(new Float32Array(beads.flatMap(({ at, size }) => [at.x, at.y, at.z, size])), 4));
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      extensions: { derivatives: true },
      uniforms: {
        ...webUniforms,
        uPixel,
        uBackdrop: { value: backdrop },
        uFogDensity: { value: FOG.density },
        uToLight: { value: LIGHTS.map((l) => l.towards) },
        uLightColour: { value: LIGHTS.map((l) => l.colour.clone().multiplyScalar(l.power)) },
      },
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 210;
  scene.add(m);
}
