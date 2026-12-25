/**
 * SEA
 * How light behaves underwater, shared by every shader: what each direction looks like, the moving
 * caustics cast by the surface, and the haze that swallows distant things.
 */
import * as THREE from 'three';
import { bake } from './bake';
import { uTime } from './scene';
import { V3 } from './utils';

/** Direction of the sun, bent towards vertical by the water. */
export const SUN = V3(3, 14, 4).normalize();
const HAZE_DENSITY = 0.034;
/** Brightest value the light map can hold. */
const LIGHT_RANGE = 8;

/**
 * Everything around a shell as it would be reflected: dark water below, a bright window above, and soft
 * coloured lights. The square root is stored, which spends the 8 bits on the dark end.
 */
const lightMap = bake(
  512,
  256,
  `
  vec3 lamp(vec3 d, vec3 at, float size, vec3 colour) {
    return colour * smoothstep(cos(size), cos(size * 0.35), dot(d, normalize(at)));
  }
  vec4 texel(vec2 uv) {
    float a = (uv.x - 0.5) * TAU, e = (uv.y - 0.5) * 3.14159265;
    vec3 d = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a));
    float ripple = fbm(uv, vec2(12.0, 8.0));
    vec3 c = mix(vec3(0.002, 0.012, 0.035), vec3(0.02, 0.15, 0.26), smoothstep(-0.9, 0.45, d.y));
    float overhead = smoothstep(0.5, 0.78, d.y + 0.3 * (ripple - 0.5));
    c += overhead * vec3(0.75, 1.5, 1.6) * (0.5 + ripple);
    c += lamp(d, vec3(3.0, 14.0, 4.0), 0.34, vec3(7.0, 6.6, 5.6));
    c += lamp(d, vec3(3.0, 5.0, 9.0), 0.24, vec3(3.2, 3.3, 3.4));
    c += lamp(d, vec3(-7.0, 4.0, 7.0), 0.16, vec3(1.5, 2.1, 2.4));
    c += lamp(d, vec3(-8.0, 2.0, -6.0), 0.55, vec3(0.1, 1.0, 1.7));
    c += lamp(d, vec3(8.0, -1.0, -5.0), 0.6, vec3(1.5, 0.22, 0.95));
    c += lamp(d, vec3(6.0, 1.0, 6.0), 0.3, vec3(0.42, 0.2, 1.1));
    c += lamp(d, vec3(0.0, -7.0, 3.0), 0.7, vec3(0.05, 0.45, 0.36));
    return vec4(sqrt(c / ${LIGHT_RANGE.toFixed(1)}), 1.0);
  }`,
);
lightMap.wrapT = THREE.ClampToEdgeWrapping;

/** Bright, curling lines where ripples focus the sun. */
const causticMap = bake(
  512,
  512,
  `
  float web(vec2 uv, float n, float seed) {
    uv += 0.05 * vec2(fbm(uv + seed, vec2(4.0)), fbm(uv + seed + 0.37, vec2(4.0)));
    vec2 p = uv * n, cell = floor(p);
    float near = 9.0, next = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = cell + vec2(x, y);
      float d = length(c + 0.15 + 0.7 * hash2(mod(c, n) + seed) - p);
      if (d < near) { next = near; near = d; } else next = min(next, d);
    }
    return exp(-9.0 * (next - near));
  }
  vec4 texel(vec2 uv) {
    float lines = web(uv, 6.0, 3.0), fine = web(uv, 11.0, 17.0);
    return vec4(clamp(0.75 * lines + 0.35 * fine, 0.0, 1.0), fbm(uv, vec2(6.0)), fbm(uv + 0.5, vec2(24.0)), 1.0);
  }`,
);

/** Broad and fine speckle for living tissue, flakes and drifting particles. */
const grainMap = bake(
  256,
  256,
  `vec4 texel(vec2 uv) { return vec4(fbm(uv, vec2(4.0)), fbm(uv + 0.3, vec2(16.0)), fbm(uv + 0.6, vec2(48.0)), 1.0); }`,
);

export const seaUniforms = {
  uTime,
  uLight: { value: lightMap },
  uCaustics: { value: causticMap },
  uGrain: { value: grainMap },
};

/** For fragment shaders. Colours are linear until `shown` turns them into display colours. */
export const SEA_GLSL = `
uniform float uTime;
uniform sampler2D uLight, uCaustics, uGrain;
const vec3 SUN = vec3(${SUN.toArray().map((x) => x.toFixed(5)).join(', ')});

/** Light arriving from a direction. Higher \`blur\` averages over a wider cone. */
vec3 lightFrom(vec3 d, float blur) {
  vec2 at = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
  vec3 root = textureLod(uLight, at, blur).rgb;
  return root * root * ${LIGHT_RANGE.toFixed(1)};
}
/** Plain water seen along a direction. */
vec3 water(vec3 d) {
  vec3 c = mix(vec3(0.0004, 0.0022, 0.0075), vec3(0.0022, 0.0195, 0.05), smoothstep(-0.75, -0.05, d.y));
  c = mix(c, vec3(0.006, 0.085, 0.165), smoothstep(-0.2, 0.28, d.y));
  c = mix(c, vec3(0.03, 0.27, 0.39), smoothstep(0.12, 0.75, d.y));
  float sun = max(dot(d, SUN), 0.0);
  return c + vec3(0.05, 0.16, 0.17) * sun * sun * sun;
}
/** Sunlight at a point, focused into moving lines by the surface. Averages about 1. */
float caustics(vec3 at) {
  vec2 p = (at.xz - SUN.xz / SUN.y * at.y) * 0.17;
  float a = texture2D(uCaustics, p + uTime * vec2(0.011, 0.007)).r;
  float b = texture2D(uCaustics, p * 0.83 + 0.31 - uTime * vec2(0.008, 0.012)).r;
  return 0.55 + 3.2 * min(a, b);
}
/** How much of a thing at this offset from the camera is lost to the water between. */
float haze(vec3 offset) {
  return 1.0 - exp(-${(HAZE_DENSITY ** 2).toFixed(6)} * dot(offset, offset));
}
/** Falls to 0 for things about to touch the lens, so that nothing blocks the view. */
float closeUp(vec3 offset) { return smoothstep(0.5, 1.4, length(offset)); }
/** Random value for each pixel. */
float speck() { return fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 shown(vec3 c) { return linearToOutputTexel(vec4(toneMapping(c), 1.0)).rgb; }

vec3 hueColour(float h, float s, float l) {
  vec3 rgb = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return pow(clamp(l + s * (rgb - 0.5) * (1.0 - abs(2.0 * l - 1.0)), 0.0, 1.0), vec3(2.2));
}
`;
