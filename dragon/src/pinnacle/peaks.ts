/** Far peaks rising through the clouds, fading into the haze. */
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm } from '../noise';
import { scene } from '../scene';
import { SKY_GLSL, uSun } from '../sky';
import { makeRng, TAU } from '../utils';
import { RELIEF_GLSL, uRelief } from './rock';
import { gridGeometry } from './stone';

const { rnd, rr } = makeRng(2203);
const PEAKS = 15;
const BASE_Y = -30;

const buttress = fbm(5, 3, 6, 171);
const crags = fbm(16, 9, 5, 181);
const ridge = (n: number) => 1 - Math.abs(2 * n - 1);

function peak(i: number) {
  const bearing = ((i + rr(-0.35, 0.35)) / PEAKS) * TAU;
  const distance = rr(165, 330);
  const height = rr(62, 118);
  const girth = rr(26, 48);
  const [shift, lean, leanTo] = [rnd(), rr(0, 0.16), rnd() * TAU];
  const g = gridGeometry(44, 88, (u, v) => {
    const a = v * TAU;
    const spur = ridge(buttress(v, u * 0.5 + shift));
    const crag = ridge(crags(v, u + shift));
    // Steep towards the top, with spurs that widen as they fall.
    const r = girth * (0.02 + Math.pow(u, 1.12)) * (0.42 + 0.85 * spur * spur + 0.22 * crag);
    const y = height * (1 - u) * (0.8 + 0.2 * spur) + (crag - 0.5) * 9 * u;
    const top = lean * y;
    return [Math.cos(a) * r + Math.cos(leanTo) * top, y, Math.sin(a) * r + Math.sin(leanTo) * top];
  });
  return g.translate(Math.cos(bearing) * distance, BASE_Y, Math.sin(bearing) * distance);
}

const material = new THREE.ShaderMaterial({
  uniforms: { uSun, uRelief },
  vertexShader: `
    varying vec3 vAt, vFacing;
    void main() {
      vAt = position;
      vFacing = normal;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    ${SKY_GLSL}
    ${RELIEF_GLSL}
    varying vec3 vAt, vFacing;
    void main() {
      vec3 n = normalize(vFacing);
      vec3 w = sides(n);
      vec2 broad, fine;
      vec3 slope = reliefAt(vAt * vec3(0.016, 0.022, 0.016), w, broad) * 0.9 + reliefAt(vAt * 0.07, w, fine) * 0.6;
      vec3 bumped = normalize(n + slope);
      float band = texture2D(uRelief, vec2((vAt.y + broad.y * 5.0) * 0.021, 0.2)).a;
      vec3 stone = mix(vec3(0.1, 0.07, 0.075), vec3(0.32, 0.2, 0.16), band) * (0.5 + 0.5 * fine.y + 0.4 * broad.y);
      float open = smoothstep(0.15, 0.9, broad.x) * (0.5 + 0.5 * fine.x);
      // Old snow lies on the high ledges.
      float snow = smoothstep(0.5, 0.64, bumped.y + 0.25 * fine.y) * smoothstep(8.0, 38.0, vAt.y);
      stone = mix(stone, vec3(0.78, 0.76, 0.82), snow);
      float lit = clamp(dot(bumped, uSun), 0.0, 1.0) * smoothstep(-0.15, 0.2, dot(n, uSun));
      vec3 c = stone * (vec3(3.4, 1.9, 1.05) * lit * (0.4 + 0.6 * open) + mix(vec3(0.3, 0.2, 0.26), vec3(0.42, 0.36, 0.62), 0.5 + 0.5 * bumped.y) * open);
      vec3 ray = vAt - cameraPosition;
      float t = length(ray);
      float thick = 0.0034 + 0.004 * exp(-max(vAt.y + 12.0, 0.0) * 0.05);
      gl_FragColor = vec4(mix(hazeColour(ray / t), c, exp(-t * thick)), 1.0);
    }`,
});
const peaks = BufferGeometryUtils.mergeBufferGeometries(Array.from({ length: PEAKS }, (_, i) => peak(i)));
scene.add(new THREE.Mesh(peaks, material));
