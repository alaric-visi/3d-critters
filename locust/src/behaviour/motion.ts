/**
 * MOTION
 * What the locust is doing, and the speed and height that follow from it. The feet are in `gait.ts`, the pose in `pose.ts`.
 *
 * walk <-> rest -> aim -> crouch -> push -> fly -> land -> rest
 */
import { V3, clamp, ease, makeRng, ramp, reduceMotion } from '../utils';

/** This seed decides how long each walk and rest lasts. */
const { rnd, rr } = makeRng(20261225);

type ModeName = 'walk' | 'rest' | 'aim' | 'crouch' | 'push' | 'fly' | 'land';

export const motion = {
  mode: 'walk' as ModeName,
  /** Seconds in this mode. */
  clock: 0,
  /** Forward speed in body units a second, and radians turned per unit travelled. */
  speed: 0,
  curve: 0,
  heading: 0,
  /** Position in the desert. */
  place: V3(),
  /** Height of the body above where it stands, and how fast that is rising. */
  rise: 0,
  climb: 0,
  /** 0 standing, 1 sunk down ready to spring. */
  crouch: 0,
  /** How much it is swaying from side to side to judge the distance. */
  peer: 0,
};

/** What the feet report back. */
export interface Footing {
  /** Every foot is planted close to where it should rest. */
  settled: boolean;
  /** How straight the hind legs are, 0..1. */
  stretch: number;
}

const WALK = { slow: 0.45, fast: 0.95 };
/** Acceleration while the hind legs push, forwards and up. */
const PUSH = { forward: 23, up: 18 };
/** The legs leave the ground just short of straight. */
const STRAIGHT = 0.965;
const GRAVITY = 12;
/** Fraction of its weight the beating wings do not carry. */
const SINK = 0.46;
const CRUISE = 4.4;
/** Height at which it brakes and reaches for the sand. */
export const FLARE = 0.75;
/** The legs give like a spring, and bring it to rest within a couple of bounces. */
const SPRING = { stiffness: 95, damping: 10.5 };

let targetSpeed = 0.7;
let targetCurve = 0;
/** Seconds until the next change of mind, and until the next jump. */
let patience = 3;
let untilJump = 4.5;

function become(mode: ModeName) {
  motion.mode = mode;
  motion.clock = 0;
}
function changeMind() {
  const walking = rnd() < 0.55;
  become(walking ? 'walk' : 'rest');
  targetSpeed = walking ? rr(WALK.slow, WALK.fast) : 0;
  patience = walking ? rr(2.5, 5) : rr(1.6, 3.4);
  targetCurve = rr(-0.3, 0.3);
}
function wander(dt: number) {
  patience -= dt;
  untilJump -= dt;
  motion.speed += (targetSpeed - motion.speed) * ease(3, dt);
  if (untilJump <= 0 && !reduceMotion) {
    targetSpeed = 0;
    become('aim');
  } else if (patience <= 0) changeMind();
}
/** Moves freely under a constant pull. */
function drift(dt: number, forward: number, up: number) {
  motion.speed += forward * dt;
  motion.climb += up * dt;
  motion.rise += motion.climb * dt;
}

const MODES: Record<ModeName, (dt: number, footing: Footing) => void> = {
  walk: wander,
  rest: wander,
  /** Sways to judge the distance while the hind feet shuffle forward under the body. */
  aim(dt, { settled }) {
    motion.speed += (0 - motion.speed) * ease(5, dt);
    if (motion.clock > 1.5 && settled) become('crouch');
  },
  /** Folds the shins right up, and holds for an instant. */
  crouch() {
    motion.speed = 0;
    motion.crouch = ramp(0, 0.38, motion.clock);
    if (motion.clock > 0.52) become('push');
  },
  /** The feet stay where they are and the opening legs throw the body forward and up. */
  push(dt, { stretch }) {
    drift(dt, PUSH.forward, PUSH.up);
    if (stretch > STRAIGHT || motion.clock > 0.5) become('fly');
  },
  fly(dt) {
    motion.crouch *= 1 - ease(12, dt);
    const lift = ramp(0.12, 0.42, motion.clock);
    drift(dt, (CRUISE - motion.speed) * 1.5 * lift, -GRAVITY * (1 - (1 - SINK) * lift));
    // Brakes with raised wings just before touching down.
    if (motion.climb < 0 && motion.rise < FLARE) {
      motion.climb += (-1.7 - motion.climb) * ease(6, dt);
      motion.speed += (2.4 - motion.speed) * ease(5, dt);
      if (motion.rise <= 0) become('land');
    }
  },
  land(dt) {
    motion.speed += (0 - motion.speed) * ease(7, dt);
    drift(dt, 0, -SPRING.stiffness * motion.rise - SPRING.damping * motion.climb);
    if (motion.clock > 1.1) {
      motion.rise = motion.climb = 0;
      patience = rr(1.2, 2.6);
      targetSpeed = 0;
      untilJump = rr(8, 13);
      become('rest');
    }
  },
};

const grounded = () => motion.mode !== 'push' && motion.mode !== 'fly';

export function move(dt: number, footing: Footing) {
  motion.clock += dt;
  MODES[motion.mode](dt, footing);
  motion.curve += ((grounded() ? targetCurve : 0) - motion.curve) * ease(1.2, dt);
  // Also looks about like this now and then while resting.
  const peering = motion.mode === 'aim' ? 1 : motion.mode === 'rest' ? 0.45 * ramp(0.4, 1, motion.clock) : 0;
  motion.peer += (peering - motion.peer) * ease(3.5, dt);

  const { heading, place, speed } = motion;
  motion.heading += speed * motion.curve * dt;
  place.x += Math.sin(heading) * speed * dt;
  place.z += Math.cos(heading) * speed * dt;
  motion.speed = clamp(motion.speed, 0, 14);
}
