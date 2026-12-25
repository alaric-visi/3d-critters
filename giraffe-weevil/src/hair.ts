/**
 * HAIR
 * Every strand is a curved ribbon turned towards the camera and lit as a round fibre. A strand never gets
 * thinner than about a pixel: it fades out instead, so distant hair stays calm.
 */
import * as THREE from 'three';
import { LIGHTS } from './environment';
import { HUE_DRIFT, HUE_GLSL } from './iridescence';
import { onQuality } from './quality';
import { FOG, uPixel, uTime } from './scene';
import { TAU, V3, makeRng } from './utils';

export interface Hair {
  root: THREE.Vector3;
  /** Direction it leaves the surface; any length. */
  dir: THREE.Vector3;
  length: number;
  radius: number;
}
interface HairStyle {
  hue: number;
  sat?: number;
  light?: number;
  iri?: number;
  /** Sideways bend as a fraction of length. */
  curl?: number;
  /** How far tips drift, as a multiple of the curl. */
  sway?: number;
  /** Colour drifts with time like the shell. Off for plants. */
  drift?: boolean;
  /** Carries strands along with a surface that bends. */
  ride?: Ride;
}
interface Ride {
  /** Defines `void ride(inout vec3 root, inout vec3 dir, inout vec3 curl)`. */
  glsl: string;
  uniforms: Record<string, THREE.IUniform>;
  /** Encloses the strands wherever the surface goes. */
  bounds: THREE.Sphere;
}

const { rr, dir: randomDir, rnd } = makeRng(90210);
const SEGMENTS = 4;

/** x runs -1..1 across the ribbon, y runs 0..1 from root to tip. The last segment closes to a point. */
const ribbon = (() => {
  const points: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < SEGMENTS; i++) points.push(-1, i / SEGMENTS, 0, 1, i / SEGMENTS, 0);
  points.push(0, 1, 0);
  const tip = SEGMENTS * 2;
  for (let a = 0; a < tip - 2; a += 2) index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  index.push(tip - 2, tip - 1, tip);
  return { position: new THREE.Float32BufferAttribute(points, 3), index };
})();

const lightUniforms = {
  uToLight: { value: LIGHTS.map((l) => l.from.clone().normalize()) },
  uLightColour: { value: LIGHTS.map((l) => l.colour.clone().multiplyScalar(l.power)) },
};

const vertexShader = (ride?: Ride) => `
attribute vec3 aRoot;
attribute vec3 aDir;
attribute vec3 aCurl;
attribute vec3 aStrand; // radius, hue shift, phase
uniform float uTime, uPixel, uSway;
varying vec3 vTangent, vAcross, vView;
varying float vFog, vSide, vAlong, vFade, vHue;
${ride?.glsl ?? ''}
void main() {
  float t = position.y;
  vec3 root = aRoot, dir = aDir, curl = aCurl;
  ${ride ? 'ride(root, dir, curl);' : ''}
  vec3 drift = curl * sin(uTime * 1.7 + aStrand.z) + curl.yzx * cos(uTime * 1.1 + aStrand.z * 2.0);
  vec3 p = root + dir * t + (curl + drift * uSway) * t * t;
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  vTangent = normalize(mat3(modelViewMatrix) * (dir + 2.0 * curl * t));
  vView = normalize(-view.xyz);
  vAcross = normalize(cross(vTangent, vView));
  float radius = aStrand.x * (1.0 - 0.93 * pow(t, 1.6));
  float least = 0.6 * -view.z * uPixel;
  vFade = clamp(radius / least, 0.0, 1.0);
  view.xyz += vAcross * position.x * max(radius, least);
  vSide = position.x;
  vAlong = t;
  vHue = aStrand.y;
  vFog = -view.z;
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = `
#include <common>
uniform float uTime, uHue, uSat, uLight, uIri, uDrift, uFogDensity;
uniform vec3 uToLight[${LIGHTS.length}];
uniform vec3 uLightColour[${LIGHTS.length}];
uniform vec3 uFogColour;
varying vec3 vTangent, vAcross, vView;
varying float vFog, vSide, vAlong, vFade, vHue;
${HUE_GLSL}
void main() {
  vec3 T = normalize(vTangent);
  vec3 V = normalize(vView);
  vec3 N = normalize(vAcross * vSide + V * sqrt(max(0.0, 1.0 - vSide * vSide)));
  float edge = 1.0 - abs(dot(N, V));
  vec3 colour = hueColour(uTime * uDrift + uHue + vHue + 0.12 * vAlong + 0.3 * uIri * edge, uSat, uLight * (0.55 + 0.6 * vAlong));
  vec3 lit = colour * mix(vec3(0.14, 0.2, 0.12), vec3(0.42, 0.46, 0.52), 0.5 + 0.5 * inverseTransformDirection(N, viewMatrix).y);
  for (int i = 0; i < ${LIGHTS.length}; i++) {
    vec3 L = normalize((viewMatrix * vec4(uToLight[i], 0.0)).xyz);
    float TL = dot(T, L);
    float across = sqrt(max(0.0, 1.0 - TL * TL));
    float TH = dot(T, normalize(L + V));
    float shine = pow(max(0.0, 1.0 - TH * TH), 60.0) * across;
    float through = pow(max(0.0, -dot(V, L)), 3.0);
    lit += uLightColour[i] * (colour * (0.5 * across * (0.45 + 0.55 * max(0.0, dot(N, L))) + 0.8 * through) + 0.12 * shine);
  }
  gl_FragColor = vec4(lit, vFade);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColour, 1.0 - exp(-uFogDensity * uFogDensity * vFog * vFog));
}`;

const hairMaterial = ({ hue, sat = 0.55, light = 0.6, iri = 0.6, sway = 0.12, drift = true, ride }: HairStyle) =>
  new THREE.ShaderMaterial({
    vertexShader: vertexShader(ride),
    fragmentShader: FRAGMENT,
    side: THREE.DoubleSide,
    // Turns the fade into partial coverage, which needs no sorting.
    alphaToCoverage: true,
    uniforms: {
      ...lightUniforms,
      ...ride?.uniforms,
      uTime,
      uPixel,
      uFogColour: { value: FOG.color },
      uFogDensity: { value: FOG.density },
      uHue: { value: hue },
      uSat: { value: sat },
      uLight: { value: light },
      uIri: { value: iri },
      uSway: { value: sway },
      uDrift: { value: drift ? HUE_DRIFT : 0 },
    },
  });

/** Adds strands to a part. Order is shuffled so lower quality thins them evenly. */
export function addHair(parent: THREE.Object3D, hairs: Hair[], style: HairStyle) {
  const count = hairs.length;
  const order = hairs.map((hair) => ({ hair, key: rnd() })).sort((a, b) => a.key - b.key);
  const root = new Float32Array(count * 3);
  const along = new Float32Array(count * 3);
  const curl = new Float32Array(count * 3);
  const strand = new Float32Array(count * 3);
  const box = new THREE.Box3();
  let longest = 0;
  order.forEach(({ hair }, i) => {
    const d = hair.dir.clone().setLength(hair.length);
    const bend = V3().crossVectors(d, randomDir()).setLength(hair.length * (style.curl ?? 0.18) * rr(0.3, 1));
    hair.root.toArray(root, i * 3);
    d.toArray(along, i * 3);
    bend.toArray(curl, i * 3);
    strand.set([hair.radius * rr(0.75, 1.2), rr(-0.03, 0.03), rnd() * TAU], i * 3);
    box.expandByPoint(hair.root);
    longest = Math.max(longest, hair.length);
  });
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(ribbon.index);
  g.setAttribute('position', ribbon.position);
  Object.entries({ aRoot: root, aDir: along, aCurl: curl, aStrand: strand }).forEach(([name, data]) =>
    g.setAttribute(name, new THREE.InstancedBufferAttribute(data, 3)),
  );
  g.boundingSphere = style.ride?.bounds ?? box.expandByScalar(longest * 1.3).getBoundingSphere(new THREE.Sphere());
  onQuality((q) => (g.instanceCount = Math.ceil(count * q.hair)));
  const m = new THREE.Mesh(g, hairMaterial(style));
  parent.add(m);
  return m;
}
