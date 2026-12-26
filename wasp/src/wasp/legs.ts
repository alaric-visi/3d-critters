/** Legs, and the ball of pulp they turn. Each part is modelled along +x from its joint, with +y towards the knee's outer side. */
import * as THREE from 'three';
import { ball, hair, sweep, taper, wrapped } from '../geometry';
import { fbm } from '../noise';
import { TAU, V3, bell, blend, lerp, makeRng, ramp } from '../utils';
import { LEGS, type LegPlan } from './anatomy';
import { TONE, fuzz, part, type Look } from './look';
import { BONE, rigid } from './rig';

const { rnd, rr } = makeRng(1759);

const limb = (length: number, radius: (t: number) => number, deep = 1, sides = 16, rings = 22) =>
  wrapped(sides, rings, (u, v) => {
    // Closed at both ends, with rings gathered there.
    const t = 0.5 - 0.5 * Math.cos(Math.PI * v);
    const r = radius(t) * Math.sqrt(Math.max(0, 1 - Math.abs(2 * t - 1) ** 12));
    return V3(t * length, Math.cos(u * TAU) * r * deep, -Math.sin(u * TAU) * r);
  });

/** Spines along the underside. */
const spines = (length: number, radius: number, count: number) =>
  Array.from({ length: count }, (_, i) => {
    const across = i % 2 ? 1 : -1;
    return hair(V3(length * lerp(0.25, 0.94, i / Math.max(1, count - 1)), -radius * 0.7, across * radius * 0.6), V3(0.7, -0.7, across * 0.45).normalize(), rr(0.022, 0.034), 0.0032);
  });

/** Four short toes, each flaring at its end, with two claws and a pad between them. */
function toes(length: number) {
  const joints = 4;
  const radius = (t: number) => {
    const within = Math.min(0.999, t * joints) % 1;
    return (0.0085 + 0.0055 * within ** 1.5) * (1 - 0.12 * t);
  };
  const claw = (across: number) =>
    sweep([V3(length - 0.012, 0.002, across * 0.004), V3(length + 0.012, 0.007, across * 0.014), V3(length + 0.028, -0.002, across * 0.022), V3(length + 0.031, -0.014, across * 0.022)], taper(0.0052, 0.0009), 12, 7);
  return { foot: limb(length, radius, 0.85, 12, 40), claws: [1, -1].map(claw), pad: ball(V3(0.012, 0.005, 0.0095), 8, 10).translate(length + 0.004, -0.004, 0) };
}

function leg(plan: LegPlan, index: number) {
  const { coxa, femur, tibia, heel, pair } = plan;
  const on = (name: Parameters<typeof BONE.leg>[1]) => rigid(BONE.leg(index, name));
  const stout = [0.92, 0.96, 1.08][pair];
  /** Black as far as `from`, then yellow. */
  const dipped = (from: number, more: Partial<Look> = {}) => (p: THREE.Vector3): Look => ({ tint: TONE.black, mark: { tint: TONE.yellow, inside: p.x - from + 0.35 * p.y }, gloss: 0.6, sheen: 0.7, grain: 0.5, ...more });
  const amber = (length: number) => (p: THREE.Vector3): Look => ({ tint: blend(TONE.yellow, TONE.orange, 0.25 + 0.65 * Math.max(ramp(0.6, 1, p.x / length), bell(p.x, 0.02))), gloss: 0.55, grain: 0.4 });
  const { foot, claws, pad } = toes(plan.toes);

  const [thigh, shin, ankle] = [
    part(limb(femur + 0.012, (t) => stout * (0.017 + 0.014 * Math.sin(Math.PI * Math.min(1, 0.08 + t * 1.05)) ** 0.9), 1.18), on('femur'), dipped(femur * [0.52, 0.5, 0.6][pair])),
    part(limb(tibia + 0.008, (t) => stout * (0.0135 + 0.0075 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.78))), 1.05), on('tibia'), amber(tibia)),
    part(limb(heel + 0.006, (t) => 0.0125 - 0.0022 * Math.sin(Math.PI * t), 0.95), on('heel'), amber(heel * 0.7)),
  ];
  const fluff = { long: [0.012, 0.028], comb: V3(0.9, 0, 0), radius: 0.0012 } as const;
  const spine: Look = { tint: TONE.brown, gloss: 0.7, grain: 0 };
  return [
    part(limb(coxa + 0.02, (t) => 0.05 - 0.022 * t + 0.004 * bell(t - 0.72, 0.05), 0.95), on('coxa'), dipped(-1, { mark: undefined })),
    part(ball(V3(0.023, 0.021, 0.021), 10, 14).translate(coxa, 0, 0), on('coxa'), { tint: TONE.black, gloss: 0.6, open: 0.8 }),
    thigh,
    shin,
    ankle,
    part(foot, on('toes'), (p) => ({ tint: blend(TONE.orange, TONE.brown, ramp(0, plan.toes, p.x)), gloss: 0.5, grain: 0.3 })),
    part(pad, on('toes'), { tint: TONE.skin, gloss: 0.3 }),
    ...claws.map((g) => part(g, on('toes'), { tint: TONE.jaw, gloss: 1, grain: 0 })),
    ...fuzz(thigh, on('femur'), { ...fluff, count: 90 }),
    ...fuzz(shin, on('tibia'), { ...fluff, count: 130 }),
    ...fuzz(ankle, on('heel'), { ...fluff, count: 60, long: [0.008, 0.018] }),
    ...spines(tibia, 0.018, 7).map((g) => part(g, on('tibia'), spine)),
    ...spines(heel, 0.011, 5).map((g) => part(g, on('heel'), spine)),
    // Spurs where the shin ends: one in front, two elsewhere.
    ...(pair ? [1, -1] : [1]).map((across) => part(hair(V3(tibia - 0.004, -0.012, across * 0.009), V3(0.85, -0.5, across * 0.3).normalize(), 0.055, 0.0045), on('tibia'), { tint: TONE.amber, gloss: 0.7, grain: 0 })),
  ];
}

/** A unit ball of chewed wood; its bone sets its size. */
function pulp() {
  const [lumps, strands] = [fbm(7, 6, 3, 71), fbm(26, 9, 2, 73)];
  const shape = ball(V3(1, 0.86, 0.95), 34, 44, (n) => {
    const [u, v] = [Math.atan2(n.z, n.x) / TAU, Math.asin(n.y) / Math.PI + 0.5];
    return 0.82 + 0.26 * lumps(u, v) + 0.12 * strands(u, v);
  });
  const ends = Array.from({ length: 40 }, () => {
    const n = V3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
    return hair(n.clone().multiplyScalar(0.8), n.add(V3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)).normalize(), rr(0.3, 0.6), 0.035);
  });
  return [part(shape, rigid(BONE.pulp), { tint: TONE.pulp, gloss: 0.15, grain: 1 }), ...ends.map((g) => part(g, rigid(BONE.pulp), { tint: TONE.pulp, gloss: 0.1, grain: 0 }))];
}

export const limbs = () => [...LEGS.flatMap(leg), ...pulp()];
