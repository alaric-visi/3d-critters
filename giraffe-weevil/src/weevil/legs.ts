/** Legs: closed, jointed segments with clubbed thighs, spurs, bristles, padded feet and hooked claws. Posed by `behaviour.ts`. */
import * as THREE from 'three';
import { Part, aim, ball, capped, group, reshape, rod, rodX, sweep } from '../geometry';
import { addHair, type Hair } from '../hair';
import { SIDES, TAU, V3, bell, makeRng } from '../utils';
import { CLAW, INK, INK_2, JOINT, PAD, SETA, body, pittedShell, shell } from './rig';

const { rnd, rr } = makeRng(7753);

/** Measurements for one pair of legs, in body space for the right-hand side. */
interface LegPlan {
  hip: THREE.Vector3;
  /** Where the thigh starts. */
  socket: THREE.Vector3;
  thigh: number;
  shin: number;
  foot: number;
  /** Where the foot rests. */
  home: THREE.Vector3;
}
export const LEG_PLANS: LegPlan[] = [
  { hip: V3(0.1, -0.08, 0.24), socket: V3(0.15, -0.12, 0.26), thigh: 0.3, shin: 0.3, foot: 0.16, home: V3(0.4, 0, 0.52) },
  { hip: V3(0.14, -0.08, -0.08), socket: V3(0.2, -0.12, -0.1), thigh: 0.32, shin: 0.32, foot: 0.17, home: V3(0.5, 0, -0.08) },
  { hip: V3(0.16, -0.06, -0.36), socket: V3(0.22, -0.1, -0.4), thigh: 0.34, shin: 0.36, foot: 0.18, home: V3(0.46, 0, -0.68) },
];

/* ---------- segments: each runs along +X, with its underside towards -Y ---------- */

/** Fine hairs along a limb, leaning towards the foot. */
const limbHair = (count: number, length: number, radius: (t: number) => number, underneath = 0): Hair[] =>
  Array.from({ length: count }, () => {
    const t = rr(0.06, 0.96);
    const a = rnd() * TAU;
    const out = V3(0, Math.cos(a) - underneath, Math.sin(a)).normalize();
    return { root: out.clone().multiplyScalar(radius(t) * 0.95).setX(t * length), dir: out.setX(1.3), length: rr(0.008, 0.02), radius: 0.0009 };
  });

const spike = (from: THREE.Vector3, bend: THREE.Vector3, to: THREE.Vector3, radius: number) =>
  sweep(new THREE.QuadraticBezierCurve3(from, bend, to), (t) => radius * (1 - t ** 1.5), { rings: 10, sides: 9 });

function addThigh({ thigh }: LegPlan) {
  const femur = group(body);
  const radius = (t: number) => 0.0155 + 0.029 * bell(t - 0.68, 0.2);
  new Part({ ...INK, relief: 0.7 })
    .add(ball(0.021, 0.021, 0.021, 12, 18), JOINT)
    .add(rodX(thigh, capped(radius, 0.04), { rings: 60, sides: 32, section: (a) => 1 + 0.03 * Math.cos(a * 2) }), ({ x }) => {
      const t = x / thigh;
      return { hue: INK.hue + 0.1 * t, light: 0.22 + 0.1 * bell(t - 0.68, 0.2), open: 1 - 0.4 * bell(t - 0.97, 0.03) };
    })
    // The tooth under the club, which the shin closes against.
    .add(spike(V3(thigh * 0.7, -0.034, 0), V3(thigh * 0.74, -0.05, 0), V3(thigh * 0.81, -0.058, 0), 0.0105), { light: 0.14 })
    .add(ball(0.0215, 0.0215, 0.019, 14, 20), JOINT, V3(thigh, 0, 0))
    .build(femur, pittedShell);
  addHair(femur, limbHair(80, thigh, radius), SETA);
  return femur;
}

function addShin({ shin }: LegPlan) {
  const tibia = group(body);
  const radius = (t: number) => 0.0125 + 0.003 * t + 0.0065 * bell(t - 0.97, 0.07);
  const bow = (x: number) => 0.01 * Math.sin((Math.PI * x) / shin);
  const part = new Part({ ...INK_2, relief: 0.6 });
  const shaft = rodX(shin, capped(radius, 0.03), { rings: 60, sides: 30, section: (a) => 1 + 0.06 * Math.cos(a * 6) });
  part.add(reshape(shaft, (p) => p.setY(p.y + bow(p.x))), ({ x }) => ({ hue: INK_2.hue + 0.1 * (x / shin) }));
  // A comb of teeth along the inside, a hook at the ankle and a spur beside it.
  for (let k = 0; k < 9; k++) {
    const x = shin * (0.3 + k * 0.07);
    part.add(spike(V3(x, bow(x) - 0.011, 0), V3(x + 0.003, bow(x) - 0.018, 0), V3(x + 0.009, bow(x) - 0.023, 0), 0.0034), CLAW);
  }
  part.add(spike(V3(shin * 0.96, -0.008, 0), V3(shin + 0.012, -0.028, 0), V3(shin + 0.002, -0.046, 0), 0.0085), CLAW);
  part.add(spike(V3(shin * 0.96, -0.006, 0.012), V3(shin + 0.006, -0.014, 0.018), V3(shin + 0.012, -0.024, 0.02), 0.0042), CLAW);
  part.build(tibia, shell);
  addHair(tibia, [...limbHair(70, shin, radius), ...limbHair(60, shin, radius, 1.6)], SETA);
  return tibia;
}

function addFoot({ foot }: LegPlan) {
  const tarsus = group(body);
  const part = new Part({ ...INK_2, relief: 0.4 });
  const pads: Hair[] = [];
  /** Sags so that the toes meet the leaf flat. */
  const sole = (x: number) => V3(x, -0.16 * foot * Math.sin((Math.PI * x) / foot), 0);
  let x = 0;
  [0.3, 0.22, 0.24, 0.24].forEach((share, k) => {
    const length = foot * share;
    const from = sole(x);
    const place = aim(from, sole(x + length).sub(from));
    const wide = [0.0125, 0.0135, 0.018, 0.0085][k];
    // Broad, heart-shaped joints, then a slender one that carries the claws.
    const radius = capped((t) => wide * (k === 3 ? 0.65 + 0.4 * t : 0.5 + 0.5 * Math.sin(t * 2.2)), 0.12, 0.2);
    const joint = rod(length * 1.1, radius, { rings: 18, sides: 20 }).scale(1, 0.62, 1);
    part.add(joint, { hue: INK_2.hue + 0.05 * k }, place);
    if (k < 3) {
      SIDES.forEach((s) => part.add(ball(wide * 0.5, 0.0045, length * 0.42, 8, 14).translate(s * wide * 0.42, -wide * 0.5, length * 0.58), PAD, place));
      for (let i = 0; i < 26; i++)
        pads.push({
          root: V3(rr(-0.9, 0.9) * wide, -wide * 0.45, rr(0.15, 1) * length).applyMatrix4(place),
          dir: V3(rr(-0.4, 0.4), -1, 0.7).transformDirection(place),
          length: rr(0.006, 0.011),
          radius: 0.0009,
        });
    }
    x += length;
  });
  SIDES.forEach((s) => part.add(spike(V3(foot - 0.003, 0, s * 0.003), V3(foot + 0.017, 0.007, s * 0.013), V3(foot + 0.02, -0.013, s * 0.016), 0.0042), CLAW));
  part.build(tarsus, shell);
  const bristles = limbHair(24, foot, () => 0.01).map((hair) => ({ ...hair, root: hair.root.add(V3(0, sole(hair.root.x).y, 0)) }));
  addHair(tarsus, [...pads, ...bristles], SETA);
  return tarsus;
}

/* ---------- assembled legs ---------- */

/** Where a front foot starts and ends its pull, as an angle over the roll from the top towards the weevil. */
export const PULL = { from: -0.6, to: 0.95 };

function addLeg(plan: LegPlan, pair: number, side: number) {
  return {
    plan,
    side,
    /** Front legs grip and haul the leaf while it is being rolled. */
    front: pair === 0,
    /** Alternating tripods: only one group steps at a time. */
    tripod: (pair % 2 === 0) === side < 0 ? 0 : 1,
    socket: plan.socket.clone().setX(side * plan.socket.x),
    home: plan.home.clone().setX(side * plan.home.x),
    femur: addThigh(plan),
    tibia: addShin(plan),
    tarsus: addFoot(plan),
    /** Where the foot is planted, in the world. */
    toe: V3(),
    lift: V3(),
    target: V3(),
    /** Progress through a step, or null while planted. */
    step: null as number | null,
    /** 0 = walking foot, 1 = holding the roll. */
    grip: 0,
    /** Angle of the foot over the roll, and where the current reach back began. */
    angle: PULL.from,
    reachFrom: 0,
    /** Progress reaching back over the roll, or null while pulling. */
    reach: null as number | null,
  };
}
export type Leg = ReturnType<typeof addLeg>;
export const legs = LEG_PLANS.flatMap((plan, pair) => SIDES.map((side) => addLeg(plan, pair, side)));
