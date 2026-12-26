/** Meadow grass around the fence, swaying in the breeze. It bows out of the way on the side the camera looks from. */
import * as THREE from 'three';
import { onQuality } from './quality';
import { LAYER, scene } from './scene';
import { surface } from './surface';
import { TAU, light, makeRng } from './utils';

const { rnd, rr, pick } = makeRng(6206);
const COUNT = 2600;
const ROWS = 7;
/** How tall the ground cover stands below the rail. */
const GROUND = -5.4;

const blade = new THREE.InstancedBufferGeometry();
{
  const position: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= ROWS; j++)
    for (const side of [-1, 1]) {
      position.push(side, j / ROWS, 0);
      if (j === ROWS || side > 0) continue;
      const a = j * 2;
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  blade.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  blade.setIndex(index);
}
const TONES = [0x3d5a24, 0x55702c, 0x2d4a26, 0x7d7a3a, 0x9a8a4c].map(light);
const [root, form, tone]: number[][] = [[], [], []];
for (let i = 0; i < COUNT; i++) {
  const angle = rnd() * TAU;
  const far = 2.5 + 10 * rnd() ** 1.2;
  // One in nine carries a seed head.
  const seeded = rnd() < 0.11;
  root.push(Math.sin(angle) * far, Math.cos(angle) * far * 1.15, rnd() * TAU);
  form.push(rr(3.4, 5.9) + (seeded ? 1.2 : 0), seeded ? 0.011 : rr(0.02, 0.042), rr(0.3, 1.5), seeded ? 1 : 0);
  tone.push(...(seeded ? light(0xa88f55) : pick(TONES)).map((c) => c * rr(0.7, 1.25)));
}
blade.setAttribute('aRoot', new THREE.InstancedBufferAttribute(new Float32Array(root), 3));
blade.setAttribute('aForm', new THREE.InstancedBufferAttribute(new Float32Array(form), 4));
blade.setAttribute('aTone', new THREE.InstancedBufferAttribute(new Float32Array(tone), 3));

const grass = new THREE.Mesh(
  blade,
  surface(
    {
      varyings: 'varying vec3 vTone; varying vec2 vBlade; varying float vSeed;',
      vertexHead: `
        attribute vec3 aRoot, aTone;
        attribute vec4 aForm;
        /** Middle of the blade at height \`t\`: it arches over, and gusts run through the meadow. */
        vec3 spine(float t) {
          vec2 way = vec2(sin(aRoot.z), cos(aRoot.z));
          float gust = 0.5 + 0.5 * sin(uTime * 0.7 - 0.5 * aRoot.x - 0.3 * aRoot.y);
          float sway = 0.16 * sin(uTime * 1.9 + aRoot.z * 5.0) * (0.4 + gust) + 0.3 * gust;
          vec2 looking = normalize(cameraPosition.xz + 0.001);
          float front = smoothstep(-0.1, 0.65, dot(normalize(aRoot.xy), looking));
          float tall = aForm.x * (1.0 - 0.34 * front);
          vec2 lean = way * aForm.z * t * t + vec2(0.8, 0.45) * sway * t * t;
          return vec3(aRoot.x + lean.x, ${GROUND.toFixed(1)} + tall * (t - 0.1 * aForm.z * t * t), aRoot.y + lean.y);
        }`,
      normal: `
        float up = position.y;
        vec3 middle = spine(up), rise = normalize(spine(up + 0.05) - middle);
        vec3 broad = normalize(cross(rise, vec3(sin(aRoot.z), 0.0, cos(aRoot.z))) + vec3(1e-5));
        // Rounded a little across, which catches more light than a flat strip.
        objectNormal = normalize(cross(broad, rise) + 0.45 * position.x * broad);`,
      shape: `
        // A seed head swells near the tip in alternating grains.
        float grains = aForm.w * smoothstep(0.74, 0.8, up) * (0.8 + 0.4 * sin(up * 190.0));
        float wide = aForm.y * mix(1.0 - pow(up, 2.2), 1.0 - 0.6 * up, aForm.w) + 0.05 * grains * sqrt(max(0.0, 1.0 - up));
        transformed = middle + broad * position.x * wide;`,
      vertex: 'vTone = aTone; vBlade = vec2(position.x, up); vSeed = grains;',
      paint: `
        own = vTone * (0.25 + 0.95 * smoothstep(0.35, 1.0, vBlade.y)) * (0.8 + 0.2 * smoothstep(0.0, 0.25, abs(vBlade.x)));
        open = smoothstep(0.2, 0.9, vBlade.y);
        through = 0.9;
        rough = 0.6;
        dazzle = 0.3;`,
      within: true,
    },
    { side: THREE.DoubleSide },
  ),
);
grass.frustumCulled = false;
grass.renderOrder = LAYER.grass;
scene.add(grass);
onQuality(({ life }) => (blade.instanceCount = Math.floor(COUNT * life)));
