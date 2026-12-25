/**
 * THE SEA OF CLOUDS
 * A real volume, not a sheet: each line of sight is stepped through a heaped, eroded layer, gathering sunlight
 * and shade until it is solid or meets something. Drawn at half size by `view.ts`, which supplies the depths.
 */
import * as THREE from 'three';
import { onQuality } from './quality';
import { uTime } from './scene';
import { SKY_GLSL, uShapes, uSun } from './sky';

/** The average surface of the clouds. Things falling below this are lost to sight. */
export const CLOUD_Y = -15;
const TOP = CLOUD_Y + 6.5;
const FLOOR = CLOUD_Y - 9;

export const cloudMaterial = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  defines: { STEPS: 32 },
  uniforms: {
    uSun,
    uShapes,
    uTime,
    depths: { value: null },
    /** From picture position to world position. */
    unproject: { value: new THREE.Matrix4() },
    eye: { value: new THREE.Vector3() },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    ${SKY_GLSL}
    #define TOP ${TOP.toFixed(1)}
    #define FLOOR ${FLOOR.toFixed(1)}
    #define FARTHEST 760.0
    uniform sampler2D uShapes, depths;
    uniform mat4 unproject;
    uniform vec3 eye;
    uniform float uTime;
    varying vec2 vUv;

    /** Height of the cloud tops here. A bank of mist climbs the pinnacle. */
    float topAt(vec2 p, float blur) {
      vec2 drift = vec2(uTime * 0.0009, uTime * 0.0004);
      vec4 broad = textureLod(uShapes, p * 0.0074 + drift, blur);
      float billow = textureLod(uShapes, p * 0.026 + drift * 2.2, blur + 1.6).r;
      float bank = 2.6 * exp(-max(length(p) - 5.0, 0.0) * 0.2);
      return FLOOR + 1.0 + broad.a * 4.0 + broad.r * 8.4 + billow * 2.4 + bank * broad.b;
    }
    float densityAt(vec3 p, float top, float blur) {
      vec2 q = p.xz * 0.075 + vec2(p.y * 0.05, -p.y * 0.04) + uTime * 0.0035;
      float torn = textureLod(uShapes, q, blur + 2.6).g;
      return clamp((top - p.y) * 0.75 - (0.72 - torn) * 1.9, 0.0, 1.0);
    }

    void main() {
      vec4 far = unproject * vec4(vUv * 2.0 - 1.0, texture2D(depths, vUv).r * 2.0 - 1.0, 1.0);
      vec3 ray = far.xyz / far.w - eye;
      float solid = length(ray);
      ray /= solid;
      gl_FragColor = vec4(0.0);

      // Where the line of sight enters and leaves the layer.
      float toTop = (TOP - eye.y) / ray.y;
      float toFloor = (FLOOR - eye.y) / ray.y;
      float enter = eye.y > TOP ? toTop : 0.0;
      if (eye.y > TOP && ray.y >= 0.0) return;
      float leave = min(ray.y < 0.0 ? toFloor : toTop, FARTHEST);
      float end = min(leave, solid);
      if (enter >= end) return;

      float towards = max(dot(ray, uSun), 0.0);
      vec3 sunlight = vec3(1.5, 0.62, 0.3) * (0.6 + 1.1 * pow(towards, 6.0));
      vec3 haze = hazeColour(ray);
      float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float t = enter + grain * (0.5 + enter * 0.012);
      float clear = 1.0;
      vec3 light = vec3(0.0);
      for (int i = 0; i < STEPS; i++) {
        if (t > end || clear < 0.02) break;
        vec3 p = eye + ray * t;
        float blur = max(0.0, log2(t * 0.012));
        float top = topAt(p.xz, blur);
        float above = p.y - top;
        float stride = max(above * 0.85, 0.0) + 0.42 + t * 0.013;
        if (above < 1.6) {
          float density = densityAt(p, top, blur);
          if (density > 0.0) {
            // How much cloud stands between here and the sun.
            vec3 q = p + uSun * (3.0 + t * 0.01);
            vec3 r = p + uSun * (11.0 + t * 0.02);
            float shade = max(topAt(q.xz, blur + 0.5) - q.y, 0.0) * 0.55 + max(topAt(r.xz, blur + 1.0) - r.y, 0.0) * 0.3;
            float depth = clamp((TOP - p.y) / (TOP - FLOOR), 0.0, 1.0);
            vec3 c = sunlight * exp(-shade * 0.75) * (0.35 + 0.65 * exp(-density * 0.6));
            c += mix(vec3(0.25, 0.17, 0.35), vec3(0.055, 0.035, 0.09), smoothstep(0.1, 0.85, depth));
            c = mix(haze, c, exp(-t * 0.0052));
            float cover = 1.0 - exp(-density * stride * 0.85);
            light += clear * cover * c;
            clear *= 1.0 - cover;
          }
        }
        t += stride;
      }
      // Whatever lies beyond the last step is more cloud, unless something solid stopped the view.
      if (solid > leave || t < end) {
        float seen = min(t, leave);
        // Out of steps among the tops, which are lit; or through to the floor, which is not. Far off, only tops show.
        float tops = t < end ? 1.0 : smoothstep(40.0, 160.0, seen);
        vec3 rest = mix(vec3(0.12, 0.07, 0.14), sunlight * 0.3 + vec3(0.1, 0.09, 0.17), tops);
        light += clear * mix(haze, rest, exp(-seen * 0.0052));
        clear = 0.0;
      }
      gl_FragColor = vec4(light, 1.0 - clear);
    }`,
});
onQuality((q) => {
  cloudMaterial.defines.STEPS = q.cloudSteps;
  cloudMaterial.needsUpdate = true;
});
