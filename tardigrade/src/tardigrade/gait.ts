/**
 * GAIT
 * Legs step in a wave from back to front, each half a cycle from its opposite. The cycle advances with distance
 * walked, so a planted foot never slides; a foot already in the air finishes its step whatever the body does.
 */
import * as THREE from 'three';
import { heightAt, normalAt } from '../leaf/shape';
import { UP, V3, bell, clamp, ease, lerp, ramp, smooth } from '../utils';
import { uFeet, uScroll } from '../world';
import { intent } from './motion';
import type { Load } from './pose';
import { JOINTS, LEG_PLANS, bones, carried, clawBone, footHeading, isHind, jointBone, placeLeg, type LegPlan } from './rig';

/** Distance walked in one full cycle. */
const CYCLE = 0.64;
const STEP_SECONDS = 0.5;
const STEP_HEIGHT = 0.15;
/** Height of the middle of a foot when its sole is on the leaf. */
const SOLE = 0.135;
/** Even a leg that is standing still steps if it is stretched this far. */
const OVERREACH = 0.42;

let walked = 0;
export const gaitPhase = () => walked / CYCLE;

class Leg implements Load {
  readonly z: number;
  readonly side: number;
  lift = 0;
  private readonly offset: number;
  private readonly heading: number;
  private readonly restLength: number;
  /** Where the foot stands: across the leaf, and along it. */
  stand = { x: 0, s: 0 };
  private from = { x: 0, s: 0 };
  /** 0 to 1 through a step, or null with the foot down. */
  private step: number | null = null;
  private cycle = 0;
  private grip = 1;
  private readonly hip = V3();
  private readonly foot = V3();

  constructor(
    readonly plan: LegPlan,
    private readonly index: number,
  ) {
    this.z = plan.hip.z;
    this.side = plan.side;
    this.offset = (3 - plan.pair) * 0.29 + (plan.side > 0 ? 0 : 0.5);
    this.heading = footHeading(plan);
    this.restLength = plan.hip.distanceTo(plan.foot);
    // Caught at its proper moment of the cycle, not all lined up.
    this.standAhead(0.5 * this.travel - (this.offset % 1) * this.travel);
    this.cycle = Math.floor(this.offset);
  }

  /** How far the leaf passes under a planted foot. */
  private get travel() {
    return Math.max(0.2, CYCLE - intent.speed * STEP_SECONDS);
  }
  private home(ahead: number) {
    return { x: this.plan.foot.x * 1.02, s: uScroll.value + this.plan.foot.z + ahead };
  }
  standAhead(ahead: number) {
    this.stand = this.home(ahead);
    this.step = null;
  }

  /** Returns true as the foot comes down. */
  walk(dt: number) {
    const due = Math.floor(walked / CYCLE + this.offset);
    if (this.step === null) {
      const { s } = this.home(0);
      if (due > this.cycle || Math.abs(this.stand.s - s) > OVERREACH) {
        this.step = 0;
        this.from = { ...this.stand };
      }
      this.cycle = due;
      this.grip += (1 - this.grip) * ease(12, dt);
      this.lift *= 1 - ease(12, dt);
      return false;
    }
    this.step = Math.min(1, this.step + dt / STEP_SECONDS);
    // Eased, so that stopping in mid-step does not move the goal suddenly.
    const goal = this.home((this.travel / 2) * ramp(0, 0.2, intent.speed));
    const e = smooth(this.step);
    this.stand = { x: lerp(this.from.x, goal.x, e), s: lerp(this.from.s, goal.s, e) };
    this.lift = Math.sin(Math.PI * this.step);
    // Claws let go before the foot rises, and reach forward to take hold again.
    this.grip = 1 - ramp(0, 0.2, this.step) * ramp(1, 0.8, this.step);
    if (this.step < 1) return false;
    this.step = null;
    return true;
  }

  /** `out` is 1 for a working leg and 0 for one drawn into the body. */
  place(out: number, t: number) {
    const { plan, hip, foot } = this;
    carried(plan.hip, hip);
    const { x, s } = this.stand;
    foot.set(x - this.side * 0.06 * this.lift, heightAt(x, s) + SOLE + STEP_HEIGHT * this.lift, s - uScroll.value);
    if (out < 1) this.tuck(out, t);
    uFeet.value[this.index].set(foot.x, foot.z, Math.max(0, foot.y - heightAt(x, s) - SOLE));
    const reach = hip.distanceTo(foot);
    const stretch = clamp(reach / this.restLength, 0.3, 1.45);
    const girth = clamp(1 / Math.sqrt(stretch), 0.84, 1.16) * lerp(0.62, 1, out);
    // Knees push out and up as the leg shortens.
    bulge.set(this.side * 0.6, 0.8, 0).multiplyScalar(0.22 * Math.max(0, 1.12 - stretch) * out);
    placeLeg(joints[this.index], hip, foot, bulge, plan.square, stretch, girth);
    this.setClaws(out);
  }

  private tuck(out: number, t: number) {
    const { plan, foot, hip } = this;
    // Folded in against the belly, trembling as it wakes.
    folded.copy(plan.foot).sub(plan.hip).multiplyScalar(0.24).add(hip);
    folded.x *= 0.92;
    foot.lerpVectors(folded, foot, out);
    const shiver = 0.012 * Math.sin(t * 19 + this.index * 2) * bell(out - 0.45, 0.3);
    foot.x += shiver;
    foot.y += shiver;
  }

  private setClaws(out: number) {
    const { x, s } = this.stand;
    tilt.setFromUnitVectors(UP, normalAt(x, s, normal));
    axis.set(Math.cos(this.heading), 0, -Math.sin(this.heading));
    turn.setFromAxisAngle(axis, lerp(-0.75, 0.1, this.grip)).premultiply(tilt);
    bones[clawBone(this.index)].matrixWorld.compose(this.foot, turn, size.setScalar(Math.max(0.05, out)));
  }
}

const [bulge, folded, normal, axis, size] = [V3(), V3(), V3(), V3(), V3()];
const tilt = new THREE.Quaternion();
const turn = new THREE.Quaternion();
const joints = LEG_PLANS.map((_, leg) => JOINTS.map((_, j) => bones[jointBone(leg, j)].matrixWorld));
export const legs = LEG_PLANS.map((plan, index) => new Leg(plan, index));

/** Hind legs draw in first, and come out last. */
const extension = (leg: Leg, tun: number) => smooth((1 - tun) * 1.7 - (isHind(leg.plan) ? 0.7 : leg.z < 0 ? 0.4 : 0.15));

/** Moves every leg, telling `landed` where each foot comes down. */
export function moveLegs(dt: number, landed: (x: number, s: number) => void) {
  walked += intent.speed * dt;
  for (const leg of legs) {
    if (intent.tun > 0.98) leg.standAhead(0);
    else if (leg.walk(dt)) landed(leg.stand.x, leg.stand.s);
  }
}
export function placeLegs(t: number) {
  for (const leg of legs) leg.place(extension(leg, intent.tun), t);
}
