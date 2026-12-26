/**
 * BEHAVIOUR
 * Patrol the fence, land, scrape up wood fibre and work it into a ball, clean up, and fly off with it. Each state says what it
 * asks of the wasp, and what follows it.
 */
import { scrape, weather } from './fence/scrapes';
import { heightAt } from './fence/shape';
import { body, intent, mouth, stroke, update as moveWasp } from './wasp';
import { V3, clamp, makeRng, ramp, reduceMotion } from './utils';

const { rnd, rr } = makeRng(271828);

type Name = 'patrol' | 'approach' | 'land' | 'settle' | 'scrape' | 'knead' | 'groom' | 'launch';
interface State {
  seconds: () => number;
  /** Once, on arriving. */
  start?: () => void;
  /** Every frame, with the time spent here so far. */
  during?: (s: number, dt: number) => void;
  next: () => Name;
}

/* ---------- in the air ---------- */

/** She darts from place to place around the fence, hanging still for a moment at each. */
const patrol = { angle: 0.9, wait: 0 };
function dart() {
  patrol.angle += rr(0.7, 1.7) * (rnd() < 0.8 ? 1 : -1);
  const far = rr(1.1, 2);
  intent.goal.set(Math.sin(patrol.angle) * far, rr(0.75, 1.55), Math.cos(patrol.angle) * far * 1.25);
  patrol.wait = rr(0.35, 1.1);
  intent.heading = null;
}
/** Hovering, she turns to inspect the wood. */
const inspect = () => (intent.heading = Math.atan2(-body.at.x, 0.4 * Math.sin(patrol.angle * 3) - body.at.z * 0.3));

/* ---------- on the wood ---------- */

const spot = V3();
/** She works backwards, a little faster while her jaws are off the wood. */
const BACKWARDS = 0.075;
let bouts = 0;
let drifting = 0;
function newBall() {
  intent.pulp = 0;
  bouts = 0;
}
/** The nearest way along the rail to the way she faces: 0 or half a turn. */
const straight = (yaw: number) => Math.round(yaw / Math.PI) * Math.PI;
/** How far across and along the rail she keeps to, so that every foot has wood under it. */
const ROOM = { across: 0.42, along: 3.7 };

const flying = (on: boolean) => {
  intent.perch = !on;
  intent.buzz = on;
};

const STATES: Record<Name, State> = {
  patrol: {
    seconds: () => rr(6, 9),
    start: () => {
      flying(true);
      dart();
    },
    during: (_, dt) => {
      if (body.at.distanceTo(intent.goal) > 0.3) return;
      inspect();
      patrol.wait -= dt;
      if (patrol.wait < 0) dart();
    },
    next: () => 'approach',
  },
  approach: {
    seconds: () => 1.7,
    start: () => {
      // Somewhere she is already near, with room to back away from it.
      const facingAlong = rnd() < 0.5 ? 1 : -1;
      intent.heading = (facingAlong > 0 ? 0 : Math.PI) + rr(-0.3, 0.3);
      spot.set(rr(-0.22, 0.22), 0, clamp(body.at.z + facingAlong * rr(0.2, 0.8), -2.6, 2.6));
      intent.goal.copy(spot).setY(0.95);
      newBall();
    },
    next: () => 'land',
  },
  land: {
    seconds: () => 1.15,
    start: () => {
      intent.perch = true;
      intent.goal.copy(spot);
    },
    during: (s) => {
      if (body.weight > 0.96 && s > 0.7) intent.buzz = false;
    },
    next: () => 'settle',
  },
  settle: {
    seconds: () => (reduceMotion ? 3.5 : rr(1.1, 1.7)),
    start: () => {
      flying(false);
      intent.work = 'none';
    },
    next: () => 'scrape',
  },
  scrape: {
    seconds: () => rr(5.5, 7.5),
    start: () => {
      intent.work = 'scrape';
      bouts++;
      // Wanders a little, but always back towards the middle and along the grain.
      const yaw = intent.heading ?? 0;
      const aside = Math.cos(yaw) * intent.goal.x;
      drifting = rr(-0.04, 0.04) + 0.12 * (straight(yaw) - yaw) + 0.1 * aside;
    },
    during: (s, dt) => {
      const yaw = intent.heading ?? 0;
      if (s > 0.9) {
        const speed = BACKWARDS * (stroke.biting ? 0.6 : 1.7);
        intent.goal.x = clamp(intent.goal.x - Math.sin(yaw) * speed * dt, -ROOM.across, ROOM.across);
        intent.goal.z = clamp(intent.goal.z - Math.cos(yaw) * speed * dt, -ROOM.along, ROOM.along);
        intent.heading = yaw + drifting * dt;
      }
      if (stroke.biting && mouth.y - heightAt(mouth.x, mouth.z) < 0.035) {
        scrape(mouth, body.yaw);
        intent.pulp = Math.min(1, intent.pulp + dt * 0.105);
      }
    },
    next: () => 'knead',
  },
  knead: {
    seconds: () => rr(2.2, 3),
    start: () => (intent.work = 'knead'),
    next: () => (bouts < 2 ? 'scrape' : 'groom'),
  },
  groom: {
    seconds: () => rr(3, 4.2),
    start: () => (intent.work = 'groom'),
    next: () => {
      if (!reduceMotion) return 'launch';
      // With reduced motion she stays on the wood and starts a new ball, turning round when she nears an end.
      newBall();
      const yaw = intent.heading ?? 0;
      if (-Math.cos(yaw) * intent.goal.z > 1.8) intent.heading = yaw + Math.PI;
      return 'settle';
    },
  },
  launch: {
    seconds: () => 1.3,
    start: () => {
      intent.work = 'none';
      intent.buzz = true;
    },
    during: (s) => {
      const crouching = s < 0.72;
      intent.crouch = crouching ? ramp(0.15, 0.6, s) : 0;
      if (crouching || !intent.perch) return;
      // Springs up and forwards, then lets her wings carry her.
      intent.perch = false;
      const [x, z] = [Math.sin(body.yaw), Math.cos(body.yaw)];
      intent.goal.copy(body.at).add(V3(x * 0.9, 1.05, z * 0.9));
      body.velocity.add(V3(x * 0.5, 1.5, z * 0.5));
      patrol.angle = Math.atan2(body.at.x, body.at.z) ;
      weather();
    },
    next: () => 'patrol',
  },
};

const now = { name: 'patrol' as Name, spent: 0, lasts: 0 };
function go(name: Name) {
  Object.assign(now, { name, spent: 0, lasts: STATES[name].seconds() });
  STATES[name].start?.();
}
go(reduceMotion ? 'approach' : 'patrol');
/** The first flight is short, so that she is soon seen at work. */
now.lasts = Math.min(now.lasts, 4.5);

export function update(dt: number, t: number) {
  now.spent += dt;
  STATES[now.name].during?.(now.spent, dt);
  if (now.spent >= now.lasts) go(STATES[now.name].next());
  moveWasp(dt, t);
}
