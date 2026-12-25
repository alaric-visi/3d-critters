/**
 * SILK
 * Each thread is a ribbon turned towards the camera and lit as a round fibre. A thread thinner than a pixel is drawn a
 * pixel wide and fades instead, so distant silk stays calm. Glue beads are drawn on the ribbon when close enough to see.
 */
import * as THREE from 'three';
import { LIGHTS } from '../environment';
import { iridescent } from '../finish';
import { HUE_DRIFT, HUE_GLSL } from '../iridescence';
import { FOG, scene, uPixel } from '../scene';
import { switches } from '../utils';
import { WEB_GLSL, webUniforms } from './dynamics';
import type { Thread } from './plan';

const SEGMENTS = 8;
/** Glue beads are this many times wider than the thread they sit on. */
const BEAD = 2.3;

const VERTEX = `
uniform float uTime, uPixel;
attribute vec3 aFrom, aTo;
attribute vec4 aThread; // radius, sag, beads, whiteness
varying vec3 vTangent, vAcross, vView, vPlace;
varying float vSide, vFade, vCells, vCell, vWhite, vFar;
${WEB_GLSL}
void main() {
  float t = position.x;
  vec3 p = mix(aFrom, aTo, t);
  vec3 along = aTo - aFrom;
  p.y -= aThread.y * 4.0 * t * (1.0 - t);
  along.y -= aThread.y * 4.0 * (1.0 - 2.0 * t);
#ifdef ON_WEB
  p.z += webDisp(p.xy);
#endif
  vPlace = p;
  vec4 view = viewMatrix * vec4(p, 1.0);
  vTangent = normalize(mat3(viewMatrix) * along);
  vView = normalize(-view.xyz);
  vAcross = normalize(cross(vTangent, vView));
  float beaded = step(0.5, aThread.z);
  float radius = aThread.x * mix(1.0, ${BEAD.toFixed(1)}, beaded);
  float least = 0.75 * -view.z * uPixel;
  // Beads cover only part of the ribbon, which matters once they are too small to draw.
  vFade = clamp(radius * mix(1.0, 0.62, beaded) / least, 0.0, 1.0) * smoothstep(0.2, 0.7, -view.z);
  radius = max(radius, least);
  view.xyz += vAcross * position.y * radius;
  vSide = position.y;
  vCells = t * aThread.z;
  vCell = beaded * length(along) / max(aThread.z, 1.0) / radius;
  vWhite = aThread.w;
  vFar = -view.z;
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = `
#include <common>
${HUE_GLSL}
uniform float uTime, uFogDensity;
uniform vec3 uToLight[${LIGHTS.length}], uLightColour[${LIGHTS.length}];
varying vec3 vTangent, vAcross, vView, vPlace;
varying float vSide, vFade, vCells, vCell, vWhite, vFar;
void main() {
  float cover = 1.0, bead = 0.0, side = vSide;
  float pixel = fwidth(vCells) * vCell;
  // Only once a bead is a few pixels across.
  float close = vCell > 0.0 ? smoothstep(0.9, 0.35, pixel) : 0.0;
  if (close > 0.0) {
    float x = (fract(vCells) - 0.5) * vCell;
    float edge = max(fwidth(vSide), 1e-3);
    // No two beads are quite the same size.
    float size = 0.55 + 0.45 * rand(vec2(floor(vCells), 3.7));
    bead = smoothstep(1.0 + edge, 1.0 - edge, length(vec2(x * 0.72, vSide)) / size);
    float strand = smoothstep(1.0 + edge * ${BEAD.toFixed(1)}, 1.0 - edge, abs(vSide) * ${BEAD.toFixed(1)});
    cover = mix(1.0, max(bead, strand), close);
    bead *= close;
  }
  vec3 T = normalize(vTangent), V = normalize(vView);
  vec3 N = normalize(vAcross * side + V * sqrt(max(0.0, 1.0 - side * side)));
#ifdef IRIDESCENT
  // Thin fibres split light: colour runs along the web and turns with the viewing angle.
  float hue = 0.55 + uTime * ${HUE_DRIFT} + 0.09 * length(vPlace.xy) + 0.35 * abs(dot(T, V)) + 0.1 * side;
  vec3 colour = mix(hueColour(hue, 0.6, 0.6), vec3(0.8, 0.82, 0.95), max(0.7 * vWhite, 0.45 * bead));
#else
  vec3 colour = mix(vec3(0.6, 0.66, 0.76), vec3(0.85), vWhite);
#endif
  vec3 lit = colour * mix(0.12, 0.16, vWhite);
  for (int i = 0; i < ${LIGHTS.length}; i++) {
    vec3 L = normalize((viewMatrix * vec4(uToLight[i], 0.0)).xyz);
    float TL = dot(T, L);
    vec3 H = normalize(L + V);
    float TH = dot(T, H);
    float shine = pow(max(0.0, 1.0 - TH * TH), 90.0);
    float through = pow(max(0.0, -dot(V, L)), 4.0);
    float spot = bead * pow(max(0.0, dot(N, H)), 60.0);
    lit += uLightColour[i] * (colour * (0.16 * sqrt(max(0.0, 1.0 - TL * TL)) + 0.4 * through) + 0.42 * shine * mix(colour, vec3(1.0), 0.3) + 1.6 * spot);
  }
  gl_FragColor = vec4(lit, 1.0);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  gl_FragColor.a = cover * vFade * 0.82 * exp(-uFogDensity * uFogDensity * vFar * vFar);
}`;

const lightUniforms = {
  uToLight: { value: LIGHTS.map((l) => l.towards) },
  uLightColour: { value: LIGHTS.map((l) => l.colour.clone().multiplyScalar(l.power)) },
};
const silkMaterial = (onWeb: boolean) =>
  new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    defines: switches({ ON_WEB: onWeb, IRIDESCENT: iridescent }),
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    extensions: { derivatives: true },
    uniforms: { ...webUniforms, ...lightUniforms, uPixel, uFogDensity: { value: FOG.density } },
  });

/** x runs 0..1 along the thread, y -1..1 across it. */
function ribbon() {
  const g = new THREE.InstancedBufferGeometry();
  const points = Array.from({ length: SEGMENTS + 1 }, (_, i) => [i / SEGMENTS, -1, 0, i / SEGMENTS, 1, 0]).flat();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(Array.from({ length: SEGMENTS }, (_, i) => [0, 1, 2, 1, 3, 2].map((k) => k + i * 2)).flat());
  return g;
}

/** Draws many threads in one call. `lay` moves one of them. */
function drawThreads(count: number, onWeb: boolean) {
  const g = ribbon();
  const add = (name: string, size: number) => {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size);
    g.setAttribute(name, attribute);
    return attribute;
  };
  const [from, to, thread] = [add('aFrom', 3), add('aTo', 3), add('aThread', 4)];
  const m = new THREE.Mesh(g, silkMaterial(onWeb));
  m.frustumCulled = false;
  m.renderOrder = 200;
  scene.add(m);
  const lay = (i: number, { from: a, to: b, radius, sag = 0, beads = 0, white = 0 }: Thread) => {
    from.setXYZ(i, a.x, a.y, a.z);
    to.setXYZ(i, b.x, b.y, b.z);
    thread.setXYZW(i, radius, sag, beads, white);
  };
  return { mesh: m, lay, attributes: [from, to, thread] };
}

export function hangThreads(threads: readonly Thread[]) {
  const { lay } = drawThreads(threads.length, true);
  threads.forEach((thread, i) => lay(i, thread));
}

/** Threads that are laid afresh every frame. */
export function looseThreads(count: number) {
  const { mesh, lay, attributes } = drawThreads(count, false);
  attributes.forEach((attribute) => attribute.setUsage(THREE.DynamicDrawUsage));
  mesh.visible = false;
  return (threads: readonly Thread[]) => {
    mesh.visible = threads.length > 0;
    mesh.geometry.instanceCount = threads.length;
    threads.forEach((thread, i) => lay(i, thread));
    if (mesh.visible) attributes.forEach((attribute) => (attribute.needsUpdate = true));
  };
}
