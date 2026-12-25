/** Moves every joint of the scorpion to suit what it is doing. Everything follows its target with some weight. */
import * as THREE from 'three';
import { heightAt, uBody } from '../ground';
import { orient } from '../geometry';
import { cricket } from '../cricket';
import { BODY_Y, PALP, back, body, combs, jaws, palps, scorpion, tailJoints, tailRoot, venom, type Leg, type Palp } from '../scorpion';
import { Follower, PointFollower, V3, bell, clamp, lerp, mirrored, ramp, smooth } from '../utils';
import { feet, gait } from './gait';
import { LASTS, motion, type Mode } from './motion';
import { hurtPrey } from './prey';
import { bendKnee, curlTo } from './reach';

const UP = V3(0, 1, 0);

/* ---------- body ---------- */

const ride = { y: new Follower(heightAt(0, 0) + BODY_Y), pitch: new Follower(), roll: new Follower(), sway: new Follower(), rear: new Follower(), arch: new Follower(), bend: new Follower() };
/** How far the front rears up and the back arches, lifting the tail, in each mode. */
const STANCE: Partial<Record<Mode, { rear: number; arch: number }>> = {
  alert: { rear: 0.05, arch: 0.05 },
  stalk: { rear: 0.03, arch: 0.05 },
  lunge: { rear: -0.05, arch: 0.12 },
  lift: { rear: 0.05, arch: 0.3 },
  sting: { rear: 0.02, arch: 0.42 },
  eat: { rear: 0.03, arch: 0.05 },
};

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
/** The body rides on its feet: their heights lift and tilt it, and it leans over those that carry it. */
export function carryBody(dt: number, t: number) {
  // A foot in the air counts for the ground it left, not its own height.
  const height = (keep: (leg: Leg) => boolean) => mean(feet.filter(({ leg }) => keep(leg)).map(({ toe, lift, step }) => (step === null ? toe.y : lift.y)));
  const [front, rear] = [height((leg) => leg.pair < 2), height((leg) => leg.pair >= 2)];
  const [right, left] = [height((leg) => leg.s > 0), height((leg) => leg.s < 0)];
  scorpion.position.set(motion.x, ride.y.follow((front + rear) / 2 + BODY_Y, 2.4, dt), motion.z);
  scorpion.rotation.set(ride.pitch.follow(Math.atan2(rear - front, 1.5), 1.6, dt), motion.heading, ride.roll.follow(Math.atan2(right - left, 2.2), 1.6, dt), 'YXZ');
  uBody.value.set(motion.x, motion.z, Math.sin(motion.heading), Math.cos(motion.heading));

  const carrying = feet.reduce((sum, { leg, step }) => sum + (step === null ? leg.s : 0), 0) / 4;
  const sway = ride.sway.follow(carrying, 3, dt);
  const { rear: rearing, arch: arching } = STANCE[motion.mode] ?? { rear: 0, arch: 0 };
  const beat = gait.stride * Math.PI * 4;
  const breath = Math.sin(t * 1.5);
  body.position.set(0.022 * sway, 0.011 * gait.walking * Math.sin(beat) + 0.004 * breath, 0);
  body.rotation.set(-ride.rear.follow(rearing, 2.5, dt), 0.018 * gait.walking * Math.sin(beat / 2), -0.02 * sway);

  // The back trails round corners, and snakes a little from step to step.
  const arch = ride.arch.follow(arching, 2.2, dt) / back.length;
  const bend = ride.bend.follow(clamp(motion.turn, -1.6, 1.6), 1.6, dt);
  back.forEach((joint, i) => {
    joint.rotation.set(arch + 0.0035 * breath, -0.035 * bend + 0.012 * gait.walking * Math.sin(beat / 2 - i * 0.7), 0);
  });
}

/* ---------- legs ---------- */

const [toe, ankle, kneeA, kneeB, out, bendUp, line, lifted] = Array.from({ length: 8 }, () => V3());
/** Bend between knee and shin: more when the foot is close, nearly straight when it is far. */
const FOLD = { far: 0.22, near: 1.05 };
function poseLeg(leg: Leg, at: THREE.Vector3, step: number | null) {
  const { hip, plan } = leg;
  const { femur, patella, tibia, tarsus } = plan;
  body.worldToLocal(toe.copy(at));
  out.set(toe.x - hip.x, 0, toe.z - hip.z).normalize();
  // The foot stands steeply, and trails as it is lifted.
  const trail = step === null ? 0 : 0.5 * Math.sin(Math.PI * step);
  line.copy(out).multiplyScalar(-0.35 + trail).add(UP).normalize();
  ankle.copy(toe).addScaledVector(line, tarsus);
  bendUp.copy(UP).addScaledVector(out, 0.25);
  // Knee and shin act as one bent link, so the leg reduces to a single knee.
  const stretch = ankle.distanceTo(hip) / (femur + patella + tibia);
  const fold = lerp(FOLD.near, FOLD.far, ramp(0.45, 0.95, stretch));
  const link = Math.sqrt(patella ** 2 + tibia ** 2 + 2 * patella * tibia * Math.cos(fold));
  bendKnee(hip, ankle, femur, link, bendUp, kneeA);
  const lean = Math.asin(clamp((tibia * Math.sin(fold)) / link, -1, 1));
  line.subVectors(ankle, kneeA).normalize();
  lifted.copy(bendUp).addScaledVector(line, -bendUp.dot(line)).normalize();
  kneeB.copy(kneeA).addScaledVector(line, patella * Math.cos(lean)).addScaledVector(lifted, patella * Math.sin(lean));
  orient(leg.femur, hip, kneeA, bendUp);
  orient(leg.patella, kneeA, kneeB, bendUp);
  orient(leg.tibia, kneeB, ankle, bendUp);
  orient(leg.tarsus, ankle, toe, bendUp);
}
export const poseLegs = () => feet.forEach(({ leg, toe: at, step }) => poseLeg(leg, at, step));

/* ---------- pincers ---------- */

/** Where the wrist is, which way the hand points, and how far it is open, given for the right side. */
interface ArmPose {
  wrist: THREE.Vector3;
  point: THREE.Vector3;
  open: number;
  /** How fast it gets there. */
  pace: number;
}
type ArmPlan = (s: number, t: number) => ArmPose;

/** From the wrist to the middle of the grip. */
const GRIP = 0.76;
/** Closed as far as a cricket allows. */
const PINCH = 0.17;
const [end, other] = [V3(), V3()];
/** The end of the cricket nearest this hand, in the body's frame. */
function nearEnd(s: number) {
  const place = (z: number, into: THREE.Vector3) => body.worldToLocal(cricket.localToWorld(into.set(0, 0.01, z)));
  place(0.15, end);
  place(-0.15, other);
  return end.x * s > other.x * s ? end : other;
}
const holding =
  (open: (t: number, s: number) => number, pace: number): ArmPlan =>
  (s, t) => {
    const point = V3(-0.76, -0.14, 0.62).normalize();
    const at = mirrored(s, nearEnd(s));
    return { wrist: at.addScaledVector(point, -GRIP), point, open: open(t, s), pace };
  };

const resting: ArmPlan = (s, t) => ({
  wrist: V3(0.52 + 0.012 * Math.sin(t * 0.8 + s), 0.1 + 0.025 * Math.sin(t * 0.9 + s) + 0.02 * gait.walking * Math.sin(gait.stride * 6.28 + s), 1.72 + 0.03 * Math.sin(t * 0.7 + s * 2)),
  point: V3(-0.34, -0.1 + 0.04 * Math.sin(t * 0.6 + s), 1),
  open: 0.16 + 0.12 * ramp(0.5, 1, Math.sin(t * 0.8 + s * 2)),
  pace: 1.5,
});
/** Taps the ground ahead with its fingertips while tasting it. */
const feeling: ArmPlan = (s, t) => ({ ...resting(s, t), wrist: V3(0.5, 0.05 + 0.05 * Math.sin(t * 1.9 + s * 1.4), 1.72 + 0.06 * Math.sin(t * 1.3 + s)), point: V3(-0.3, -0.24 + 0.05 * Math.sin(t * 1.9 + s * 1.4), 1) });
const raised: ArmPlan = (s, t) => ({ wrist: V3(0.68, 0.3 + 0.012 * Math.sin(t * 2.3 + s), 1.68), point: V3(-0.2, 0.1, 1), open: 0.62, pace: 2.4 });
/** Flings the arms wide, then snaps them shut round the prey. */
const snapping = holding(() => (motion.clock > LASTS.lunge * 0.74 ? PINCH : 0.75), 11);
const grabbing: ArmPlan = (s, t) => (motion.clock < LASTS.lunge * 0.2 ? { ...raised(s, t), wrist: V3(0.78, 0.3, 1.5), pace: 7 } : snapping(s, t));

const ARMS: Record<Mode, ArmPlan> = {
  wander: (s, t) => (motion.tasting ? feeling : resting)(s, t),
  alert: raised,
  stalk: raised,
  lunge: grabbing,
  lift: holding(() => PINCH, 12),
  sting: holding(() => PINCH, 12),
  eat: holding((t, s) => PINCH + 0.05 * Math.max(0, Math.sin(t * 2.6 + s * 1.6)), 9),
  release: holding(() => 0.6, 6),
  back: resting,
};

const arms = palps.map((palp) => {
  const { wrist, point, open } = resting(palp.s, 0);
  return { palp, wrist: new PointFollower(wrist), point: new PointFollower(point), open: new Follower(open) };
});
const [elbow, hand, ahead, armBend, twist] = [V3(), V3(), V3(), V3(), V3()];
function poseArm({ palp, wrist, point, open }: (typeof arms)[number], dt: number, t: number) {
  const { s, femur, patella, palm, finger, shoulder }: Palp = palp;
  const wants = ARMS[motion.mode](s, t);
  hand.copy(mirrored(s, wrist.follow(wants.wrist, wants.pace, dt)));
  // Stretched out, the elbow points sideways. Drawn in, it goes back over the legs.
  const drawnIn = ramp(0.6, 0.2, hand.z - shoulder.z);
  bendKnee(shoulder, hand, PALP.femur, PALP.patella, armBend.set(s * lerp(1, 0.35, drawnIn), lerp(0.35, 0.3, drawnIn), lerp(-0.25, -0.8, drawnIn)), elbow);
  orient(femur, shoulder, elbow, UP);
  orient(patella, elbow, hand, UP);
  ahead.copy(mirrored(s, point.follow(wants.point, wants.pace, dt))).add(hand);
  // The hand is rolled so that the moving finger closes from below as well as from outside.
  orient(palm, hand, ahead, twist.set(s * 0.35, 1, 0));
  // Snaps shut much faster than it opens.
  finger.rotation.y = s * open.follow(wants.open, wants.open < open.value ? 9 : 2.5, dt);
}
export const poseArms = (dt: number, t: number) => arms.forEach((arm) => poseArm(arm, dt, t));

/* ---------- tail ---------- */

/** Curl at each joint from the root, in radians, then the sting. */
const CURL = {
  rest: [0.62, 0.66, 0.68, 0.7, 0.74, 0.5],
  walk: [0.56, 0.62, 0.66, 0.72, 0.8, 0.6],
  cocked: [0.72, 0.62, 0.6, 0.62, 0.72, 0.1],
  drawn: [0.98, 0.6, 0.42, 0.42, 0.62, 0.95],
  /** Roughly the shape of a strike; `curlTo` does the rest. */
  strike: [1.02, 0.6, 0.46, 0.5, 0.72, 0.85],
};
const CURLS: Partial<Record<Mode, readonly number[]>> = { alert: CURL.cocked, stalk: CURL.cocked, lunge: CURL.cocked, lift: CURL.drawn, sting: CURL.drawn };

/** Seconds into a sting: draws back, whips over, holds while it pumps, pulls out. */
const STRIKE = { whip: 0.3, hit: 0.42, pull: 1.2, clear: 1.6 };
/** Curl of each joint is passed along the tail, so the end always arrives last. */
const LAG = 0.011;
const curls = CURL.rest.map((curl) => new Follower(curl));
const swing = new Follower();
const mark = V3();

/** How far joint `i` is into the strike: 0 drawn back, 1 home. */
function thrust(i: number) {
  if (motion.mode !== 'sting') return 0;
  const late = motion.clock - i * LAG;
  return ramp(STRIKE.whip, STRIKE.hit - 5 * LAG, late) ** 1.6 * (1 - ramp(STRIKE.pull, STRIKE.clear, late));
}
const pumping = () => motion.mode === 'sting' && motion.clock > STRIKE.hit && motion.clock < STRIKE.pull;

export function poseTail(dt: number, t: number) {
  const plan = CURLS[motion.mode] ?? (gait.walking > 0.5 ? CURL.walk : CURL.rest);
  const side = swing.follow(clamp(-motion.turn, -1.5, 1.5) * 0.22 + 0.06 * Math.sin(t * 0.7) + 0.05 * gait.walking * Math.sin(gait.stride * Math.PI * 2), 1.2, dt);
  const struck = thrust(0);
  tailRoot.rotation.y = side * (1 - struck);
  let solved: readonly number[] = plan;
  if (struck > 0) {
    tailRoot.updateWorldMatrix(true, false);
    // Just behind the head, from above.
    cricket.localToWorld(mark.set(0, 0.085, 0.09));
    tailRoot.parent!.worldToLocal(mark).sub(tailRoot.position);
    tailRoot.rotation.y += struck * Math.atan2(mark.x, mark.z);
    const push = pumping() ? 0.012 * Math.sin(motion.clock * 22) : 0;
    solved = curlTo(Math.hypot(mark.x, mark.z), mark.y - 0.03 + push, CURL.strike);
  }
  tailJoints.forEach((joint, i) => {
    const idle = 0.035 * Math.sin(t * 1.1 - i * 0.55) + 0.02 * gait.walking * Math.sin(gait.stride * Math.PI * 4 - i * 0.6);
    const curl = curls[i].follow(plan[i] + idle, 2.6 - 0.22 * i, dt);
    joint.rotation.x = lerp(curl, solved[i], thrust(i));
    // Bends round corners from the root outwards.
    joint.rotation.y = side * 0.16 * (1 - struck);
  });
  if (pumping()) hurtPrey(dt * (motion.stings ? 1.6 : 0.8));
  const drop = motion.mode === 'sting' ? 0.026 * bell(motion.clock - STRIKE.pull - 0.12, 0.2) : motion.mode === 'alert' || motion.mode === 'stalk' ? 0.017 * ramp(0.2, 1.4, motion.clock) : 0;
  venom.visible = drop > 0.001;
  venom.scale.setScalar(Math.max(drop, 1e-4));
}

/* ---------- small things ---------- */

export function poseDetails(t: number) {
  const eating = motion.mode === 'eat' ? smooth(motion.clock * 2) : 0;
  jaws.forEach(({ s, base, tip, z }) => {
    // One pulls back while the other reaches out.
    const chew = Math.sin(t * 7 + (s > 0 ? 0 : Math.PI));
    base.position.z = z + 0.045 * eating * chew;
    base.rotation.set(0.03 * Math.sin(t * 3 + s) + 0.14 * eating * chew, -s * 0.05, 0);
    tip.rotation.y = -s * (0.12 + 0.5 * eating * Math.max(0, Math.sin(t * 14 + s)));
  });
  // The combs brush the ground as it goes, and most of all when it stops to taste.
  const brush = motion.tasting ? 1 : motion.mode === 'wander' ? 0.7 : 0.2;
  combs.forEach(({ s, joint }) => joint.rotation.set(-0.1 + 0.12 * brush * Math.sin(t * 5 + s), s * 0.26 * brush * Math.sin(t * 5 + 1 + s), -s * (0.06 + 0.14 * brush + 0.06 * brush * Math.sin(t * 7))));
}
