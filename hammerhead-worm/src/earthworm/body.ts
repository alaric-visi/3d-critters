/** The earthworm's shape and skin, in natural colours. Modelled straight, around its own middle. */
import * as THREE from 'three';
import { attribute, grid } from '../geometry';
import { scene } from '../scene';
import { Spine } from '../spine';
import { SLIMY } from '../textures';
import { TAU, V3, lerp, ramp } from '../utils';
import { HUE_GLSL, wet } from '../wet';

const NODES = 48;
export const LENGTH = 2.55;
export const RADIUS = 0.1;
const SEGMENTS = 128;

/** The swollen saddle that marks a grown earthworm. */
const SADDLE = { from: 0.27, to: 0.355 };
const saddleAt = (t: number) => ramp(SADDLE.from - 0.008, SADDLE.from + 0.012, t) * ramp(SADDLE.to + 0.008, SADDLE.to - 0.012, t);

export function radiusAt(t: number) {
  const nose = Math.sqrt(1 - (1 - Math.min(1, t / 0.085)) ** 2);
  const front = lerp(0.72, 1, ramp(0.02, 0.16, t));
  const tail = lerp(1, 0.5, ramp(0.72, 0.98, t)) * Math.sqrt(1 - (1 - Math.min(1, (1 - t) / 0.03)) ** 2);
  return RADIUS * nose * front * tail * (1 + 0.15 * saddleAt(t));
}

export const prey = new Spine(NODES, LENGTH);

const skinShape = grid(SEGMENTS * 6, 30, (t, v) => {
  const a = -v * TAU - TAU / 4;
  const ring = 1 - 0.05 * (1 - 0.75 * saddleAt(t)) * Math.abs(Math.cos(t * SEGMENTS * Math.PI)) ** 7;
  const r = radiusAt(t) * ring;
  // Flattened towards the tail, and a little underneath.
  const flat = lerp(0.95, 0.72, ramp(0.7, 1, t));
  return V3(Math.cos(a) * r, Math.sin(a) * r * flat, t * LENGTH);
});
attribute(skinShape, 'aAcross', 1, ({ x, z }) => [x / Math.max(1e-4, radiusAt(z / LENGTH))]);

/** `uMood.x`: how much has been eaten. The skin sags and puckers as it empties. */
const SAG = `
  p.y *= 1.0 - 0.35 * uMood.x;
  p.xy *= 1.0 + 0.16 * uMood.x * sin(p.z * 31.0 + 3.0 * sin(p.z * 7.0) + aAcross * 2.0);`;

const skin = wet({
  name: 'earthworm',
  spine: prey,
  flex: SAG,
  place: 'vec2(uv.y * 0.6, position.z)',
  vertexHead: 'varying float vAround, vEaten;',
  vertex: 'vAround = uv.y; vEaten = uMood.x;',
  head: `uniform sampler2D uRelief; varying float vAround, vEaten, vFlex; ${HUE_GLSL}`,
  relief: `
    float t = vPlace.y / ${LENGTH};
    float saddle = smoothstep(${SADDLE.from - 0.006}, ${SADDLE.from + 0.01}, t) * smoothstep(${SADDLE.to + 0.006}, ${SADDLE.to - 0.01}, t);
    float phase = fract(t * ${SEGMENTS}.0) * 2.0 - 1.0;
    float groove = pow(abs(phase), 5.0) * (1.0 - 0.7 * saddle);
    vec4 bump = texture2D(uRelief, vPlace * vec2(6.0, 3.4));
    slope = slopeOf(bump) * (0.32 + 0.6 * vEaten + 0.25 * saddle);
    float fold = vPlace.y * 260.0 + bump.a * 5.0;
    slope.y += 0.3 * cos(fold) * smoothstep(0.0, 0.3, vFlex);
    open = (1.0 - 0.6 * groove) * (0.7 + 0.3 * bump.b);`,
  paint: `
    // From -1 under the belly to 1 along the back.
    float back = -cos(vAround * 6.28318);
    float front = smoothstep(0.42, 0.05, t);
    own = mix(vec3(0.5, 0.235, 0.18), mix(vec3(0.235, 0.075, 0.062), vec3(0.13, 0.035, 0.042), front), smoothstep(-0.45, 0.75, back + (bump.a - 0.5) * 0.7));
    own = mix(own, vec3(0.52, 0.2, 0.1), saddle * (0.65 + 0.3 * bump.a));
    // Blood shows through along the back.
    float vessel = smoothstep(0.022, 0.006, abs(vAround - 0.5 + 0.004 * sin(vPlace.y * 60.0))) * (1.0 - 0.8 * saddle);
    own = mix(own, vec3(0.16, 0.006, 0.012), 0.7 * vessel);
    own *= 0.75 + 0.5 * bump.a;
    own = mix(own, vec3(0.13, 0.105, 0.095) * (0.6 + 0.8 * bump.a), 0.85 * vEaten);
    // Real earthworms have a faint blue-green sheen from the fine grain of their skin.
    glow = hueColour(0.5 + 0.35 * (1.0 - facing) + 0.05 * bump.a, 0.7, 0.45) * 0.075 * pow(1.0 - facing, 1.6) * open * smoothstep(-0.2, 0.7, back) * (1.0 - vEaten);
    rough = 0.4;
    film = 1.3;
    through = 0.5 * (1.0 - 0.6 * vEaten);`,
  uniforms: { uRelief: { value: SLIMY } },
});

export const skinMesh: THREE.Mesh = prey.dress(skinShape, skin, scene, SAG);
skinMesh.visible = false;
