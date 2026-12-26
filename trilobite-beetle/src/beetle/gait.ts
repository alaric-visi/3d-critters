/**
 * GAIT
 * Legs step in a wave from back to front, each half a cycle from its opposite. The cycle advances with distance
 * walked, so a planted foot never slides; a foot already in the air finishes its step whatever the body does.
 */
import * as THREE from 'three';
import { heightAt } from '../log/shape';
import { headingAt, pathAt } from '../log/sites';
import { UP, V3, clamp, lerp, ramp, smooth } from '../utils';
import { uPress, uScroll } from '../world';
import { COXA, FEMUR, LEGS, SEGMENTS, TARSUS, TIBIA, type LegPlan } from './anatomy';
import { CYCLE, intent, stride } from './motion';
import { BONE, boneAt } from './rig';

const STEP_SECONDS = 0.42;
const STEP_HEIGHT = 0.085;
/** Even a leg that is standing still steps if it is stretched this far. */
const OVERREACH = 0.3;
/** Height of the ankle above the claws. */
const ANKLE = 0.05;

/** A place on the bark: across the log, and along it. */
interface Spot {
  x: number;
  s: number;
}

class Leg {
  /** Where the foot stands. */
  stand: Spot;
  /** Height of the foot above the bark. */
  lift = 0;
  private from: Spot;
  /** 0 to 1 through a step, or null with the foot down. */
  private step: number | null = null;
  private cycle: number;
  private readonly offset: number;

  constructor(
    private readonly plan: LegPlan,
    private readonly index: number,
  ) {
    this.offset = (2 - plan.pair) / 3 + (plan.side > 0 ? 0 : 0.5);
    // Caught at its proper moment of the cycle, not all lined up.
    this.stand = this.home((0.5 - (this.offset % 1)) * CYCLE * 0.8);
    this.from = this.stand;
    this.cycle = Math.floor(this.offset);
  }

  private home(ahead: number): Spot {
    const { stand, pair } = this.plan;
    const s = uScroll.value + SEGMENTS[pair].z;
    const [sin, cos] = [Math.sin(headingAt(s)), Math.cos(headingAt(s))];
    const along = stand.ahead + ahead;
    return { x: pathAt(s) + stand.aside * cos + along * sin, s: s - stand.aside * sin + along * cos };
  }

  walk(dt: number) {
    const due = Math.floor(stride.cycles + this.offset);
    if (this.step === null) {
      const home = this.home(0);
      if (due > this.cycle || Math.hypot(this.stand.s - home.s, this.stand.x - home.x) > OVERREACH) {
        this.step = 0;
        this.from = this.stand;
      }
      this.cycle = due;
      return;
    }
    this.step = Math.min(1, this.step + dt / STEP_SECONDS);
    // Lands half a stance ahead. Eased, so that stopping in mid-step does not move the goal suddenly.
    const stance = Math.max(0.1, CYCLE - intent.speed * STEP_SECONDS);
    const goal = this.home((stance / 2) * ramp(0, 0.15, intent.speed));
    const e = smooth(this.step);
    this.stand = { x: lerp(this.from.x, goal.x, e), s: lerp(this.from.s, goal.s, e) };
    this.lift = STEP_HEIGHT * Math.sin(Math.PI * this.step);
    if (this.step === 1) {
      this.step = null;
      this.lift = 0;
    }
  }

  place() {
    const { plan, index } = this;
    const { pair, side } = plan;
    const segment = boneAt(BONE.segment(pair));
    hip.copy(plan.hip).applyMatrix4(segment);
    foot.set(this.stand.x, 0, this.stand.s - uScroll.value);
    // Hiding, she folds her legs in under the armour.
    const tuck = smooth(uPress.value);
    if (tuck > 0.001) foot.lerp(folded.set(plan.hip.x * 2.1, 0, plan.stand.ahead * 0.8).applyMatrix4(segment), 0.85 * tuck);
    foot.y = heightAt(foot.x, foot.z + uScroll.value) + 0.006 + this.lift;

    away.subVectors(foot, hip).setY(0).normalize();
    knee.copy(hip).addScaledVector(away, COXA);
    knee.y -= 0.012;
    aim(BONE.leg(index, 'coxa'), hip, knee);
    // The heel rises as the foot leaves the bark, and wherever the bark bulges beneath it.
    ankle.copy(foot).addScaledVector(away, -TARSUS * 0.85);
    const heel = clamp(heightAt(ankle.x, ankle.z + uScroll.value) + 0.03 - foot.y, ANKLE + 0.5 * this.lift, TARSUS * 0.95);
    ankle.copy(foot).addScaledVector(away, -Math.sqrt(TARSUS ** 2 - heel ** 2));
    ankle.y += heel;
    // Front knees point forwards and hind knees back, low enough to clear the armour.
    bend.set(side * 0.2, 0.16, [0.7, -0.6, -0.8][pair]);
    reach(knee, ankle, bend);
    aim(BONE.leg(index, 'femur'), knee, joint);
    aim(BONE.leg(index, 'tibia'), joint, ankle);
    aim(BONE.leg(index, 'tarsus'), ankle, foot);
  }
}

const [hip, foot, folded, away, knee, joint, ankle, bend] = Array.from({ length: 8 }, () => V3());
const [x, y, z] = [V3(), V3(), V3()];
/** Lays a bone from one point towards another. */
function aim(bone: number, from: THREE.Vector3, to: THREE.Vector3) {
  x.subVectors(to, from).normalize();
  z.crossVectors(x, UP).normalize();
  y.crossVectors(z, x);
  boneAt(bone).makeBasis(x, y, z).setPosition(from);
}
/** Finds `joint`, between thigh and shin, so that the leg just reaches `to`; moves `to` if it is out of reach. */
function reach(from: THREE.Vector3, to: THREE.Vector3, towards: THREE.Vector3) {
  x.subVectors(to, from);
  const far = clamp(x.length(), Math.abs(FEMUR - TIBIA) + 0.02, (FEMUR + TIBIA) * 0.995);
  x.normalize();
  to.copy(from).addScaledVector(x, far);
  towards.addScaledVector(x, -towards.dot(x)).normalize();
  const nearShare = (FEMUR ** 2 + far ** 2 - TIBIA ** 2) / (2 * far);
  joint
    .copy(from)
    .addScaledVector(x, nearShare)
    .addScaledVector(towards, Math.sqrt(Math.max(0, FEMUR ** 2 - nearShare ** 2)));
}

export const legs = LEGS.map((plan, index) => new Leg(plan, index));
export function moveLegs(dt: number) {
  for (const leg of legs) {
    leg.walk(dt);
    leg.place();
  }
}
