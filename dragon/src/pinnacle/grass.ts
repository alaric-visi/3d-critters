/** Dry grass in the crevices, leaning with the wind and flattened by the dragon's wingbeats. */
import * as THREE from 'three';
import { onQuality } from '../quality';
import { scene, uTime } from '../scene';
import { makeRng, TAU } from '../utils';
import { cliffRadius, summitHeight } from './shape';
import { grassHold } from './spire';

const { rnd, rr } = makeRng(5501);
const TUFTS = 110;
const BLADES = 34;
const JOINTS = 4;
const INDICES_PER_BLADE = (JOINTS - 1) * 6 + 3;

/** Middle of the last downdraught in x and z, its strength, and when it struck. */
const uGust = { value: new THREE.Vector4(0, 0, 0, -99) };
export const blowGrass = (x: number, z: number, strength: number) => uGust.value.set(x, z, strength, uTime.value);

function tuftSite() {
  for (;;) {
    const a = rnd() * TAU;
    const r = rr(0.8, cliffRadius(0, a) * 0.96);
    if (rnd() < grassHold(r)) return [Math.cos(a) * r, Math.sin(a) * r] as const;
  }
}

function grassGeometry() {
  const root: number[] = [];
  /** Height up the blade 0..1, side -1..1, length, bearing. */
  const blade: number[] = [];
  const tint: number[] = [];
  const index: number[] = [];
  for (let t = 0; t < TUFTS; t++) {
    const [tx, tz] = tuftSite();
    const [height, green, spread] = [rr(0.12, 0.3), rnd(), rr(0.04, 0.12)];
    for (let b = 0; b < BLADES; b++) {
      const a = rnd() * TAU;
      const r = spread * Math.sqrt(rnd());
      const [x, z] = [tx + Math.cos(a) * r, tz + Math.sin(a) * r];
      const y = summitHeight(x, z) - 0.05;
      const [length, bearing, shade] = [height * rr(0.55, 1.2), a + rr(-0.9, 0.9), rr(0.7, 1.2)];
      const first = root.length / 3;
      for (let j = 0; j <= JOINTS; j++) {
        const sides = j < JOINTS ? [-1, 1] : [0];
        for (const side of sides) {
          root.push(x, y, z);
          blade.push(j / JOINTS, side, length, bearing);
          tint.push(shade * (0.36 - 0.2 * green), shade * (0.235 - 0.03 * green), shade * 0.07);
        }
        const k = first + j * 2;
        if (j < JOINTS - 1) index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
        else if (j === JOINTS - 1) index.push(k, k + 1, k + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(root, 3));
  g.setAttribute('aBlade', new THREE.Float32BufferAttribute(blade, 4));
  g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  g.setIndex(index);
  return g;
}

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, envMapIntensity: 0.5 });
material.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, { uTime, uGust });
  shader.vertexShader =
    'attribute vec4 aBlade; uniform float uTime; uniform vec4 uGust; varying float vUp;\n' +
    shader.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        `
      vUp = aBlade.x;
      vec2 out2 = vec2(cos(aBlade.w), sin(aBlade.w));
      float breeze = 0.3 + 0.16 * sin(uTime * 2.1 + position.x * 2.3 + position.z * 1.7) + 0.07 * sin(uTime * 5.3 + aBlade.w * 3.0);
      vec2 away = position.xz - uGust.xy;
      float age = uTime - uGust.w;
      float blast = uGust.z * exp(-age * 1.6) * (0.8 + 0.4 * sin(age * 22.0 + aBlade.w * 5.0));
      vec2 lean = out2 * 0.55 + vec2(0.62, 0.3) * breeze + normalize(away + 1e-4) * blast * 2.2;
      float bend = length(lean);
      float reach = aBlade.x * aBlade.z;
      vec3 along = normalize(vec3(lean.x * aBlade.x * 1.4, 1.0, lean.y * aBlade.x * 1.4));
      vec3 side3 = vec3(-out2.y, 0.0, out2.x);
      vec3 objectNormal = normalize(cross(side3, along) + vec3(0.0, 0.5, 0.0));`,
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position + side3 * aBlade.y * 0.0045 * (1.0 - 0.6 * aBlade.x);
      transformed.xz += lean * reach * aBlade.x * 0.75;
      transformed.y += reach / sqrt(1.0 + bend * bend * aBlade.x * aBlade.x);`,
      );
  shader.fragmentShader =
    'varying float vUp;\n' +
    shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 0.25 + 0.9 * vUp;')
      .replace(
        '#include <aomap_fragment>',
        `// Low sunlight shines through the blades.
        float through = pow(saturate(-dot(geometry.viewDir, directionalLights[0].direction)), 4.0);
        reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * through * vUp * 1.6;`,
      );
};
const grass = new THREE.Mesh(grassGeometry(), material);
grass.receiveShadow = true;
scene.add(grass);
onQuality((q) => grass.geometry.setDrawRange(0, Math.floor(TUFTS * BLADES * q.grass) * INDICES_PER_BLADE));
