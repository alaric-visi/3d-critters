/**
 * MOTION
 * What the scorpion decides to do, and how that moves it over the ground. Each mode says how fast it would like to walk
 * and turn; its weight then takes a moment to follow.
 */
import { OBSTACLES } from '../ground';
import { TAU, clamp, ease, makeRng, ramp, reduceMotion, smooth, wrapAngle } from '../utils';
import { dropPrey, eatPrey, prey, seizePrey, spawnPrey, tickPrey } from './prey';

const { rnd, rr } = makeRng(1357);

export type Mode = 'wander' | 'alert' | 'stalk' | 'lunge' | 'lift' | 'sting' | 'eat' | 'release' | 'back';

export const motion = {
  x: 0,
  z: 0,
  /** Radians; 0 faces +Z. */
  heading: 0,
  /** Forwards, in units a second. */
  speed: 0,
  /** Radians a second. */
  turn: 0,
  mode: 'wander' as Mode,
  /** Seconds in this mode. */
  clock: 0,
  /** How many times it has stung this cricket. */
  stings: 0,
  /** Standing still to taste the ground. */
  tasting: false,
};
/** Seconds the timed modes last. */
export const LASTS = { alert: 1.6, lunge: 0.34, lift: 0.9, sting: 1.75, eat: 9, release: 0.7, back: 1.3 };

/** What this mode would like. */
const wish = { speed: 0, turn: 0, urgency: 4 };

function go(mode: Mode) {
  motion.mode = mode;
  motion.clock = 0;
}
/** Asks to turn towards a compass angle, and says how far off it still is. */
function face(angle: number, fastest: number) {
  const off = wrapAngle(angle - motion.heading);
  wish.turn = clamp(off * 4, -fastest, fastest);
  return Math.abs(off);
}
const bearing = (x: number, z: number) => Math.atan2(x - motion.x, z - motion.z);
const distance = (x: number, z: number) => Math.hypot(x - motion.x, z - motion.z);
const facePrey = (fastest: number) => face(bearing(prey.at.x, prey.at.z), fastest);

/* ---------- finding the way ---------- */

/** It wanders within this distance of the middle. */
const RANGE = 4.4;
const BODY_WIDTH = 1.25;
const goal = { x: 1.5, z: 2.5, pause: 0 };
const blocked = (x: number, z: number, margin: number) => OBSTACLES.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + margin);
function pickGoal() {
  for (let tries = 0; tries < 30; tries++) {
    const [angle, r] = [rnd() * TAU, rr(1, RANGE)];
    const [x, z] = [Math.cos(angle) * r, Math.sin(angle) * r];
    if (blocked(x, z, BODY_WIDTH) || distance(x, z) < 1.8) continue;
    goal.x = x;
    goal.z = z;
    return;
  }
}
/** The way to go to reach the goal, skirting whatever stands between. */
function clearBearing() {
  const straight = bearing(goal.x, goal.z);
  const toGoal = distance(goal.x, goal.z);
  return OBSTACLES.reduce((way, o) => {
    const far = distance(o.x, o.z);
    const berth = o.r + BODY_WIDTH;
    if (far > toGoal + berth) return way;
    const off = wrapAngle(way - bearing(o.x, o.z));
    const least = far > berth ? Math.asin(berth / far) : Math.PI * 0.6;
    return Math.abs(off) < least ? bearing(o.x, o.z) + (off < 0 ? -least : least) : way;
  }, straight);
}

/* ---------- modes ---------- */

/** Best distance to spring from, and the distance at which the pincers meet round the prey. */
const SPRING = { near: 2.15, far: 2.55 };
const SEIZE = 1.98;
let springSpeed = 0;
let untilCricket = 4;

const MODES: Record<Mode, (dt: number) => void> = {
  wander(dt) {
    if (prey.mode === 'gone' || prey.mode === 'husk') {
      untilCricket -= dt;
      if (untilCricket <= 0 && !reduceMotion) spawnPrey(motion, (x, z) => !blocked(x, z, 0.5));
    }
    if (prey.mode === 'singing') return go('alert');
    motion.tasting = goal.pause > 0;
    if (motion.tasting) {
      goal.pause -= dt;
      return;
    }
    const off = face(clearBearing(), 0.9);
    const left = distance(goal.x, goal.z);
    wish.speed = 0.55 * smooth(1 - off / 0.9) * Math.min(1, 0.35 + left / 0.5);
    if (left < 0.3) {
      goal.pause = rr(1.5, 3.5);
      pickGoal();
    }
  },
  alert() {
    // Freezes first, then swings round.
    if (motion.clock < 0.45) return;
    const off = facePrey(1.25);
    if (motion.clock > LASTS.alert && off < 0.15) go('stalk');
  },
  stalk() {
    const off = facePrey(1);
    const far = distance(prey.at.x, prey.at.z);
    // Creeps up in short bursts.
    const burst = ramp(-0.3, 0.4, Math.sin(motion.clock * 4.2));
    wish.speed = far > SPRING.far - 0.05 ? 0.46 * burst : far < SPRING.near ? -0.32 : 0;
    if (motion.clock > 0.7 && far <= SPRING.far && far >= SPRING.near - 0.03 && off < 0.09) {
      go('lunge');
      springSpeed = (far - SEIZE) / (LASTS.lunge * 0.62);
    }
  },
  lunge() {
    wish.urgency = 45;
    facePrey(2);
    wish.speed = motion.clock < LASTS.lunge * 0.66 ? springSpeed : 0;
    if (motion.clock < LASTS.lunge) return;
    seizePrey();
    motion.stings = 0;
    go('lift');
  },
  lift() {
    if (motion.clock >= LASTS.lift) go('sting');
  },
  sting() {
    if (motion.clock < LASTS.sting) return;
    motion.stings++;
    go(motion.stings < 2 ? 'sting' : 'eat');
  },
  eat(dt) {
    eatPrey(dt / LASTS.eat);
    if (motion.clock >= LASTS.eat) go('release');
  },
  release() {
    if (motion.clock < LASTS.release) return;
    dropPrey();
    untilCricket = rr(6, 9);
    go('back');
  },
  back() {
    wish.speed = motion.clock < LASTS.back - 0.3 ? -0.42 : 0;
    if (motion.clock < LASTS.back) return;
    goal.pause = rr(1, 2);
    pickGoal();
    go('wander');
  },
};

export function move(dt: number, t: number) {
  motion.clock += dt;
  Object.assign(wish, { speed: 0, turn: 0, urgency: 5 });
  motion.tasting = false;
  MODES[motion.mode](dt);
  motion.speed += (wish.speed - motion.speed) * ease(wish.urgency, dt);
  motion.turn += (wish.turn - motion.turn) * ease(wish.urgency * 1.4, dt);
  motion.heading += motion.turn * dt;
  motion.x += Math.sin(motion.heading) * motion.speed * dt;
  motion.z += Math.cos(motion.heading) * motion.speed * dt;
  tickPrey(dt, t);
}
