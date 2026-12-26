/** What shows through the skin: feeding apparatus, gut, ovary, nerves, muscles and storage cells, all one mesh. */
import * as THREE from 'three';
import { ball, merge, paint, pointed, sweep, taper } from '../geometry';
import { scene } from '../scene';
import { surface } from '../surface';
import { TAU, V3, clamp, lerp, makeRng, ramp, type Rgb } from '../utils';
import { BELLY, ROOF, girthAt } from './form';
import { uFullness, uPump, uSlosh, uTun } from './motion';
import { LEG_PLANS, STYLET_BONE, THROAT_Z, attach, bodyPull, legPull, skinned, type Pull } from './rig';

const { rnd, rr } = makeRng(7717);
type Vec3 = THREE.Vector3;

/** How a part moves by itself: drifting in the body fluid, squeezed along like a gut, or pumping. */
type Move = readonly [drift: number, gut: number, pump: number];
const STILL: Move = [0, 0, 0];
const DRIFTS: Move = [1, 0, 0];
const SQUEEZES: Move = [0, 1, 0];
const PUMPS: Move = [0, 0, 1];

const TONES = {
  glass: [0.42, 0.47, 0.5],
  throat: [0.34, 0.075, 0.06],
  gland: [0.33, 0.13, 0.19],
  gut: [0.2, 0.1, 0.035],
  egg: [0.5, 0.31, 0.16],
  nerve: [0.27, 0.23, 0.42],
  muscle: [0.42, 0.22, 0.17],
} satisfies Record<string, Rgb>;

const parts: THREE.BufferGeometry[] = [];
const alongBody = (p: Vec3): Pull => bodyPull(p.z);

function add(g: THREE.BufferGeometry, tone: Rgb, move: Move = STILL, pull: (p: Vec3) => Pull = alongBody) {
  const phase = rnd() * TAU;
  paint(g, 'aTone', 3, () => tone);
  paint(g, 'aMove', 4, () => [...move, phase]);
  parts.push(attach(g, pull));
}
const egg = (at: Vec3, radii: Vec3, rings = 10, sides = 14, swell?: (n: Vec3) => number) => ball(radii, rings, sides, swell).translate(at.x, at.y, at.z);
const lumpy = (amount: number, k: number) => (n: Vec3) => 1 + amount * Math.sin(n.x * k + k) * Math.sin(n.y * k + 1) * Math.sin(n.z * k + 2);

/** A place inside the body wall. `depth` is 0 in the middle and 1 at the skin; `a` runs from the animal's left over its back. */
const inside = (z: number, a: number, depth: number) => {
  const r = girthAt(z) * depth;
  const up = Math.sin(a);
  return V3(Math.cos(a) * r, up * r * (up > 0 ? ROOF : BELLY), z);
};

/* ---------- feeding ---------- */

add(sweep([V3(0, 0, 1.39), V3(0, 0, 1.2), V3(0, 0, 0.96)], () => 0.026, 12, 12), TONES.glass);
add(egg(V3(0, 0, THROAT_Z), V3(0.12, 0.115, 0.145), 18, 24), TONES.throat, PUMPS);
for (let k = 0; k < 3; k++)
  for (const z of [-0.055, 0.005, 0.065]) {
    const a = (k / 3) * TAU + 0.5;
    add(egg(V3(Math.cos(a) * 0.105, Math.sin(a) * 0.1, THROAT_Z + z), V3(0.024, 0.024, 0.026), 6, 8), TONES.glass, PUMPS);
  }
const withStylets = (): Pull => [[STYLET_BONE, 1]];
([1, -1] as const).forEach((s) => {
  add(sweep([V3(s * 0.085, -0.02, 0.98), V3(s * 0.07, -0.012, 1.12), V3(s * 0.03, 0, 1.36)], taper(0.013, 0.004), 14, 8), TONES.glass, STILL, withStylets);
  add(sweep([V3(s * 0.08, -0.02, 1.0), V3(s * 0.06, 0.01, 0.97), V3(s * 0.026, 0, 0.98)], () => 0.007, 6, 5), TONES.glass);
  add(egg(V3(s * 0.17, -0.02, 1.0), V3(0.055, 0.07, 0.15), 14, 16, lumpy(0.16, 5)), TONES.gland);
});

/* ---------- gut, ovary, kidneys ---------- */

add(sweep([V3(0, 0, 0.72), V3(0, 0, 0.6), V3(0, -0.01, 0.46)], () => 0.034, 8, 12), TONES.throat, PUMPS);
const gutWidth = (t: number) => pointed(0.25, 0.42)(t) * (1 + 0.1 * Math.sin(t * 34) + 0.06 * Math.sin(t * 61 + 1));
add(sweep([V3(0, -0.01, 0.52), V3(0.03, -0.04, 0.15), V3(-0.03, -0.03, -0.3), V3(0, 0, -0.82)], gutWidth, 96, 32), TONES.gut, SQUEEZES);
add(sweep([V3(0, 0, -0.76), V3(0.01, -0.03, -1.0), V3(0, -0.12, -1.3)], taper(0.07, 0.035), 14, 14), TONES.gut, SQUEEZES);
for (let i = 0; i < 9; i++) {
  const z = lerp(0.12, -0.7, i / 8);
  add(egg(V3(rr(-0.07, 0.07), 0.3 + 0.03 * Math.sin(i * 2), z), V3(0.085, 0.07, 0.075).multiplyScalar(rr(0.8, 1.15)), 12, 16), TONES.egg);
}
for (const x of [-0.13, 0, 0.13]) add(egg(V3(x, 0.09 - Math.abs(x) * 0.5, -0.92), V3(0.035, 0.035, 0.09), 8, 10), TONES.gland);

/* ---------- nerves ---------- */

const GANGLIA = LEG_PLANS.filter(({ side }) => side > 0).map(({ hip }) => hip.z + 0.03);
const cordY = (z: number) => -girthAt(z) * BELLY * 0.86;
GANGLIA.forEach((z) => add(egg(V3(0, cordY(z), z), V3(0.06, 0.025, 0.05), 8, 12), TONES.nerve));
([1, -1] as const).forEach((s) => {
  const cord = [0.98, 0.64, 0.35, 0.08, -0.2, -0.48, -0.8, -1.07].map((z, i) => V3(s * (i % 2 ? 0.028 : 0.055), cordY(z) + 0.01, z));
  add(sweep(cord, () => 0.008, 40, 5), TONES.nerve);
  add(egg(V3(s * 0.12, 0.17, 0.98), V3(0.085, 0.055, 0.1), 10, 14), TONES.nerve);
});

/* ---------- muscles ---------- */

const strand = (points: Vec3[], width: number, pull?: (p: Vec3) => Pull) => add(sweep(points, pointed(width, 0.25), 20, 5), TONES.muscle, STILL, pull);
/** Long ones under the skin, each running between folds. */
for (const a of [0.35, 0.95, 1.3, TAU / 2 - 1.3, TAU / 2 - 0.95, TAU / 2 - 0.35, -0.5, -1.1, 0.5 - TAU / 2, 1.1 - TAU / 2])
  for (const [from, to] of [[1.0, 0.38], [0.4, -0.2], [-0.18, -0.78], [-0.76, -1.25]])
    strand([0, 0.25, 0.5, 0.75, 1].map((t) => inside(lerp(from, to, t), a, 0.9 - 0.04 * Math.sin(Math.PI * t))), 0.006);
/** Fans that pull each leg in. */
LEG_PLANS.forEach(({ side, hip, foot }, leg) => {
  const axis = foot.clone().sub(hip);
  const pull = (p: Vec3) => {
    const t = p.clone().sub(hip).dot(axis) / axis.lengthSq();
    return legPull(p.z, leg, clamp(t, 0, 1), ramp(0.05, 0.42, t));
  };
  for (const [a, dz] of [[1.15, 0.16], [0.75, -0.14], [0.3, 0.05]])
    strand([inside(hip.z + dz, side > 0 ? a : Math.PI - a, 0.85), hip.clone().add(V3(0, 0.02, dz * 0.4)), hip.clone().addScaledVector(axis, 0.93)], 0.008, pull);
});

/* ---------- storage cells ---------- */

for (let i = 0; i < 190; i++) {
  const z = rr(-1.2, 0.72);
  const size = rr(0.014, 0.034);
  const pearly = rnd();
  add(
    egg(inside(z, rnd() * TAU, rr(0.62, 0.84)), V3(size, size * 0.9, size), 7, 10),
    [lerp(0.5, 0.36, pearly), lerp(0.27, 0.4, pearly), lerp(0.06, 0.28, pearly)],
    DRIFTS,
  );
}

/* ---------- drawing ---------- */

const organs = skinned(
  merge(parts),
  surface(
    {
      varyings: 'varying vec3 vRest, vTone; varying float vGut;',
      vertexHead: `attribute vec3 aTone; attribute vec4 aMove; uniform vec3 uSlosh; uniform float uPump, uTun;`,
      shape: `
        // Everything shrinks as the body dries.
        transformed.xy *= 1.0 - 0.42 * uTun;
        float beat = aMove.w;
        transformed += aMove.x * (1.0 - 0.6 * uTun) * (uSlosh + 0.03 * sin(uTime * vec3(0.5, 0.4, 0.6) + beat * vec3(1.0, 2.0, 3.0)));
        transformed += normal * aMove.y * (0.022 * sin(position.z * 11.0 + uTime * 1.7) - 0.05 * uTun);
        transformed += normal * aMove.z * 0.028 * uPump;`,
      vertex: 'vRest = position; vTone = aTone; vGut = aMove.y;',
      head: 'uniform float uFullness;',
      paint: `
        vec4 grain = texture2D(uRelief, vRest.zy * 2.3 + vRest.x);
        vec4 blotch = texture2D(uRelief, vRest.zx * 0.7 + 0.4 * vRest.y);
        own = vTone * (0.7 + 0.6 * grain.a);
        // Swallowed leaf: a green mash that darkens towards the tail.
        float mash = smoothstep(0.72 - 0.65 * uFullness, 0.95 - 0.45 * uFullness, blotch.a * 0.6 + grain.b * 0.4 + 0.12 * vRest.z);
        own = mix(own, mix(vec3(0.05, 0.13, 0.015), vec3(0.16, 0.36, 0.035), grain.a), vGut * mash);
        open = 0.7 + 0.3 * grain.b;
        glow = own * (0.35 + 0.4 * pow(1.0 - facing, 1.5));
        through = 0.5;
        rough = 0.35;`,
      uniforms: { uSlosh, uPump, uTun, uFullness },
      within: true,
    },
  ),
);
scene.add(organs);

/** Once the skin has closed over them there is nothing to see. */
export const showOrgans = () => (organs.visible = uTun.value < 0.7);
