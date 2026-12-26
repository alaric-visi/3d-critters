/**
 * GAIT
 * A foot on the wood stays exactly where it is until it steps. Legs step three at a time, two on one side and one on the
 * other, whenever the body has moved far enough from where they stand. Off the wood, legs hang and trail behind her.
 */
import * as THREE from 'three';
import { heightAt } from '../fence/shape';
import { UP, V3, clamp, ease, lerp, ramp, smooth } from '../utils';
import { LEGS, type LegPlan } from './anatomy';
import { handAt } from './head';
import { body, intent } from './motion';
import { BONE, boneAt, type LegPart } from './rig';

/** Half the thickness of a foot. */
const SOLE = 0.013;
const STEP = { seconds: 0.17, height: 0.075, after: 0.085 };
/** Legs reach for the wood below this height, middle pair first. */
const REACH_BELOW = 0.5;
const TOUCH_ORDER = [0.09, 0, 0.05];

type Hold = 'free' | 'step' | 'down';
class Leg {
  hold: Hold = 'free';
  /** The foot in the world, and, while it hangs free, relative to the thorax. */
  readonly foot = V3();
  private readonly local: THREE.Vector3;
  private readonly from = V3();
  private readonly to = V3();
  private spent = 0;
  private waited = 0;
  /** 1 when the toes lie flat on the wood. */
  private flat = 0;
  private readonly trio: number;

  constructor(
    private readonly plan: LegPlan,
    private readonly index: number,
  ) {
    this.local = plan.hang.clone();
    this.trio = (plan.pair + (plan.side > 0 ? 0 : 1)) % 2;
  }

  /** Where the foot belongs on the wood, given where she will be shortly. */
  private home(out: THREE.Vector3, ahead: number) {
    const { stand } = this.plan;
    const [sin, cos] = [Math.sin(body.yaw), Math.cos(body.yaw)];
    out.set(body.at.x + stand.x * cos + stand.z * sin + body.velocity.x * ahead, 0, body.at.z - stand.x * sin + stand.z * cos + body.velocity.z * ahead);
    out.y = heightAt(out.x, out.z) + SOLE;
    return out;
  }
  private get handy() {
    return this.plan.pair === 0 && body.weight > 0.9 && (intent.work === 'knead' || intent.work === 'groom');
  }
  private lift() {
    this.hold = 'step';
    this.spent = 0;
    this.from.copy(this.foot);
  }
  private letGo() {
    this.hold = 'free';
    this.waited = 0;
    this.local.copy(this.foot).applyMatrix4(inverse);
  }

  move(dt: number, t: number) {
    const { plan } = this;
    const near = body.at.y - heightAt(body.at.x, body.at.z);
    if (this.hold === 'free') {
      const landing = intent.perch && near < REACH_BELOW + 0.12 && !this.handy;
      this.waited = landing ? this.waited + dt : 0;
      if (this.waited > TOUCH_ORDER[plan.pair]) this.lift();
      else {
        if (this.handy) goal.copy(handAt(plan.side, t, goal)).applyMatrix4(inverse);
        else {
          // Streams back with speed, reaches down to land, and sways a little.
          goal.copy(plan.hang).addScaledVector(drift, 0.055);
          goal.y -= 0.02 * Math.sin(t * 2.7 + this.index);
          if (intent.perch) goal.lerp(way.set(plan.stand.x * 0.85, -0.62, plan.stand.z * 0.9), ramp(1, 0.5, near));
        }
        this.local.lerp(goal, ease(this.handy ? 10 : 7, dt));
        this.foot.copy(this.local).applyMatrix4(boneAt(BONE.thorax));
      }
    }
    if (this.hold === 'step') {
      this.spent = Math.min(1, this.spent + dt / STEP.seconds);
      // Lands ahead of its place, by half of what the body covers before the next step.
      this.home(this.to, STEP.seconds * (1 - this.spent) + 0.5 * Math.min(0.6, STEP.after / Math.max(0.05, body.velocity.length())));
      const e = smooth(this.spent);
      this.foot.lerpVectors(this.from, this.to, e);
      this.foot.y = lerp(this.from.y, this.to.y, e) + STEP.height * Math.sin(Math.PI * this.spent) * ramp(0, 0.1, this.from.distanceTo(this.to));
      if (this.spent === 1) this.hold = 'down';
    } else if (this.hold === 'down') {
      const reach = plan.femur + plan.tibia + plan.heel * 0.6;
      hip.copy(plan.hip).addScaledVector(plan.splay, plan.coxa).applyMatrix4(boneAt(BONE.thorax));
      // Springing off, each foot holds until its leg is straight.
      if (this.handy || (!intent.perch && hip.distanceTo(this.foot) > reach * 0.9)) this.letGo();
      else if (intent.perch) {
        const off = this.home(way, 0).distanceTo(this.foot);
        const othersDown = legs.every((leg) => leg.trio === this.trio || leg.hold !== 'step');
        if ((off > STEP.after && othersDown) || off > 0.24) this.lift();
      }
    }
    const lying = this.hold === 'down' ? 1 : this.hold === 'step' ? 0.35 + 0.65 * Math.abs(2 * this.spent - 1) * ramp(0.5, 1, this.spent) : 0;
    this.flat += (lying - this.flat) * ease(22, dt);
  }

  place() {
    const { plan, index, foot, flat } = this;
    const thorax = boneAt(BONE.thorax);
    const bone = (name: LegPart) => BONE.leg(index, name);
    hip.copy(plan.hip).applyMatrix4(thorax);
    knee.copy(plan.hip).addScaledVector(plan.splay, plan.coxa).applyMatrix4(thorax);
    back.set(0, 1, 0).applyQuaternion(body.turn);
    aim(bone('coxa'), hip, knee, back);

    // On the wood the toes lie flat and the heel is raised; hanging, the whole foot trails in line.
    away.subVectors(foot, hip).setY(0).normalize();
    loose.subVectors(foot, knee).normalize().addScaledVector(back, -0.35).normalize();
    way.copy(away).lerp(loose, 1 - flat).normalize();
    sole.copy(foot).addScaledVector(way, -plan.toes);
    // High enough to clear any ridge under the middle of the foot.
    const ridge = heightAt((sole.x + foot.x) / 2, (sole.z + foot.z) / 2) + SOLE;
    sole.y = lerp(sole.y, Math.max(heightAt(sole.x, sole.z) + 1.3 * SOLE, 2 * ridge - foot.y), flat);
    way.copy(away).multiplyScalar(0.62).addScaledVector(UP, -0.78).lerp(loose, 1 - flat).normalize();
    ankle.copy(sole).addScaledVector(way, -plan.heel);
    bend.copy(plan.bend).applyQuaternion(body.turn);
    this.stretch();
    aim(bone('femur'), knee, shin, back);
    aim(bone('tibia'), shin, ankle, back);
    aim(bone('heel'), ankle, sole, back);
    aim(bone('toes'), sole, foot, UP);
  }

  /** Finds `shin`, the joint between thigh and shin, so that the leg just reaches the ankle. */
  private stretch() {
    const { femur, tibia } = this.plan;
    way.subVectors(ankle, knee);
    const far = clamp(way.length(), Math.abs(femur - tibia) + 0.03, (femur + tibia) * 0.997);
    way.normalize();
    ankle.copy(knee).addScaledVector(way, far);
    bend.addScaledVector(way, -bend.dot(way)).normalize();
    const share = (femur ** 2 + far ** 2 - tibia ** 2) / (2 * far);
    shin
      .copy(knee)
      .addScaledVector(way, share)
      .addScaledVector(bend, Math.sqrt(Math.max(0, femur ** 2 - share ** 2)));
  }
}

const [hip, knee, shin, ankle, sole, away, loose, way, bend, back, goal, drift] = Array.from({ length: 12 }, () => V3());
const [x, y, z] = [V3(), V3(), V3()];
const inverse = new THREE.Matrix4();
const tilt = new THREE.Quaternion();
/** Lays a bone from one point towards another. */
function aim(bone: number, from: THREE.Vector3, to: THREE.Vector3, above: THREE.Vector3) {
  x.subVectors(to, from).normalize();
  z.crossVectors(x, above).normalize();
  y.crossVectors(z, x);
  boneAt(bone).makeBasis(x, y, z).setPosition(from);
}

const legs = LEGS.map((plan, index) => new Leg(plan, index));
export function moveLegs(dt: number, t: number) {
  inverse.copy(boneAt(BONE.thorax)).invert();
  // How the air and her own turns push loose legs about, as she feels it.
  way.copy(body.velocity).multiplyScalar(-1.1).addScaledVector(body.acceleration, -0.45);
  drift.lerp(way.applyQuaternion(tilt.copy(body.turn).invert()), ease(6, dt));
  legs.forEach((leg) => leg.move(dt, t));
  legs.forEach((leg) => leg.place());
}
