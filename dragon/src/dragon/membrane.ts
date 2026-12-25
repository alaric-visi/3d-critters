/** Wing skin: thin, veined and wrinkled, glowing when the sun is behind it. */
import * as THREE from 'three';
import { fbm } from '../noise';
import { relief } from '../relief';
import { uTime } from '../scene';
import { clamp, makeRng } from '../utils';
import { HUE_GLSL, TILT_GLSL } from './hide';
import { FIN } from './paints';

const SIZE = 1024;

/** Veins branching out from the bones on either side towards the trailing edge (rightwards). */
function drawVeins() {
  const { rr, rnd } = makeRng(3307);
  const g = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }).getContext('2d')!;
  g.lineCap = 'round';
  g.strokeStyle = '#fff';
  const grow = (x: number, y: number, heading: number, width: number, pull: number) => {
    let [px, py, h, w] = [x, y, heading, width];
    while (w > 0.9 && px < SIZE && py > -20 && py < SIZE + 20) {
      h += rr(-0.2, 0.2) - (h - pull) * 0.06;
      const [nx, ny] = [px + Math.cos(h) * 16, py + Math.sin(h) * 16];
      g.globalAlpha = clamp(0.35 + w * 0.09, 0, 1);
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(nx, ny);
      g.stroke();
      [px, py] = [nx, ny];
      w *= 0.985;
      if (rnd() < 0.11 && w > 1.6) {
        const fork = rnd() < 0.5 ? -1 : 1;
        grow(px, py, h + fork * rr(0.35, 0.8), w * 0.62, pull + fork * 0.35);
        w *= 0.88;
      }
    }
  };
  for (let k = 0; k < 9; k++) {
    grow(rr(0, 0.9) * SIZE, 0, rr(0.5, 0.9), rr(5, 8), 0.3);
    grow(rr(0, 0.9) * SIZE, SIZE, rr(-0.9, -0.5), rr(5, 8), -0.3);
  }
  for (let k = 0; k < 4; k++) grow(0, rr(0.2, 0.8) * SIZE, 0, rr(6, 9), 0);
  return g.getImageData(0, 0, SIZE, SIZE).data;
}

/** Slopes in red and green; blue is how little light gets through, alpha a slow mottling. */
function veinRelief() {
  const veins = drawVeins();
  const wrinkles = fbm(9, 40, 3, 201);
  const mottle = fbm(5, 5, 4, 211);
  const vein = (u: number, v: number) => veins[(Math.floor(v * SIZE) * SIZE + Math.floor(u * SIZE)) * 4 + 3] / 255;
  return relief(SIZE, 1.6, (u, v) => vein(u, v) * 0.55 + wrinkles(u, v) * 0.35, mottle, vein);
}
const uVeins = { value: veinRelief() as THREE.Texture };

export function membraneMaterial() {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.42, metalness: 0.12, envMapIntensity: 0.9 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uVeins, uTime });
    shader.vertexShader = 'varying vec2 vSheet;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vSheet = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        `${HUE_GLSL}${TILT_GLSL}
uniform float uTime; uniform sampler2D uVeins; varying vec2 vSheet;
void main() {`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
  vec4 sheet = texture2D(uVeins, vSheet);
  normal = tilt(normal, vSheet, (sheet.xy * 2.0 - 1.0) * 0.8);
  float facing = saturate(dot(normal, normalize(vViewPosition)));
  // Thick near the bones and along the veins, thinnest at the trailing edge.
  float bone = smoothstep(0.13, 0.0, min(vSheet.y, 1.0 - vSheet.y)) * (1.0 - 0.5 * vSheet.x);
  float thick = clamp(0.28 + 0.6 * sheet.b + 0.45 * bone + 0.25 * (sheet.a - 0.5) - 0.12 * vSheet.x, 0.0, 1.0);
  float hue = HUE_NOW + ${FIN.hue.toFixed(3)} + 0.2 * vSheet.x + (sheet.a - 0.5) * 0.1 + (1.0 - facing) * 0.3;
  vec3 own = hueColour(hue - 0.07 * sheet.b, 0.86, 0.56 - 0.34 * thick);
  diffuseColor.rgb = own;
  roughnessFactor = 0.34 + 0.25 * sheet.a;
  totalEmissiveRadiance += hueColour(hue + 0.15, 0.9, 0.5) * pow(1.0 - facing, 3.0) * 0.1;`,
      )
      .replace(
        '#include <aomap_fragment>',
        `
  // Light from behind: the low sun, and the sky's own glow, tinted by the skin and stopped by the veins.
  vec3 glowing = hueColour(hue + 0.06, 0.95, 0.52);
  float thin = (1.0 - thick) * (1.0 - thick);
  vec3 toSun = directionalLights[0].direction;
  float behind = saturate(-dot(normal, toSun));
  float straight = pow(saturate(-dot(geometry.viewDir, toSun)), 6.0);
  vec3 through = glowing * directionalLights[0].color * behind * (0.34 + 1.3 * straight) * thin;
  // Capped, keeping its colour, so a wing across the sun glows rather than bleaching white.
  reflectedLight.directDiffuse += through * min(1.0, 1.5 / max(1e-4, max(through.r, max(through.g, through.b))));
  reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.6));
  GeometricContext reverse = geometry;
  reverse.normal = -normal;
  reflectedLight.indirectDiffuse += glowing * getLightProbeIndirectIrradiance(reverse, 8) * thin * 0.3;`,
      );
  };
  m.customProgramCacheKey = () => 'membrane';
  return m;
}
