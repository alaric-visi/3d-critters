/** Wet soil with puddles, and the burrow the earthworm comes out of. */
import * as THREE from 'three';
import { grid, merge, mesh, reshape, sweep, tint } from '../geometry';
import { scene } from '../scene';
import { GRIT, soilTextures } from '../textures';
import { TAU, V3, makeRng } from '../utils';
import { wet } from '../wet';
import { BURROW_REACH, burrow, burrowHeight, soilHeight } from './ground';

const { rnd, rr } = makeRng(611);
const { colour, relief } = soilTextures();
/** Middle and radius of the hole left in the ground for the burrow. */
const uHole = { value: V3(0, 0, -1) };

const HEAD = `
uniform sampler2D uColour, uRelief, uGrit;
uniform vec3 uHole;
varying float vHeight;
vec3 hash3(vec2 p) {
  vec3 q = vec3(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)));
  return fract(sin(q) * 43758.5453);
}
/** Slope of rings spreading from raindrops, one drop at a time in each square. */
vec2 ripples(vec2 p) {
  vec2 sum = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (k == 0 ? 2.3 : 3.7) + float(k) * 7.3;
    vec2 cell = floor(q);
    float clock = uTime * 0.9 + hash3(cell).z;
    float age = fract(clock);
    vec2 away = q - cell - 0.32 - 0.36 * hash3(cell + floor(clock) * 1.7).xy;
    float r = length(away);
    float front = r - age * 0.3;
    sum += away / max(r, 1e-3) * sin(front * 75.0) * exp(-abs(front) * 26.0) * (1.0 - age) * (1.0 - age);
  }
  return sum;
}
`;
/** The same texture at two sizes hides the repeat. Water lies where the soil is low. */
const RELIEF = `
if (uHole.z > 0.0 && distance(vPlace, uHole.xy) < uHole.z) discard;
vec4 near = texture2D(uRelief, vPlace * 0.62);
vec4 grit = texture2D(uGrit, vPlace * 2.3);
vec4 broad = texture2D(uRelief, vPlace.yx * 0.071 + 0.3);
slope = slopeOf(near) * 1.1 + slopeOf(broad) * 0.35 + slopeOf(grit) * 0.4;
float level = vHeight + (near.b - 0.5) * 0.07 + (broad.a - 0.5) * 0.17;
float water = smoothstep(-0.068, -0.09, level);
float damp = smoothstep(0.03, -0.075, level);
open = mix(0.35 + 0.65 * smoothstep(0.1, 0.7, near.b * 0.7 + grit.b * 0.3), 1.0, water);
if (water > 0.0) slope = mix(slope, ripples(vPlace) * 0.3, water);`;
const PAINT = `
vec3 soil = texture2D(uColour, vPlace * 0.62).rgb;
own = soil * vec3(1.0, 0.92, 0.84) * (0.17 + 0.28 * broad.b) * (0.6 + 0.8 * grit.a) * mix(1.0, 0.55, damp);
own = mix(own, own * 0.35, water);
rough = mix(mix(0.85, 0.5, damp), 0.16, water);
film = mix(0.35 + 0.65 * damp, 0.42, water);
dazzle = 0.45;`;

const ground = (name: string, hole: { value: THREE.Vector3 }) =>
  wet({
    name,
    vertexHead: 'varying float vHeight;',
    place: '(modelMatrix * vec4(transformed, 1.0)).xz',
    vertex: 'vHeight = (modelMatrix * vec4(transformed, 1.0)).y;',
    head: HEAD,
    relief: RELIEF,
    paint: PAINT,
    uniforms: { uColour: { value: colour }, uRelief: { value: relief }, uGrit: { value: GRIT }, uHole: hole },
  });

/* ---------- open ground ---------- */

const REACH = 42;
/** Rings crowd towards the middle, where the animals are. */
const land = grid(140, 192, (u, v) => {
  const r = 0.001 + REACH * u ** 1.9;
  const a = -v * TAU;
  const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
  return V3(x, soilHeight(x, z), z);
});
const bed = mesh(land, ground('soil', uHole), scene);
bed.castShadow = false;
// After everything standing on it, so covered soil is never shaded.
bed.renderOrder = 50;

/* ---------- burrow ---------- */

const mouth = new THREE.Group();
mouth.visible = false;
scene.add(mouth);
const RINGS = 34;
const SPOKES = 64;
const patch = grid(RINGS, SPOKES, (u, v) => V3(Math.cos(-v * TAU) * u * (BURROW_REACH + 0.02), 0, Math.sin(-v * TAU) * u * (BURROW_REACH + 0.02)));
const floor = mesh(patch, ground('soil', { value: V3(0, 0, -1) }), mouth);
floor.renderOrder = 50;

/** Coils of soil the earthworm has pushed out. */
const casts = Array.from({ length: 9 }, () => {
  const a = rnd() * TAU;
  const r = rr(0.2, 0.36);
  let [x, z, turn] = [Math.cos(a) * r, Math.sin(a) * r, rnd() * TAU];
  const points = Array.from({ length: 9 }, (_, i) => {
    turn += rr(0.5, 1.5);
    x += Math.cos(turn) * 0.03;
    z += Math.sin(turn) * 0.03;
    return V3(x, 0.02 + i * 0.004, z);
  });
  const cast = sweep(points, (t) => 0.021 * (1 - 0.4 * t) * (1 + 0.16 * Math.sin(t * 60)), 44, 8);
  return tint(cast, [0.075, 0.045, 0.028]);
});
const castings = mesh(
  merge(casts),
  wet({ name: 'casting', paint: 'film = 1.2; rough = 0.6;' }, { vertexColors: true }),
  mouth,
);

/** Rebuilds the patch of ground around the burrow. Call after moving or opening it. */
export function digBurrow() {
  mouth.visible = burrow.open > 0;
  uHole.value.set(burrow.x, burrow.z, mouth.visible ? BURROW_REACH : -1);
  if (!mouth.visible) return;
  const base = soilHeight(burrow.x, burrow.z);
  mouth.position.set(burrow.x, base, burrow.z);
  castings.scale.setScalar(Math.max(0.01, burrow.open));
  reshape(patch, (p) => {
    p.y = soilHeight(burrow.x + p.x, burrow.z + p.z) - base + burrowHeight(Math.hypot(p.x, p.z));
  });
}
