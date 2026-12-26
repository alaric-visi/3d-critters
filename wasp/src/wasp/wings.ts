/**
 * WINGS
 * All four are bent, folded and beaten on the graphics chip by one function, `wingAt`. Several copies spread over the time a
 * camera's shutter would be open give the blur of a beat, and at full speed most of what shows is the fan that they sweep.
 */
import * as THREE from 'three';
import { onQuality } from '../quality';
import { LAYER, scene, uTime } from '../scene';
import { surface } from '../surface';
import { canvas2d, tiling } from '../textures';
import { TAU, clamp, ease, makeRng, ramp } from '../utils';
import { SIDES } from './anatomy';
import { BONE, boneAt } from './rig';

const { rnd, rr } = makeRng(7177);

/* ---------- veins ---------- */

const [MAP_W, MAP_H] = [1024, 640];
type Vein = readonly [width: number, ...points: (readonly [along: number, across: number])[]];
/** Fore wing, then hind wing, from hinge to tip and from front edge to back. */
const FORE: readonly Vein[] = [
  [9, [0, 0.05], [0.3, 0.03], [0.6, 0.025], [0.75, 0.03]],
  [6, [0, 0.12], [0.3, 0.085], [0.58, 0.06]],
  [4, [0.75, 0.03], [0.9, 0.035], [0.99, 0.12]],
  // The long closed cell behind the wing's dark spot.
  [4, [0.58, 0.06], [0.63, 0.17], [0.72, 0.25], [0.84, 0.2], [0.92, 0.04]],
  [4, [0.36, 0.09], [0.42, 0.24], [0.5, 0.31], [0.63, 0.35], [0.76, 0.33], [0.9, 0.36]],
  [3.5, [0.5, 0.31], [0.53, 0.19], [0.61, 0.15]],
  [3.5, [0.63, 0.35], [0.63, 0.25], [0.65, 0.19]],
  [3.5, [0.74, 0.33], [0.72, 0.25]],
  [5, [0, 0.3], [0.14, 0.33], [0.3, 0.36], [0.42, 0.24]],
  [4, [0.3, 0.36], [0.42, 0.5], [0.55, 0.55], [0.7, 0.55], [0.86, 0.6]],
  [3.5, [0.5, 0.31], [0.52, 0.42], [0.55, 0.55]],
  [3.5, [0.68, 0.35], [0.7, 0.45], [0.7, 0.55]],
  [4.5, [0, 0.45], [0.16, 0.56], [0.32, 0.65], [0.44, 0.68], [0.6, 0.74]],
  [3.5, [0.32, 0.38], [0.35, 0.5], [0.32, 0.65]],
  [3.5, [0.44, 0.68], [0.46, 0.6], [0.44, 0.51]],
];
const HIND: readonly Vein[] = [
  [7, [0, 0.08], [0.25, 0.05], [0.5, 0.05], [0.62, 0.06]],
  [4.5, [0, 0.22], [0.25, 0.2], [0.42, 0.24], [0.62, 0.2], [0.85, 0.22]],
  [4, [0.42, 0.24], [0.46, 0.12], [0.55, 0.05]],
  [4, [0.25, 0.2], [0.33, 0.42], [0.46, 0.5], [0.72, 0.55]],
  [4, [0, 0.42], [0.18, 0.55], [0.33, 0.62], [0.52, 0.72]],
  [3.5, [0.33, 0.42], [0.34, 0.52], [0.33, 0.62]],
];

/** Red and green: slope. Blue: vein. Alpha: how smoky the skin is. The fore wing fills the top half. */
function wingMap() {
  const g = canvas2d(MAP_W, MAP_H);
  g.fillStyle = '#000';
  g.fillRect(0, 0, MAP_W, MAP_H);
  const tall = MAP_H / 2;
  g.strokeStyle = g.fillStyle = '#fff';
  g.lineCap = g.lineJoin = 'round';
  [FORE, HIND].forEach((veins, wing) => {
    const at = ([along, across]: readonly [number, number]) => [along * MAP_W, (wing + 0.02 + 0.96 * across) * tall] as const;
    for (const [width, ...points] of veins) {
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(...at(points[0]));
      // Rounds every corner: each point pulls the line towards it.
      for (let i = 1; i < points.length - 1; i++) {
        const [x, y] = at(points[i]);
        const [nx, ny] = at(points[i + 1]);
        const last = i === points.length - 2;
        g.quadraticCurveTo(x, y, last ? nx : (x + nx) / 2, last ? ny : (y + ny) / 2);
      }
      g.stroke();
    }
  });
  // The dark spot on the front edge.
  g.beginPath();
  g.ellipse(0.61 * MAP_W, 0.055 * tall, 42, 11, 0.04, 0, TAU);
  g.fill();

  const pixels = g.getImageData(0, 0, MAP_W, MAP_H).data;
  const vein = (x: number, y: number) => pixels[(clamp(y, 0, MAP_H - 1) * MAP_W + clamp(x, 0, MAP_W - 1)) * 4] / 255;
  const wrinkle = Array.from({ length: 9 }, () => [rr(8, 40), rr(10, 60), rnd() * TAU, rr(0.3, 1)] as const);
  const data = new Uint8Array(MAP_W * MAP_H * 4);
  for (let y = 0, i = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++, i += 4) {
      const [u, v] = [x / MAP_W, (y / tall) % 1];
      let [dx, dy] = [vein(x + 2, y) - vein(x - 2, y), vein(x, y + 2) - vein(x, y - 2)];
      for (const [a, b, c, size] of wrinkle) {
        const wave = 0.05 * size * Math.cos(a * u + b * v + c + 2 * Math.sin(9 * u + c));
        dx += wave * 0.4;
        dy += wave;
      }
      const smoke = 0.35 + 0.5 * ramp(0.35, 0, v) * ramp(0.2, 0.7, u) + 0.12 * Math.sin(11 * u + 5 * v);
      data.set([127.5 + 127.5 * clamp(dx, -1, 1), 127.5 + 127.5 * clamp(dy, -1, 1), pixels[i], 255 * clamp(smoke, 0, 1)], i);
    }
  return tiling(data, MAP_W, MAP_H);
}

/* ---------- movement ---------- */

const uniforms = {
  /** 0 folded, 1 spread. */
  uSpread: { value: 0 },
  /** 0 still, 1 beating with full reach. */
  uReach: { value: 0 },
  uBeat: { value: 0 },
  /** Part of a beat that passes while the shutter is open. */
  uShutter: { value: 0 },
  /** How much of what shows is the fan. */
  uBlur: { value: 0 },
  /** How many copies are drawn. */
  uCopies: { value: 1 },
};

/** `wing` is x: along, 0 to 1; y: from front edge to back; z: her side; w: 0 fore, 1 hind. `phase` runs once round for each beat. */
const WING_GLSL = `
uniform float uSpread, uReach, uBeat, uShutter, uBlur;
vec3 wingAt(vec4 wing, float phase) {
  float u = wing.x, hind = wing.w;
  phase -= 0.3 * hind;
  float len = mix(1.36, 0.94, hind), wide = mix(0.41, 0.31, hind);
  wide *= pow(u * 0.97 + 0.03, mix(0.5, 0.42, hind)) * sqrt(max(0.0, 1.0 - pow(u, mix(7.0, 4.5, hind))));
  float front = 0.035 * sin(2.6 * u) - 0.16 * pow(u, 6.0) + 0.02;
  // The fore wing folds lengthwise when at rest: its back half tucks underneath.
  float past = max(0.0, wing.y - 0.52) * wide * (1.0 - hind), fold = 2.95 * (1.0 - uSpread);
  vec3 p = vec3(u * len, 0.0, front - wing.y * wide + past);
  p.z -= past * cos(fold);
  p.y -= past * sin(fold) + 0.004 * (1.0 - uSpread) * step(0.0001, past);
  p.y += 0.012 * sin(u * 3.0) - 0.05 * uSpread * u * u;

  float push = sin(phase) * uReach;
  // Twists over at each end of the stroke; the soft back edge lags.
  float twist = mix(0.2, 0.12 - 0.78 * tanh(2.4 * push), uSpread) - 0.35 * uSpread * push * wing.y * u;
  vec2 pitch = vec2(cos(twist), sin(twist));
  p.yz = mat2(pitch.x, pitch.y, -pitch.y, pitch.x) * p.yz;
  float rise = mix(-0.03 - 0.012 * hind, 0.2 + 0.13 * sin(2.0 * phase) * uReach, uSpread);
  p.xy = mat2(cos(rise), sin(rise), -sin(rise), cos(rise)) * p.xy;
  float sweep = mix(1.545 - 0.03 * hind, 0.12 + 0.14 * hind + 1.05 * cos(phase) * uReach, uSpread);
  p.xz = mat2(cos(sweep), -sin(sweep), sin(sweep), cos(sweep)) * p.xz;
  // In flight the stroke lies flat although the body hangs below it.
  float level = 0.5 * uSpread;
  p.yz = mat2(cos(level), sin(level), -sin(level), cos(level)) * p.yz;
  p += vec3(0.185, 0.152 - 0.02 * hind, 0.075 - 0.1 * hind);
  return vec3(p.x * wing.z, p.yz);
}`;

interface Sheet {
  along: number;
  across: number;
  /** Spreads the points as the shape needs. */
  place?: (u: number, v: number) => [u: number, v: number];
}
/** Four flat sheets, one for each wing, described only by where on the wing each point is. */
function sheets<G extends THREE.BufferGeometry>(g: G, { along, across, place = (u, v) => [u, v] }: Sheet) {
  const wing: number[] = [];
  const index: number[] = [];
  for (const side of SIDES)
    for (const hind of [1, 0]) {
      const base = wing.length / 4;
      for (let i = 0; i <= along; i++)
        for (let j = 0; j <= across; j++) {
          wing.push(...place(i / along, j / across), side, hind);
          if (i === along || j === across) continue;
          const a = base + i * (across + 1) + j;
          index.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2);
        }
    }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((wing.length / 4) * 3), 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 4));
  g.setIndex(index);
  return g;
}

/* ---------- drawing ---------- */

const COPIES = 5;
// Closer together towards the tip, which rounds off sharply.
const blades = sheets(new THREE.InstancedBufferGeometry(), { along: 40, across: 14, place: (u, v) => [1 - (1 - u) ** 1.8, v] });
blades.setAttribute('aCopy', new THREE.InstancedBufferAttribute(Float32Array.from({ length: COPIES }, (_, i) => i / COPIES), 1));

const skin = surface(
  {
    varyings: 'varying vec4 vWing;',
    vertexHead: `attribute vec4 aWing; attribute float aCopy; ${WING_GLSL}`,
    normal: `
      float moment = uBeat - aCopy * uShutter * 6.28318;
      vec3 wingPoint = wingAt(aWing, moment);
      float inward = aWing.y > 0.5 ? -0.01 : 0.01, back = aWing.x > 0.5 ? -0.01 : 0.01;
      objectNormal = normalize(cross((wingAt(aWing + vec4(back, 0.0, 0.0, 0.0), moment) - wingPoint) * back, (wingAt(aWing + vec4(0.0, inward, 0.0, 0.0), moment) - wingPoint) * inward) + vec3(0.0, 1e-9, 0.0));`,
    shape: 'transformed = wingPoint;',
    vertex: 'vWing = aWing;',
    head: 'uniform sampler2D uWing; uniform float uBlur, uSpread, uCopies;',
    uniforms: { ...uniforms, uWing: { value: wingMap() } },
    paint: `
      vec4 map = texture2D(uWing, vec2(vWing.x, 0.5 * (vWing.w + 0.02 + 0.96 * vWing.y)));
      float vein = smoothstep(0.15, 0.6, map.b), hem = smoothstep(0.965, 1.0, vWing.y);
      vec3 along = normalize(dFdx(-vViewPosition) * dFdy(vWing.x) - dFdy(-vViewPosition) * dFdx(vWing.x) + 1e-9);
      normal = normalize(normal + 0.55 * (map.g * 2.0 - 1.0) * along + 0.35 * (map.r * 2.0 - 1.0) * cross(normal, along));
      vec3 smoke = mix(vec3(0.23, 0.13, 0.05), vec3(0.12, 0.052, 0.016), map.a);
      own = mix(smoke, vec3(0.035, 0.012, 0.004), max(vein, 0.6 * hem));
      float slant = pow(1.0 - saturate(abs(dot(normal, toEye))), 2.0);
      // Clear skin this thin shows bands of colour, like oil on water.
      vec3 rainbow = thinFilm(1.4 * map.a + 0.9 * vWing.y + 1.3 * slant);
      own = mix(own, rainbow * smoke * 2.2, 0.3 * (1.0 - vein));
      cover = mix(0.24 + 0.26 * map.a + 0.2 * slant, 0.97, max(vein, 0.7 * hem));
      rough = mix(0.16, 0.45, vein);
      film = 0.25 * (1.0 - vein);
      through = 0.5;
      dazzle = 0.16;`,
    // Shares one wing's worth of cover between the copies, so that they add up to a whole wing when they coincide.
    finish: 'diffuseColor.a = 1.0 - pow(1.0 - min(diffuseColor.a, 0.98), mix(1.0, 0.62, uBlur) / uCopies);',
  },
  { transparent: true, depthWrite: false, side: THREE.DoubleSide },
);
/** What a wing sweeps through in half a beat. It lingers at the ends of the stroke, so the fan is thicker there. */
const fanShape = sheets(new THREE.BufferGeometry(), { along: 26, across: 40, place: (u, v) => [u, 0.5 - 0.5 * Math.cos(Math.PI * v)] });
const fan = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  uniforms: { ...uniforms, uTime },
  vertexShader: `
    attribute vec4 aWing;
    varying vec3 vFan;
    ${WING_GLSL}
    void main() {
      float phase = 3.14159 * aWing.y;
      vFan = vec3(aWing.x, aWing.y, aWing.w);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(wingAt(vec4(aWing.x, 0.42, aWing.zw), phase + 0.3 * aWing.w), 1.0);
    }`,
  fragmentShader: `
    uniform float uBlur, uTime;
    varying vec3 vFan;
    void main() {
      float u = vFan.x, turn = 3.14159 * vFan.y;
      // Share of the beat that some part of the wing spends here.
      float chord = 0.55 * pow(u + 0.02, 0.45) * sqrt(max(0.0, 1.0 - pow(u, 7.0)));
      float share = chord / (u + 0.25) / (3.14159 * 1.05 * (0.24 + sin(turn)));
      // Veins smear into arcs around the hinge.
      float arcs = 0.8 + 0.12 * sin(u * 61.0 + 2.0 * sin(u * 23.0)) + 0.1 * sin(u * 137.0) + 0.07 * sin(turn * 9.0 + uTime * 31.0);
      float cover = uBlur * clamp(share * arcs * 0.9, 0.0, 0.5) * smoothstep(0.0, 0.12, u) * smoothstep(0.0, 0.05, vFan.y) * smoothstep(1.0, 0.95, vFan.y);
      vec3 tone = mix(vec3(0.5, 0.36, 0.2), vec3(0.75, 0.72, 0.68), smoothstep(0.25, 0.9, u));
      gl_FragColor = vec4(tone * 0.5, cover * mix(1.0, 0.7, vFan.z));
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }`,
});

const holder = new THREE.Group();
holder.matrixAutoUpdate = false;
const [bladeMesh, fanMesh] = [new THREE.Mesh(blades, skin), new THREE.Mesh(fanShape, fan)];
[fanMesh, bladeMesh].forEach((mesh, i) => {
  mesh.frustumCulled = false;
  mesh.renderOrder = LAYER.wings + i;
  holder.add(mesh);
});
scene.add(holder);
let copies = COPIES;
onQuality(({ life }) => (copies = life < 0.6 ? 3 : COPIES));

/** Beats a second at full speed. A real wasp manages over a hundred, which no screen could show. */
const FULL_SPEED = 23;
/** Part of each frame that the shutter is open. */
const SHUTTER = 0.55 / 60;
const state = { spread: 0, speed: 0 };

/** `wanted` is 1 to fly and 0 to fold. She opens her wings before they beat, and stops them before folding. */
export function moveWings(dt: number, wanted: number) {
  state.speed += (wanted * ramp(0.45, 0.95, state.spread) - state.speed) * ease(wanted ? 5.5 : 7, dt);
  const opening = wanted || state.speed > 0.12 ? 1 : 0;
  state.spread += (opening - state.spread) * ease(opening ? 9 : 4.5, dt);
  const beats = FULL_SPEED * state.speed;
  uniforms.uSpread.value = state.spread;
  uniforms.uReach.value = ramp(0.02, 0.35, state.speed);
  uniforms.uBeat.value = (uniforms.uBeat.value + beats * dt * TAU) % (TAU * 100);
  uniforms.uShutter.value = beats * SHUTTER;
  uniforms.uBlur.value = ramp(0.35, 0.95, state.speed);
  // Folded and still, one copy looks the same as five.
  const still = state.speed < 0.01;
  blades.instanceCount = still ? 1 : copies;
  uniforms.uCopies.value = blades.instanceCount;
  fanMesh.visible = uniforms.uBlur.value > 0.01;
  holder.matrix.copy(boneAt(BONE.thorax));
}
