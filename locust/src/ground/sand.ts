/** Wind-rippled sand. The sheet stays put under the locust; the shader works out which part of the desert it shows. */
import * as THREE from 'three';
import { scene } from '../scene';
import { grainRelief, sandTextures } from '../textures';
import { uHeading, uHeight, uPlace } from './place';

const HEAD = `
uniform mat3 normalMatrix;
uniform sampler2D uSand, uSandRelief, uGrain;
uniform vec2 uPlace;
uniform float uHeading, uHeight;
varying vec3 vSpot;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;

/** Two scales of the same picture, one turned, fade in and out of each other so the repeat never shows. */
const COLOUR = `
  float c = cos(uHeading), s = sin(uHeading);
  vec2 place = vec2(vSpot.x * c + vSpot.z * s, vSpot.z * c - vSpot.x * s) + uPlace;
  vec2 atA = place / 7.0;
  vec2 atB = mat2(0.86, 0.5, -0.5, 0.86) * place / 11.3 + 0.37;
  vec4 shapeB = texture2D(uSandRelief, atB);
  float share = smoothstep(0.4, 0.6, texture2D(uSandRelief, place / 29.0).a);
  vec4 shape = mix(texture2D(uSandRelief, atA), shapeB, share);
  vec4 sand = mix(texture2D(uSand, atA), texture2D(uSand, atB), share);
  float away = length(vViewPosition);
  float close = smoothstep(11.0, 3.0, away);
  vec4 grain = mix(vec4(0.5, 0.5, 0.5, 0.85), texture2D(uGrain, place * 1.35), close);
  diffuseColor.rgb = pow(sand.rgb, vec3(2.2)) * (0.72 + 0.56 * grain.b) * (0.82 + 0.4 * shape.a);`;

const NORMAL = `
  vec2 slope = mix((shape.xy * 2.0 - 1.0), mat2(0.86, -0.5, 0.5, 0.86) * (shape.xy * 2.0 - 1.0), share) * 0.85;
  slope += (grain.xy * 2.0 - 1.0) * 0.55 * close;
  normal = normalize(normalMatrix * vec3(slope.x * c - slope.y * s, 1.0, slope.x * s + slope.y * c));
  // Close under the body there is little open sky.
  vec2 under = (vSpot.xz - vec2(0.0, -0.1)) / vec2(0.7, 1.7);
  float open = shape.b * grain.a * (1.0 - 0.62 * exp(-1.9 * dot(under, under)) * exp(-1.6 * uHeight));`;

/** Here and there a grain faces just the right way and flashes. */
const FINISH = `
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.directDiffuse *= 0.35 + 0.65 * open;
  reflectedLight.indirectSpecular *= 0.4 * open;
  {
    vec2 speck = place * 70.0;
    vec2 cell = floor(speck);
    float chosen = step(0.985, hash(cell)) * (1.0 - smoothstep(0.1, 0.45, length(fract(speck) - 0.5)));
    vec3 facet = normalize(vec3(hash(cell + 3.0) - 0.5, 0.6, hash(cell + 7.0) - 0.5));
    vec3 halfway = inverseTransformDirection(normalize(directionalLights[0].direction + geometry.viewDir), viewMatrix);
    reflectedLight.directSpecular += close * chosen * 9.0 * pow(saturate(dot(facet, halfway)), 40.0) * reflectedLight.directDiffuse;
  }`;

function sandMaterial() {
  const { colour, relief } = sandTextures();
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  const uniforms = { uSand: { value: colour }, uSandRelief: { value: relief }, uGrain: { value: grainRelief() }, uPlace, uHeading, uHeight };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 vSpot;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSpot = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', HEAD + 'void main() {')
      .replace('#include <map_fragment>', COLOUR)
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <aomap_fragment>', FINISH);
  };
  m.customProgramCacheKey = () => 'sand';
  return m;
}

const sheet = new THREE.Mesh(new THREE.PlaneGeometry(170, 170).rotateX(-Math.PI / 2), sandMaterial());
sheet.receiveShadow = true;
// After everything standing on it, so covered sand is never shaded.
sheet.renderOrder = 50;
scene.add(sheet);
