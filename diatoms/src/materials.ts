/**
 * MATERIALS
 * Three finishes make up everything alive here: `glass` for shells, `tissue` for solid living matter and
 * detritus, and `gel` for mucus and cell sap. All are lit by `sea.ts`. Glass and gel use premultiplied
 * alpha, so a clear wall can still carry a bright reflection.
 */
import * as THREE from 'three';
import { STEEPEST, laceMap } from './lace';
import { SEA_GLSL, seaUniforms } from './sea';
import { switches } from './utils';

/** Opacity shared by every material of one body, so that it can fade as a whole. */
export type Fade = { value: number };
const SOLID: Fade = { value: 1 };

const VERTEX_PLACE = `
  mat4 place = modelMatrix;
#ifdef USE_INSTANCING
  place = place * instanceMatrix;
#endif
  vec3 shape = position;
#ifdef SWAY
  // Long spines trail and flex; the body they grow from stays still.
  float reach = max(0.0, length(position.xz) - 0.34);
  shape.y += 0.05 * reach * reach * sin(uTime * 0.9 + reach * 2.2 + place[3].x * 3.0);
  shape.z += 0.06 * reach * reach * sin(uTime * 0.7 + reach * 1.7 + place[3].z * 3.0);
#endif
  vec4 world = place * vec4(shape, 1.0);
  vOffset = world.xyz - cameraPosition;
  vNormal = mat3(place) * normal;
  gl_Position = projectionMatrix * viewMatrix * world;`;

const premultiplied = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;

/* ---------- glass ---------- */

interface GlassOptions {
  /** The far wall of a shell, seen from inside. */
  inner?: boolean;
  fade?: Fade;
  /** Reveal more girdle bands as the mesh is stretched, instead of stretching them. */
  telescoping?: boolean;
  /** Bend long spines with the current. */
  sway?: boolean;
}

/**
 * Thin silica. Reads `aShell` from each vertex: hue, lace layer, how solid it is, and how deep its
 * relief is. Colour drifts with time and shifts with viewing angle, as in a soap film.
 */
export function glass({ inner = false, fade = SOLID, telescoping = false, sway = false }: GlassOptions = {}) {
  return new THREE.ShaderMaterial({
    ...premultiplied,
    side: inner ? THREE.BackSide : THREE.FrontSide,
    defines: switches({ INNER: inner, TELESCOPING: telescoping, SWAY: sway }),
    uniforms: { ...seaUniforms, uLace: { value: laceMap }, uFade: fade },
    vertexShader: `
      attribute vec4 tangent, aShell;
#ifdef USE_INSTANCING
      attribute float aHue;
#endif
      uniform float uTime;
      varying vec3 vOffset, vNormal;
      varying vec4 vTangent, vShell;
      varying vec2 vLace;
      void main() {
        ${VERTEX_PLACE}
        vTangent = vec4(mat3(place) * tangent.xyz, tangent.w);
        vShell = aShell;
#ifdef USE_INSTANCING
        vShell.x += aHue;
#endif
        vLace = uv;
#ifdef TELESCOPING
        vLace.y *= length(modelMatrix[1].xyz);
#endif
      }`,
    fragmentShader: `
      precision highp sampler2DArray;
      ${SEA_GLSL}
      uniform sampler2DArray uLace;
      uniform float uFade;
      varying vec3 vOffset, vNormal;
      varying vec4 vTangent, vShell;
      varying vec2 vLace;
      void main() {
        vec4 lace = texture(uLace, vec3(vLace, floor(vShell.y + 0.5)));
        vec3 n = normalize(vNormal);
        vec3 t = normalize(vTangent.xyz - n * dot(n, vTangent.xyz));
        vec3 b = cross(n, t) * vTangent.w;
        vec2 slope = (lace.rg * 2.0 - 1.0) * ${STEEPEST.toFixed(1)} * vShell.w;
        vec3 fine = normalize(n - t * slope.x - b * slope.y);
#ifdef INNER
        n = -n;
        fine = -fine;
#endif
        vec3 toEye = -normalize(vOffset);
        float facing = clamp(dot(n, toEye), 0.0, 1.0);
        float fineFacing = clamp(dot(fine, toEye), 0.02, 1.0);
        float open = lace.a * (1.0 - vShell.z);
        float thick = lace.b;

        float hue = uTime * 0.05 + vShell.x + 0.16 * (thick - 0.5) + 0.62 * (1.0 - facing) + 0.12 * (1.0 - fineFacing);
        vec3 film = hueColour(hue, 0.82, 0.62);

        float sun = max(dot(fine, SUN), 0.0) * caustics(cameraPosition + vOffset);
        // Light also arrives through the wall from behind, which keeps the shaded side glowing.
        vec3 lit = 0.32 * lightFrom(fine, 6.0) + 0.2 * lightFrom(-fine, 6.0) + vec3(1.0, 0.95, 0.84) * (0.03 + 0.17 * sun);
        vec3 body = film * lit * (0.35 + 0.9 * thick);

        float grazing = pow(1.0 - fineFacing, 5.0);
        // Relief too fine for one pixel reflects a blur, not a sparkle.
        float unresolved = min(length(fwidth(fine)), 1.0);
        vec3 mirror = lightFrom(reflect(-toEye, fine), 1.0 + 2.0 * open + 5.0 * unresolved);
        vec3 shine = mirror * (0.008 + 0.42 * grazing + 0.042 * film * (1.0 - 0.85 * open));
        // A thin wall seen edge-on is a longer path through glass.
        float edge = pow(1.0 - facing, 2.5);
        shine += film * edge * 0.05;
        float cover = mix(0.16 + 0.42 * thick, 0.02, open) + 0.4 * edge + 0.3 * vShell.z;
#ifdef INNER
        shine *= 0.6;
        cover *= 0.75;
#endif
        cover = clamp(cover, 0.0, 0.96);
        vec3 c = shown(body) * cover + shown(shine) * (1.0 - 0.35 * cover);
        vec3 behind = shown(water(-toEye));
        c = mix(c, behind * cover, haze(vOffset));
        gl_FragColor = vec4(c, cover) * uFade * closeUp(vOffset);
      }`,
  });
}

/* ---------- tissue ---------- */

interface TissueOptions {
  /** Give this only to a body that fades; anything else is drawn solid, which is faster. */
  fade?: Fade;
}

/** Soft, moist and slightly see-through: chloroplasts, sap strands, pellets, fibres. Coloured by `aColour`. */
export function tissue({ fade }: TissueOptions = {}) {
  return new THREE.ShaderMaterial({
    transparent: !!fade,
    uniforms: { ...seaUniforms, uFade: fade ?? SOLID },
    vertexShader: `
      attribute vec3 aColour;
      varying vec3 vOffset, vNormal, vColour, vShape;
      void main() {
        ${VERTEX_PLACE}
        vColour = aColour;
        vShape = position;
      }`,
    fragmentShader: `
      ${SEA_GLSL}
      uniform float uFade;
      varying vec3 vOffset, vNormal, vColour, vShape;
      void main() {
        vec3 n = normalize(vNormal), toEye = -normalize(vOffset);
        vec2 at = vShape.xz + vShape.y * vec2(0.61, 0.79);
        vec3 grain = texture2D(uGrain, at * 1.3).rgb;
        float speckle = texture2D(uGrain, at * 5.1).g;
        n = normalize(n + 0.55 * (vec3(grain.g, speckle, grain.b) - 0.5));
        float facing = clamp(dot(n, toEye), 0.0, 1.0);
        float sun = dot(n, SUN);
        float light = caustics(cameraPosition + vOffset);
        vec3 own = vColour * (0.2 + 0.9 * grain.r + 0.7 * speckle);
        // Deeper colour where light has passed through more of it.
        vec3 deep = own * sqrt(own + 0.02);
        vec3 c = own * (lightFrom(n, 6.0) * 0.26 + vec3(1.0, 0.94, 0.82) * light * (0.06 + 0.24 * max(sun, 0.0)));
        c += deep * vec3(1.0, 0.94, 0.82) * light * (0.5 * clamp(0.5 - 0.5 * sun, 0.0, 1.0) + 0.3 * pow(1.0 - facing, 2.0));
        c += lightFrom(reflect(-toEye, n), 3.0) * (0.025 + 0.25 * pow(1.0 - facing, 4.0));
        c = mix(c, water(-toEye), haze(vOffset));
        // Solid, so it dissolves in grains rather than fading.
        if (closeUp(vOffset) <= speck()) discard;
        gl_FragColor = vec4(shown(c), uFade);
      }`,
  });
}

/* ---------- gel ---------- */

interface GelOptions {
  colour: THREE.Color;
  /** Opacity where it is seen face-on, and at its outline. */
  middle: number;
  edge: number;
  /** Size of the cloudiness inside: higher is finer. */
  grain: number;
  inner?: boolean;
  fade?: Fade;
}

/** Clear jelly that thickens towards its outline: mucus and the cell nucleus. */
export function gel({ colour, middle, edge, grain, inner = false, fade = SOLID }: GelOptions) {
  return new THREE.ShaderMaterial({
    ...premultiplied,
    side: inner ? THREE.BackSide : THREE.FrontSide,
    defines: switches({ INNER: inner }),
    uniforms: {
      ...seaUniforms,
      uFade: fade,
      uColour: { value: colour },
      uBody: { value: new THREE.Vector3(middle, edge, grain) },
    },
    vertexShader: `
      varying vec3 vOffset, vNormal, vShape;
      void main() {
        ${VERTEX_PLACE}
        vShape = position;
      }`,
    fragmentShader: `
      ${SEA_GLSL}
      uniform vec3 uColour, uBody;
      uniform float uFade;
      varying vec3 vOffset, vNormal, vShape;
      void main() {
        vec3 n = normalize(vNormal), toEye = -normalize(vOffset);
        vec3 w = n * n;
        vec3 p = vShape * uBody.z;
        vec3 cloud = w.x * texture2D(uGrain, p.zy).rgb + w.y * texture2D(uGrain, p.xz).rgb + w.z * texture2D(uGrain, p.xy).rgb;
        n = normalize(n + 0.7 * (cloud.gbr - 0.5));
#ifdef INNER
        n = -n;
#endif
        float facing = clamp(dot(n, toEye), 0.0, 1.0);
        float cover = mix(uBody.y, uBody.x, smoothstep(0.0, 0.8, facing)) * (0.3 + 1.4 * smoothstep(0.25, 0.75, cloud.r));
        float light = caustics(cameraPosition + vOffset);
        vec3 body = uColour * (0.3 * lightFrom(n, 6.0) + 0.2 * lightFrom(-n, 6.0) + 0.09 * light);
        vec3 shine = lightFrom(reflect(-toEye, n), 2.0) * (0.008 + 0.16 * pow(1.0 - facing, 4.0));
        cover = clamp(cover, 0.0, 0.95);
        vec3 c = shown(body) * cover + shown(shine) * 0.8;
        c = mix(c, shown(water(-toEye)) * cover, haze(vOffset));
        gl_FragColor = vec4(c, cover) * uFade * closeUp(vOffset);
      }`,
  });
}
