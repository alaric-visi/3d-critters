/** Legs: closed, jointed segments with spines, bristles, claws and pads. Posed by `behaviour.ts`. */
import * as THREE from 'three';
import { Part, aim, ball, capped, group, orient, rodX, rod } from '../geometry';
import { addHair, type Hair } from '../hair';
import { STEM_R, stemY } from '../stem';
import { SIDES, TAU, UP, V3, bell, makeRng } from '../utils';
import { body, shell } from './rig';

const { rnd, rr } = makeRng(7753);

/** Measurements for one pair of legs, in body space for the right-hand side. */
interface LegPlan {
  hip: THREE.Vector3;
  /** Where the thigh starts. */
  socket: THREE.Vector3;
  thigh: number;
  shin: number;
  foot: number;
  /** Resting angle around the stem, and position along it. */
  around: number;
  along: number;
  /** Direction the knee points. */
  knee: THREE.Vector3;
  hue: number;
  spineRows: number[];
  spinesPerRow: number;
}
const PLANS: LegPlan[] = [
  { hip: V3(0.12, -0.18, 0.46), socket: V3(0.2, -0.24, 0.5), thigh: 0.32, shin: 0.34, foot: 0.15, around: 0.95, along: 0.86, knee: V3(0.5, 1, 0.1), hue: 0.16, spineRows: [-1.6, -0.9], spinesPerRow: 7 },
  { hip: V3(0.16, -0.2, 0.18), socket: V3(0.25, -0.26, 0.16), thigh: 0.34, shin: 0.38, foot: 0.16, around: 1.1, along: 0.2, knee: V3(0.5, 1, 0), hue: 0.14, spineRows: [-1.6, -0.9], spinesPerRow: 7 },
  { hip: V3(0.17, -0.2, -0.06), socket: V3(0.26, -0.25, -0.12), thigh: 0.4, shin: 0.56, foot: 0.19, around: 1.05, along: -0.48, knee: V3(0.3, 0.7, -1), hue: 0.12, spineRows: [-1.9, -1.2, -0.5], spinesPerRow: 11 },
];

export interface Leg {
  plan: LegPlan;
  socket: THREE.Vector3;
  knee: THREE.Vector3;
  femur: THREE.Group;
  tibia: THREE.Group;
  tarsus: THREE.Group;
  home: THREE.Vector3;
  toe: THREE.Vector3;
  lift: THREE.Vector3;
  target: THREE.Vector3;
  swinging: boolean;
  /** Offset within the walking cycle, 0..1. */
  phase: number;
}

const CLAW = { hue: 0.02, light: 0.07, iri: 0.15, rough: 0.25, metal: 0.4, relief: 0 };
const JOINT = { hue: 0.1, light: 0.27, rough: 0.3 };

/** Fine hairs along a limb of a given radius, leaning towards the foot. */
const limbHair = (count: number, length: number, radius: number): Hair[] =>
  Array.from({ length: count }, () => {
    const a = rnd() * TAU;
    return { root: V3(rr(0.06, 0.94) * length, Math.cos(a) * radius, Math.sin(a) * radius), dir: V3(0.9, Math.cos(a), Math.sin(a)), length: rr(0.018, 0.046), radius: 0.0013 };
  });

function addHip(hip: THREE.Vector3, socket: THREE.Vector3, hue: number) {
  const coxa = group(body);
  orient(coxa, hip, socket, UP);
  const length = hip.distanceTo(socket) + 0.05;
  new Part({ hue: hue - 0.04, light: 0.32, rough: 0.38 })
    .add(rodX(length, capped((t) => 0.066 * (1 - 0.35 * t), 0.25, 0.3), { rings: 20, sides: 24 }), {}, V3(-0.01, 0, 0))
    .build(coxa, shell);
}

function addFemur({ thigh, hue }: LegPlan) {
  const femur = group(body);
  const radius = capped((t) => 0.04 * Math.sin(Math.PI * (0.1 + 0.8 * t)) ** 0.5 * (1 - 0.25 * t) + 0.01, 0.06, 0.04);
  new Part({ hue, light: 0.5, rough: 0.36 })
    // Shallow keels give the thigh a squared-off section.
    .add(rodX(thigh, radius, { rings: 40, sides: 28, section: (a) => 1 + 0.05 * Math.cos(a * 4) }).scale(1, 1, 0.82), (p) => ({ hue: hue + 0.12 * (p.x / thigh) ** 2, light: 0.5 - 0.2 * bell(p.x - thigh * 0.96, 0.02) }))
    .add(ball(0.029, 0.029, 0.026), JOINT, V3(thigh, 0, 0))
    .build(femur, shell);
  addHair(femur, limbHair(70, thigh, 0.033), { hue: 0.2 });
  return femur;
}

function addTibia({ shin, hue, spineRows, spinesPerRow }: LegPlan) {
  const tibia = group(body);
  const part = new Part({ hue, light: 0.5, rough: 0.36 });
  const radius = capped((t) => 0.026 * (1 - 0.3 * t) + 0.006 + 0.007 * bell(t - 0.98, 0.06), 0.03);
  part.add(rodX(shin, radius, { rings: 44, sides: 24, section: (a) => 1 + 0.1 * Math.cos(a * 3) }), (p) => ({ hue: hue + 0.05 + 0.1 * (p.x / shin), light: 0.5 }));
  const spine = (at: THREE.Vector3, dir: THREE.Vector3, length: number) => {
    part.add(rod(0.012, (t) => 0.0095 * (1 - 0.5 * t), { rings: 2, sides: 8 }), JOINT, aim(at, dir));
    part.add(rod(length, (t) => 0.0062 * (1 - t ** 1.4), { rings: 8, sides: 8 }), CLAW, aim(at, dir));
  };
  const length = spinesPerRow > 8 ? 0.062 : 0.042;
  spineRows.forEach((a) => {
    const out = V3(0, Math.cos(a), Math.sin(a));
    for (let k = 0; k < spinesPerRow; k++) spine(V3(shin * (0.14 + (k * 0.8) / spinesPerRow), 0, 0).addScaledVector(out, 0.022), V3(0.7).add(out), length * rr(0.85, 1.15));
  });
  // A comb of stout spurs at the ankle.
  [-0.9, -0.35, 0.35, 0.9].forEach((z) => spine(V3(shin * 0.97, -0.012, z * 0.02), V3(1, -0.4, z * 0.6), 0.046));
  part.build(tibia, shell);
  addHair(tibia, limbHair(90, shin, 0.02), { hue: 0.2 });
  return tibia;
}

function addTarsus({ foot, hue }: LegPlan) {
  const tarsus = group(body);
  const part = new Part({ hue, light: 0.5, rough: 0.36 });
  let x = 0;
  [0.42, 0.24, 0.34].forEach((share, k) => {
    const length = foot * share;
    const radius = capped((t) => 0.0165 * (1 - k * 0.1) * (0.72 + 0.4 * t), 0.18, 0.12);
    part.add(rodX(length * 1.06, radius, { rings: 14, sides: 16 }), k === 1 ? JOINT : {}, V3(x, 0, 0));
    part.add(ball(length * 0.42, 0.008, 0.013, 8, 12), { hue: -0.1, light: 0.55, rough: 0.6, metal: 0.1 }, V3(x + length * 0.5, -0.0135, 0));
    x += length;
  });
  SIDES.forEach((s) => {
    const claw = new THREE.QuadraticBezierCurve3(V3(x, 0, s * 0.006), V3(x + 0.03, 0.006, s * 0.02), V3(x + 0.036, -0.024, s * 0.025));
    const steps = 5;
    for (let i = 0; i < steps; i++) {
      const from = claw.getPoint(i / steps);
      const to = claw.getPoint((i + 1) / steps);
      const r = 0.0062 * (1 - i / steps);
      part.add(rod(from.distanceTo(to) * 1.05, (t) => r * (1 - t / (steps - i)), { rings: 1, sides: 7 }), CLAW, aim(from, to.sub(from)));
    }
  });
  part.add(ball(0.013, 0.007, 0.011, 8, 12), { hue: -0.1, light: 0.6, rough: 0.5, metal: 0.1 }, V3(x + 0.012, -0.006, 0));
  part.build(tarsus, shell);
  addHair(tarsus, limbHair(34, foot, 0.012), { hue: 0.2 });
  return tarsus;
}

function addLeg(plan: LegPlan, pair: number, side: number): Leg {
  const mirror = (v: THREE.Vector3) => V3(side * v.x, v.y, v.z);
  const socket = mirror(plan.socket);
  addHip(mirror(plan.hip), socket, plan.hue);
  const home = V3(side * STEM_R * Math.sin(plan.around), 0, plan.along);
  home.y = stemY(home.x);
  return {
    plan,
    socket,
    knee: mirror(plan.knee),
    femur: addFemur(plan),
    tibia: addTibia(plan),
    tarsus: addTarsus(plan),
    home,
    toe: home.clone(),
    lift: V3(),
    target: V3(),
    swinging: false,
    // Alternating tripods: three feet always stay down.
    phase: (pair % 2 === 0) === side < 0 ? 0 : 0.5,
  };
}
export const legs = PLANS.flatMap((plan, pair) => SIDES.map((side) => addLeg(plan, pair, side)));
