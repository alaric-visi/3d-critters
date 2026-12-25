/**
 * COIL
 * The hammerhead's way onto the prey, round it and off again, as one exact curve. It is worked out afresh from the
 * prey's present shape in every frame, so the coil stays wrapped however the prey writhes or shrinks.
 */
import type * as THREE from 'three';
import { GRABBABLE, bendAt, depthAt, girthAt } from './earthworm/life';
import { prey } from './earthworm/body';
import { spanAt } from './garden/ground';
import { body } from './hammerhead/body';
import { distanceTo, type Track } from './hammerhead/pose';
import { Route, type Stand } from './route';
import { TAU, UP, V3, clamp, lerp, ramp, smooth } from './utils';

const TURNS = 2;
/** Distance along the prey from the first turn to the last. */
const SPAN = 1.02;
/** Angles from the top of the prey. The head climbs on at the near side and comes to rest leaning over the far side. */
const START = 0.5;
const END = 0.75;
const SWEEP = START + TURNS * TAU + END;
const WIND_LENGTH = Math.hypot(SWEEP * 0.105, SPAN);
const EXIT_LENGTH = 1;
/** From the ground onto the prey: distance over the ground, and along the climb. */
const RUN_UP = 0.6;
const CLIMB_LENGTH = 0.65;
/** Tightest turn on the way there, how close it passes to the prey, and the most effort it is worth. */
const TURNING = 0.36;
const BERTH = 0.33;
const LONGEST = 3.5;
/** Room for the body where it passes underneath. */
const CLEARANCE = 0.1;

interface End {
  at: THREE.Vector3;
  up: THREE.Vector3;
  /** Direction of travel. */
  way: THREE.Vector3;
}
const newEnd = (): End => ({ at: V3(), up: V3(0, 1, 0), way: V3(1, 0, 0) });

const [ahead, over, out, before] = [V3(), V3(), V3(), V3()];

/** Eases from one end to the other, leaving and arriving in the right directions. */
function bridge(a: End, b: End, length: number, u: number, at: THREE.Vector3, up: THREE.Vector3) {
  const [u2, u3] = [u * u, u * u * u];
  at.copy(a.at)
    .multiplyScalar(2 * u3 - 3 * u2 + 1)
    .addScaledVector(a.way, (u3 - 2 * u2 + u) * length)
    .addScaledVector(b.at, 3 * u2 - 2 * u3)
    .addScaledVector(b.way, (u3 - u2) * length);
  at.y = Math.max(at.y, spanAt(at.x, at.z));
  up.lerpVectors(a.up, b.up, smooth(u)).normalize();
}

const setGround = (end: End, { x, z, heading }: Stand) => {
  end.at.set(x, spanAt(x, z), z);
  end.way.set(Math.cos(heading), 0, Math.sin(heading));
};
const headingOf = (way: THREE.Vector3) => Math.atan2(way.z, way.x);

/** One way of taking hold. */
interface Way {
  /** The prey's node in the middle of the turns. */
  node: number;
  /** 1 or -1: which side the head comes from, and whether it winds towards the prey's tail or its nose. */
  hand: number;
  along: number;
  route: Route;
}
/** How much of the body, from the head, moves on before the head could meet it. */
const MOVING_ON = body.nodeAt(0.25);
/**
 * How long and awkward a route is, or infinite if the broad head has no room. One that starts beside the prey and stays
 * clear of it cannot cross it. Climbing over its own body is allowed, but avoided.
 */
function effortOf(route: Route) {
  const stride = 0.08;
  let effort = route.length;
  for (let s = 0; s < route.length; s += stride) {
    const { x, z } = route.at(s);
    if (prey.at.some((p) => Math.hypot(p.x - x, p.z - z) < BERTH)) return Infinity;
    if (s > 0.4 && distanceTo(x, z, MOVING_ON) < BERTH) effort += 3 * stride;
  }
  return effort;
}

export class Coil implements Track {
  /** Where it leaves the ground, joins the prey, leaves the prey, and is back on the ground. */
  private readonly foot = newEnd();
  private readonly entry = newEnd();
  private readonly end = newEnd();
  private readonly to = newEnd();
  private node = 0;
  private along = 1;
  private hand = 1;
  private route!: Route;

  /**
   * Plans the easiest way from the head, travelling along `heading`, onto a straight part of the prey near `node`.
   * Returns the node it will wrap round, or null if every way there is blocked.
   */
  begin(head: THREE.Vector3, heading: number, node: number) {
    const from = { x: head.x, z: head.z, heading };
    let best: Way | null = null;
    let least = LONGEST;
    for (const shift of [0, -4, 4, -8, 8])
      for (const hand of [-1, 1])
        for (const along of [-1, 1]) {
          const way = this.wayOn(from, { node: clamp(node + shift, GRABBABLE.from, GRABBABLE.to), hand, along });
          const effort = effortOf(way.route) + 0.5 * bendAt(way.node);
          if (effort >= least) continue;
          least = effort;
          best = way;
        }
    if (!best) return null;
    Object.assign(this, best);
    setGround(this.foot, best.route.at(best.route.length));
    return best.node;
  }

  private wayOn(from: Stand, hold: Omit<Way, 'route'>): Way {
    Object.assign(this, hold);
    this.findEnd(0, this.entry);
    const { at, way } = this.entry;
    const heading = headingOf(way);
    const foot = { x: at.x - Math.cos(heading) * RUN_UP, z: at.z - Math.sin(heading) * RUN_UP, heading };
    return { ...hold, route: new Route(from, foot, TURNING) };
  }

  depthAt = depthAt;

  /** Distance to the first turn. */
  get approach() {
    return this.route.length + CLIMB_LENGTH;
  }
  /** Distance to the end of the last turn, and to the end of the way off. */
  get wound() {
    return this.approach + WIND_LENGTH;
  }
  get finish() {
    return this.wound + EXIT_LENGTH;
  }
  /** Where the feeding tube comes out: just before the body first touches the prey. */
  get mouth() {
    return this.approach - 0.1;
  }

  /** Plans the way off, down to the ground on the far side. Returns the heading it will end on. */
  leave() {
    this.findEnd(1, this.end);
    const { way, at } = this.end;
    out.copy(way).setY(0);
    if (out.lengthSq() < 0.05) out.copy(prey.side[this.node]).multiplyScalar(-this.hand);
    out.normalize();
    this.to.at.copy(at).addScaledVector(out, EXIT_LENGTH * 0.85);
    this.to.at.y = spanAt(this.to.at.x, this.to.at.z);
    this.to.way.copy(out);
    return headingOf(out);
  }

  place(s: number, at: THREE.Vector3, up: THREE.Vector3) {
    const on = (s - this.route.length) / CLIMB_LENGTH;
    const off = (s - this.wound) / EXIT_LENGTH;
    if (on <= 0) {
      const { x, z } = this.route.at(s);
      at.set(x, spanAt(x, z), z);
      up.copy(UP);
    } else if (on < 1) {
      this.findEnd(0, this.entry);
      bridge(this.foot, this.entry, CLIMB_LENGTH, on, at, up);
    } else if (off <= 0) this.wind((s - this.approach) / WIND_LENGTH, at, up);
    else {
      this.findEnd(1, this.end);
      bridge(this.end, this.to, EXIT_LENGTH, Math.min(1, off), at, up);
    }
    return smooth(on) * (1 - smooth(off));
  }

  /** The turns themselves, `t` running from 0 to 1. */
  private wind(t: number, at: THREE.Vector3, up: THREE.Vector3) {
    const d = clamp(this.node * prey.step + this.along * (t - 0.5) * SPAN, 0, prey.length);
    const i = Math.min(prey.count - 2, Math.floor(d / prey.step));
    const f = d / prey.step - i;
    ahead.lerpVectors(prey.ahead[i], prey.ahead[i + 1], f).normalize();
    over.copy(UP).addScaledVector(ahead, -ahead.y).normalize();
    out.crossVectors(ahead, over);
    const angle = this.hand * (START - t * SWEEP);
    up.copy(over).multiplyScalar(Math.cos(angle)).addScaledVector(out, Math.sin(angle));
    at.lerpVectors(prey.at[i], prey.at[i + 1], f).addScaledVector(up, girthAt(d) * 0.97 + 0.002);
    at.y = Math.max(at.y, spanAt(at.x, at.z) + CLEARANCE * ramp(0.2, -0.6, up.y));
  }

  private findEnd(t: 0 | 1, end: End) {
    const nudge = 0.01;
    this.wind(lerp(nudge, 1 - nudge, t), before, end.up);
    this.wind(t, end.at, end.up);
    end.way.subVectors(end.at, before).multiplyScalar(t ? 1 : -1).normalize();
  }
}
