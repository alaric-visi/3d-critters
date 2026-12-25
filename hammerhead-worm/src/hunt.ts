/** The hammerhead's hunt: search, follow a scent, coil round the earthworm, feed, and glide away. */
import type * as THREE from 'three';
import { Coil } from './coil';
import * as worm from './earthworm/life';
import { prey } from './earthworm/body';
import { asObstacles, dodge, spanAt } from './garden/ground';
import { laySlime } from './garden/slime';
import { body } from './hammerhead/body';
import { showPharynx } from './hammerhead/pharynx';
import { intent, isClearOfTrack, layDown, moveHead, poseHammerhead } from './hammerhead/pose';
import { TAU, UP, V3, lerp, makeRng, ramp, turnTowards } from './utils';

const { rnd, rr } = makeRng(2718);

type State = 'glide' | 'coil' | 'feed' | 'leave';

const SCENT_RANGE = 5.5;
const STRIKE_RANGE = 1.3;
/** Waits this far off until there is a clear way to strike. */
const STAND_OFF = 0.75;
const ARENA = 6.2;
const SPEED = { search: 0.075, glide: 0.22, scent: 0.3, coil: 0.29, leave: 0.26 };
const FEED_SECONDS = 15;
const FULL = 1.24;

const coil = new Coil();
const hunt = {
  state: 'glide' as State,
  /** Seconds in this state. */
  clock: 0,
  heading: rr(0, TAU),
  searching: false,
  /** Seconds until it starts or stops searching. */
  change: 4,
  /** Distance along the coil. */
  s: 0,
  leaveHeading: 0,
};
const head = V3(-1.5, 0, 1);
const facing = V3(0, 1, 0);
layDown(head, hunt.heading);

function enter(state: State) {
  hunt.state = state;
  hunt.clock = 0;
}

const homeward = () => Math.atan2(-head.z, -head.x);
function glideOn(speed: number, dt: number) {
  head.x += Math.cos(hunt.heading) * speed * dt;
  head.z += Math.sin(hunt.heading) * speed * dt;
  head.y = spanAt(head.x, head.z);
  intent.speed = speed;
  moveHead(head, UP, null);
}
function moveAlongCoil(to: number) {
  hunt.s = to;
  coil.place(to, head, facing);
  moveHead(head, facing, to);
}

function chooseWhetherToSearch(dt: number) {
  hunt.change -= dt;
  if (hunt.change > 0) return;
  hunt.searching = !hunt.searching;
  hunt.change = hunt.searching ? rr(2.5, 4) : rr(4, 8);
}

/** Starts climbing onto the prey, if there is a clear way there. */
function strike(near: number) {
  const node = coil.begin(head, hunt.heading, near);
  if (node === null) return false;
  worm.seize(node);
  hunt.s = 0;
  enter('coil');
  return true;
}
/** How hard to turn to miss what lies ahead. The earthworm counts, unless it is being stalked. */
function inTheWay(stalking: boolean) {
  const turn = dodge(head.x, head.z, hunt.heading);
  if (turn !== 0 || stalking || !worm.isVisible()) return turn;
  return dodge(head.x, head.z, hunt.heading, asObstacles(prey.at, 0.1));
}

const states: Record<State, (dt: number, time: number) => void> = {
  glide(dt, time) {
    chooseWhetherToSearch(dt);
    const near = worm.isOut() ? worm.nearestTo(head) : null;
    const scent = near !== null && near.distance < SCENT_RANGE;
    if (near && near.distance < STRIKE_RANGE && worm.canBeCaught() && strike(near.node)) return;
    let want = hunt.heading + Math.sin(time * 0.23) * dt;
    if (Math.hypot(head.x, head.z) > ARENA) want = homeward();
    if (scent) want = Math.atan2(near.at.z - head.z, near.at.x - head.x);
    const searching = hunt.searching && !scent;
    intent.search = Number(searching);
    intent.scent = Number(scent);
    const cruise = searching ? SPEED.search : scent ? SPEED.scent : SPEED.glide;
    const creep = scent ? ramp(STAND_OFF, STAND_OFF + 0.7, near.distance) : 1;
    const speed = cruise * creep * (1 - 0.25 * Math.max(0, Math.sin(time * 1.3)));
    hunt.heading = turnTowards(hunt.heading, want, (speed / 0.6 + 0.04) * dt) + inTheWay(scent) * speed * 2.5 * dt;
    glideOn(speed, dt);
  },

  coil(dt) {
    intent.search = 0;
    intent.scent = 0.6;
    intent.speed = SPEED.coil * 0.6;
    moveAlongCoil(Math.min(coil.wound, hunt.s + SPEED.coil * dt));
    if (hunt.s > coil.approach) worm.hold();
    if (hunt.s >= coil.wound) enter('feed');
  },

  feed() {
    intent.scent = 0.3;
    intent.speed = 0.02;
    const eaten = Math.min(1, hunt.clock / (FEED_SECONDS - 1));
    worm.feedOn(0.9 * ramp(0, 5, hunt.clock), eaten);
    intent.plump = lerp(1, FULL, eaten);
    moveAlongCoil(coil.wound);
    if (hunt.clock < FEED_SECONDS) return;
    hunt.heading = coil.leave();
    hunt.leaveHeading = hunt.heading + (rnd() < 0.5 ? 1 : -1) * rr(0.3, 0.8);
    enter('leave');
  },

  leave(dt) {
    intent.scent = 0;
    intent.speed = SPEED.leave;
    if (hunt.s < coil.finish) moveAlongCoil(Math.min(coil.finish, hunt.s + SPEED.leave * dt));
    else {
      if (Math.hypot(head.x, head.z) > ARENA) hunt.leaveHeading = homeward();
      hunt.heading = turnTowards(hunt.heading, hunt.leaveHeading, 0.45 * dt) + inTheWay(false) * SPEED.leave * 2.5 * dt;
      glideOn(SPEED.leave, dt);
    }
    if (!isClearOfTrack()) return;
    worm.release();
    worm.abandon();
    enter('glide');
  },
};

const [mouth, sole, target] = [V3(), V3(), V3()];
function feedingTube(time: number) {
  const out = hunt.state === 'feed' ? ramp(1, 3.2, hunt.clock) : hunt.state === 'leave' ? 1 - ramp(0, 1.2, hunt.clock) : 0;
  if (out > 0) {
    coil.place(coil.mouth, mouth, sole);
    const { node, at } = worm.nearestTo(mouth);
    target.copy(at).addScaledVector(sole.subVectors(mouth, at).normalize(), worm.girthAt(node * prey.step) * 0.8);
  }
  showPharynx(mouth, target, out, time);
}

/** Slime is squeezed out under the shoulders, well behind the swinging head. */
const SLIMING = body.nodeAt(0.3);

export function update(dt: number, time: number) {
  hunt.clock += dt;
  worm.liveEarthworm(dt, time, head);
  states[hunt.state](dt, time);
  poseHammerhead(dt, time, coil);
  // Hunger returns slowly.
  if (hunt.state !== 'feed') intent.plump = lerp(intent.plump, 1, dt * 0.012);
  if (hunt.state === 'glide') laySlime(body.at[SLIMING], body.side[SLIMING], time);
  feedingTube(time);
}

const SHOULDERS = body.nodeAt(0.2);
const centre = V3();
/** What the camera should watch: the animal as a whole, and its face when close. */
export function focus(): { animal: THREE.Vector3; face: THREE.Vector3 } {
  centre.copy(body.at[SHOULDERS]);
  if (hunt.state === 'glide' && worm.isVisible()) centre.lerp(prey.at[10], 0.3);
  return { animal: centre, face: body.at[2] };
}

