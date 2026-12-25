/** Six legs: ridged thigh and spiny shin, a foot of five links, soft pads and hooked claws. */
import * as THREE from 'three';
import { dim, shell } from '../finish';
import { Part, aim, ball, capped, group, mesh, rodX, sweep } from '../geometry';
import { addHair, type Hair } from '../hair';
import { SIDES, TAU, V3, bell, lerp, makeRng, mirrored, ramp } from '../utils';
import { BRISTLE, COLOURS, body, chitin } from './rig';

const { rnd, rr } = makeRng(5566);

interface LegPlan {
  /** Where the coxa meets the body, where the thigh hinges on it, and where the foot rests, all on the right side. */
  root: THREE.Vector3;
  hip: THREE.Vector3;
  foot: THREE.Vector3;
  femur: number;
  tibia: number;
  tarsus: number;
  /** Spines in each of the five rows on the shin, and their size. */
  spines: number;
  spineSize: number;
  hue: number;
}
/** Front, middle, hind. */
export const LEG_PLANS: LegPlan[] = [
  { root: V3(0.12, -0.15, 0.72), hip: V3(0.3, -0.26, 0.98), foot: V3(1.28, 0, 2.05), femur: 0.6, tibia: 0.66, tarsus: 0.42, spines: 3, spineSize: 0.8, hue: 0.02 },
  { root: V3(0.2, -0.16, 0.3), hip: V3(0.44, -0.25, 0.2), foot: V3(2.12, 0, 0.35), femur: 0.74, tibia: 0.84, tarsus: 0.5, spines: 4, spineSize: 1, hue: 0.4 },
  { root: V3(0.2, -0.15, -0.1), hip: V3(0.47, -0.22, -0.44), foot: V3(1.88, 0, -2.2), femur: 0.92, tibia: 1.12, tarsus: 0.6, spines: 5, spineSize: 1.25, hue: 0.74 },
];
export const legColour = (plan: LegPlan, turn: number, light: number, natural: number) => shell(plan.hue + turn, light, natural);

/** A slightly bowed spine standing in a raised socket. */
function addSpine(part: Part, at: THREE.Vector3, dir: THREE.Vector3, length: number, thick: number) {
  const place = aim(at, dir);
  const bow = new THREE.QuadraticBezierCurve3(V3(), V3(0, length * 0.07, length * 0.5), V3(0, 0, length));
  part.add(sweep(bow, capped((t) => thick * (1 - 0.92 * t), 0.02, 0.03), { rings: 7, sides: 7 }), ({ z }) => ({ ...dim(COLOURS.spine, 1 + 1.4 * ramp(0.4, 1, z / length)), rough: 0.25, coat: 0.9, relief: 0.2 }), place);
  part.add(ball(thick * 1.4, thick * 1.4, thick, 6, 9), { ...COLOURS.spine, rough: 0.4 }, place);
}

/** Short bristles lying back along a limb that runs along +X. */
const bristles = (length: number, radius: (t: number) => number, count: number, reach: readonly [number, number], colour: Hair['colour']) =>
  Array.from({ length: count }, (): Hair => {
    const t = rr(0.03, 0.98);
    const a = rnd() * TAU;
    const out = V3(0, Math.cos(a), Math.sin(a));
    return {
      root: out.clone().multiplyScalar(radius(t) * 0.94).setX(t * length),
      out,
      dir: out.clone().multiplyScalar(rr(0.45, 0.9)).setX(1),
      length: rr(...reach),
      radius: 0.0013,
      colour,
    };
  });

function buildFemur(plan: LegPlan) {
  const { femur: length, spineSize } = plan;
  const radius = (t: number) => 0.066 * Math.sin(Math.PI * (0.1 + 0.82 * t)) ** 0.55 * (1 - 0.3 * t) + 0.01;
  const colour = legColour(plan, 0, 0.46, 0x7d3e1d);
  const part = new Part({ rough: 0.3, coat: 0.85, relief: 0.85 });
  part.add(
    // Flattened, with a groove underneath for the shin to fold into.
    rodX(length, capped(radius, 0.05, 0.04), { rings: 34, sides: 22, section: (a) => (1 - 0.2 * Math.abs(Math.cos(a))) * (1 - 0.12 * bell(Math.sin(a) - 1, 0.12)) }),
    ({ x, y }) => ({ ...dim(colour, (1 - 0.5 * ramp(0.85, 1, x / length)) * (1 - 0.35 * ramp(0.12, 0, x / length))), open: 0.75 + 0.25 * ramp(-0.05, 0.02, y) }),
  );
  part.add(ball(0.038, 0.04, 0.034, 14, 18), { ...dim(colour, 0.55) }, V3(length, 0, 0));
  for (let i = 0; i < 6; i++)
    SIDES.forEach((s) => {
      const t = 0.3 + 0.11 * i;
      addSpine(part, V3(t * length, -radius(t) * 0.85, s * 0.024), V3(0.75, -0.55, s * 0.4), (0.042 + (i === 5 ? 0.035 : 0)) * spineSize, 0.0068);
    });
  return { shape: part.geometry(), hairs: bristles(length, (t) => radius(t) * 0.84, 520, [0.014, 0.034], dim(colour, 0.8)) };
}

/** Angles round the shin of its rows of spines. */
const ROWS = [-2.3, -1.35, -0.35, 0.7, 1.75];
function buildTibia(plan: LegPlan) {
  const { tibia: length, spines, spineSize } = plan;
  const radius = (t: number) => 0.041 * (1 - 0.34 * t) + 0.004 + 0.013 * bell(t - 0.985, 0.05);
  const colour = legColour(plan, 0.05, 0.46, 0x713518);
  const part = new Part({ rough: 0.3, coat: 0.85, relief: 0.85 });
  part.add(
    // Fluted between the rows of spines.
    rodX(length, capped(radius, 0.03, 0.02), { rings: 44, sides: 30, section: (a) => 1 + 0.055 * Math.cos(5 * a) }),
    ({ x }) => dim(colour, (1 - 0.45 * ramp(0.9, 1, x / length)) * (1 - 0.4 * ramp(0.08, 0, x / length))),
  );
  part.add(ball(0.03, 0.031, 0.029, 12, 16), dim(colour, 0.55), V3(length, 0, 0));
  ROWS.forEach((a, row) => {
    const out = V3(0, Math.cos(a), Math.sin(a));
    for (let k = 0; k < spines; k++) {
      const t = 0.13 + ((k + ((row * 0.37) % 1)) * 0.8) / spines;
      addSpine(part, out.clone().multiplyScalar(radius(t) * 0.92).setX(t * length), out.clone().multiplyScalar(0.62).setX(0.8), (0.075 + 0.08 * t) * spineSize * rr(0.85, 1.15), 0.0084);
    }
  });
  // Crown of spurs above the ankle.
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU;
    const out = V3(0, Math.cos(a), Math.sin(a));
    addSpine(part, out.clone().multiplyScalar(0.036).setX(length * 0.97), out.clone().multiplyScalar(0.45).setX(0.9), 0.095 * spineSize * rr(0.85, 1.15), 0.009);
  }
  return { shape: part.geometry(), hairs: bristles(length, radius, 620, [0.016, 0.038], dim(colour, 0.8)) };
}

/** Share of the foot taken by each of its five links. */
const LINKS = [0.36, 0.19, 0.15, 0.12, 0.18];
/** How steeply a planted foot reaches forward and down, in radians. */
const FOOT_SLOPE = 0.45;
function buildTarsus(plan: LegPlan) {
  const { tarsus: length, spineSize } = plan;
  const colour = legColour(plan, 0.08, 0.5, 0x83451f);
  const part = new Part({ rough: 0.34, coat: 0.7, relief: 0.5 });
  /** A point resting on the floor, `back` short of the toes. */
  const onFloor = (back: number, lift: number) =>
    V3(length - back * Math.cos(FOOT_SLOPE) - lift * Math.sin(FOOT_SLOPE), -back * Math.sin(FOOT_SLOPE) + lift * Math.cos(FOOT_SLOPE), 0);
  // Steps down from the ankle, then lies along the floor.
  const line = new THREE.CatmullRomCurve3([V3(), V3(length * 0.2, -length * 0.1, 0), onFloor(length * 0.56, 0.032), onFloor(length * 0.3, 0.024), onFloor(0.02, 0.026)]);
  const width = (k: number) => 0.0235 - k * 0.0024;
  const down = V3(Math.sin(FOOT_SLOPE), -Math.cos(FOOT_SLOPE), 0);
  LINKS.reduce((start, share, k) => {
    const end = start + share;
    const link = new THREE.CatmullRomCurve3([0, 0.33, 0.67, 1].map((q) => line.getPointAt(Math.min(1, lerp(start, end, q)))));
    // Each link flares at its end and cups the next.
    part.add(sweep(link, capped((t) => width(k) * (0.66 + 0.42 * t), 0.08, 0.1), { rings: 14, sides: 14 }), dim(colour, 1 - 0.06 * k));
    const heel = line.getPointAt(end - share * 0.14);
    if (k < 4) part.add(ball(0.019 * (1 - 0.1 * k), 0.012, 0.015, 8, 12), { ...COLOURS.pad, rough: 0.6, coat: 0.1 }, heel.clone().addScaledVector(down, width(k) * 0.75));
    SIDES.forEach((s) => addSpine(part, heel.clone().setZ(s * width(k) * 0.8), V3(0.9, -0.55, s * 0.5), 0.03 * spineSize, 0.0035));
    return end;
  }, 0);
  const toes = line.getPointAt(1);
  SIDES.forEach((s) => {
    const claw = new THREE.CatmullRomCurve3([V3(-0.012, 0, s * 0.006), V3(0.022, 0.014, s * 0.022), V3(0.05, 0.002, s * 0.034), V3(0.058, -0.024, s * 0.036)].map((p) => p.add(toes)));
    part.add(sweep(claw, capped((t) => 0.0088 * (1 - 0.86 * t), 0.04, 0.05), { rings: 16, sides: 9 }), ({ x }) => ({ ...dim(COLOURS.claw, 1 + 2 * ramp(0.02, 0.06, x - toes.x)), rough: 0.2, coat: 1, relief: 0 }));
  });
  part.add(ball(0.016, 0.01, 0.014, 10, 14), { ...dim(COLOURS.pad, 0.6), rough: 0.55, coat: 0.2, relief: 0.3 }, toes.clone().add(V3(0.014, -0.006, 0)));
  const hairs = Array.from({ length: 260 }, (): Hair => {
    const t = rnd();
    const a = rnd() * TAU;
    const out = V3(0, Math.cos(a), Math.sin(a));
    const thick = width(t * 4) * 0.9;
    return { root: line.getPointAt(t).addScaledVector(out, thick), out, dir: out.clone().add(line.getTangentAt(t)), length: rr(0.012, 0.028), radius: 0.0012, colour: dim(colour, 0.85) };
  });
  return { shape: part.geometry(), hairs };
}

/** Pieces are grown once per pair of legs, then mirrored front to back for the left side. */
function addPair(plan: LegPlan, build: (plan: LegPlan) => { shape: THREE.BufferGeometry; hairs: Hair[] }) {
  const { shape, hairs } = build(plan);
  const joints = SIDES.map(() => group(body));
  const mounts = joints.map((joint, side) => {
    const mount = group(joint);
    mount.scale.z = SIDES[side];
    mesh(shape, chitin, mount);
    return mount;
  });
  addHair(mounts, hairs, BRISTLE);
  return joints;
}

/** Left then right, front to back. */
export const legs = LEG_PLANS.flatMap((plan, pair) => {
  const [femurs, tibias, tarsi] = [buildFemur, buildTibia, buildTarsus].map((build) => addPair(plan, build));
  return SIDES.map((s, side) => {
    const home = mirrored(s, plan.foot);
    return {
      plan,
      fem: femurs[side],
      tib: tibias[side],
      tar: tarsi[side],
      hip: mirrored(s, plan.hip),
      /** Where the foot rests, where it is, where its step began and where it will end. */
      home,
      toe: home.clone(),
      lift: home.clone(),
      target: home.clone(),
      /** Alternate legs step half a stride apart. */
      phase: (pair === 1) === (s < 0) ? 0.5 : 0,
      swinging: false,
    };
  });
});
