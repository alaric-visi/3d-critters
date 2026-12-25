/**
 * MOTION
 * What the spider decides to do, and how that moves it over the web. Each mode says how fast it would like to go and
 * turn; its weight then takes a moment to follow.
 */
import { clamp, ease, makeRng, reduceMotion, smooth, wrapAngle } from '../utils';
import { leavePrey, prey, spawnPrey, tickPrey, windPrey } from './prey';

const { rnd, rr } = makeRng(1357);

export type Mode = 'wait' | 'alert' | 'run' | 'feel' | 'turn' | 'wrap' | 'face' | 'bite' | 'return';
/** What it does to pass the time at the hub. */
type Pastime = 'still' | 'pluck' | 'groom' | 'bounce';

/** Where it waits, head down. */
const HOME = { x: 0, y: -0.12, heading: -Math.PI / 2 };
export const motion = {
  x: HOME.x,
  y: HOME.y,
  /** Velocity over the web, in units a second. */
  vx: 0,
  vy: 0,
  /** Radians in the plane of the web; 0 faces +X. */
  heading: HOME.heading,
  /** Radians a second. */
  turn: 0,
  mode: 'wait' as Mode,
  /** Seconds in this mode. */
  clock: 0,
};
export const pastime = { act: 'still' as Pastime, clock: 0, side: 1 };
/** Seconds the timed modes last. */
export const LASTS = { alert: 1, feel: 0.75, wrap: 5.2, bite: 2.4 };
const PASTIMES: Record<Pastime, number> = { still: 2.2, pluck: 0.9, groom: 3.4, bounce: 1.6 };

/** Distance from the middle of the body to the prey for each job. The abdomen reaches back about 1.95. */
const NEAR = { feel: 1.3, wrap: 2.2, bite: 0.95 };

const wish = { vx: 0, vy: 0, turn: 0, urgency: 5 };

function go(mode: Mode) {
  motion.mode = mode;
  motion.clock = 0;
}
/** Asks to turn towards an angle, and says how far off it still is. */
function face(angle: number, fastest: number) {
  const off = wrapAngle(angle - motion.heading);
  wish.turn = clamp(off * 6, -fastest, fastest);
  return Math.abs(off);
}
/** Asks to move towards a place, slowing down as it gets there, and says how far away it still is. */
function approach(x: number, y: number, fastest: number) {
  const [dx, dy] = [x - motion.x, y - motion.y];
  const far = Math.hypot(dx, dy);
  const pace = Math.min(fastest, far * 5) / Math.max(far, 1e-5);
  wish.vx = dx * pace;
  wish.vy = dy * pace;
  return far;
}
const bearing = (x: number, y: number) => Math.atan2(y - motion.y, x - motion.x);
const toPrey = () => bearing(prey.at.x, prey.at.y);
/** Moves to a distance from the prey, along the line between them. */
function keepOff(distance: number, fastest: number) {
  const angle = toPrey();
  return approach(prey.at.x - Math.cos(angle) * distance, prey.at.y - Math.sin(angle) * distance, fastest);
}
/** Turns first, and sets off as it comes round. */
const setOff = (off: number, fastest: number) => 0.05 + fastest * smooth(1.3 - off / 0.9);

let untilMoth = 3;
function passTime(dt: number) {
  pastime.clock += dt;
  if (pastime.clock < PASTIMES[pastime.act]) return;
  const roll = rnd();
  pastime.act = pastime.act !== 'still' ? 'still' : roll < 0.45 ? 'pluck' : roll < 0.75 ? 'groom' : 'bounce';
  pastime.side = rnd() < 0.5 ? -1 : 1;
  pastime.clock = 0;
}
function rest() {
  pastime.act = 'still';
  pastime.clock = 0;
}

const MODES: Record<Mode, (dt: number) => void> = {
  wait(dt) {
    approach(HOME.x, HOME.y, 0.8);
    const off = face(HOME.heading, 2.2);
    if (prey.mode === 'stuck') {
      rest();
      return go('alert');
    }
    if (off < 0.1) passTime(dt);
    if (prey.mode !== 'gone' || reduceMotion) return;
    untilMoth -= dt;
    if (untilMoth <= 0) spawnPrey();
  },
  alert() {
    // Freezes to feel where the shaking comes from, then swings round.
    if (motion.clock < 0.3) return;
    const off = face(toPrey(), 2.8);
    if (motion.clock > LASTS.alert && off < 0.5) go('run');
  },
  run() {
    wish.urgency = 9;
    const off = face(toPrey(), 2.8);
    if (keepOff(NEAR.feel, setOff(off, 2.1)) < 0.06) go('feel');
  },
  feel() {
    face(toPrey(), 3);
    keepOff(NEAR.feel, 1);
    if (motion.clock >= LASTS.feel) go('turn');
  },
  turn() {
    const off = face(toPrey() + Math.PI, 2.0);
    // Backs off in time to swing the abdomen past.
    const far = keepOff(NEAR.wrap, 1.7);
    if (off < 0.08 && far < 0.06) go('wrap');
  },
  wrap(dt) {
    face(toPrey() + Math.PI, 2);
    keepOff(NEAR.wrap, 1);
    if (motion.clock > 0.5) windPrey(dt / (LASTS.wrap - 0.9));
    if (motion.clock >= LASTS.wrap) go('face');
  },
  face() {
    const off = face(toPrey(), 2.0);
    const far = keepOff(off < 0.9 ? NEAR.bite : NEAR.wrap, 1.4);
    if (off < 0.08 && far < 0.05) go('bite');
  },
  bite() {
    face(toPrey(), 2);
    keepOff(NEAR.bite, 0.6);
    if (motion.clock < LASTS.bite) return;
    leavePrey();
    untilMoth = rr(5, 8);
    go('return');
  },
  return() {
    const far = Math.hypot(HOME.x - motion.x, HOME.y - motion.y);
    const off = far > 0.4 ? face(bearing(HOME.x, HOME.y), 2.0) : 0;
    approach(HOME.x, HOME.y, setOff(off, 1.5));
    if (far > 0.12) return;
    rest();
    go('wait');
  },
};

export function move(dt: number, t: number) {
  motion.clock += dt;
  Object.assign(wish, { vx: 0, vy: 0, turn: 0, urgency: 6 });
  MODES[motion.mode](dt);
  const k = ease(wish.urgency, dt);
  motion.vx += (wish.vx - motion.vx) * k;
  motion.vy += (wish.vy - motion.vy) * k;
  motion.turn += (wish.turn - motion.turn) * ease(wish.urgency * 1.5, dt);
  motion.x += motion.vx * dt;
  motion.y += motion.vy * dt;
  motion.heading += motion.turn * dt;
  tickPrey(dt, t);
}
