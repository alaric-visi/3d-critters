/**
 * ROUTE
 * The shortest way over the ground from one place and heading to another without turning tighter than `radius`:
 * an arc, a straight line and another arc. A broad flat body can follow it without folding.
 */
import { TAU } from './utils';

export interface Stand {
  x: number;
  z: number;
  heading: number;
}
/** A turn is 1 or -1: which way the heading changes. Angles are how far it turns. */
interface Leg {
  turn: number;
  length: number;
}

const wrap = (angle: number) => ((angle % TAU) + TAU) % TAU;

export class Route {
  private legs: Leg[] = [];
  length = Infinity;

  constructor(private readonly from: Stand, to: Stand, private readonly radius: number) {
    for (const first of [1, -1]) for (const last of [1, -1]) this.consider(first, last, to);
  }

  /** Keeps this pair of turns if it makes the shortest route so far. */
  private consider(first: number, last: number, to: Stand) {
    const { from, radius } = this;
    const dx = to.x - last * radius * Math.sin(to.heading) - (from.x - first * radius * Math.sin(from.heading));
    const dz = to.z + last * radius * Math.cos(to.heading) - (from.z + first * radius * Math.cos(from.heading));
    const apart = Math.hypot(dx, dz);
    const crossing = first === last ? 0 : 2 * radius;
    if (apart < crossing || apart === 0) return;
    const heading = Math.atan2(dz, dx) + first * Math.asin(crossing / apart);
    const legs = [
      { turn: first, length: radius * wrap(first * (heading - from.heading)) },
      { turn: 0, length: Math.sqrt(apart ** 2 - crossing ** 2) },
      { turn: last, length: radius * wrap(last * (to.heading - heading)) },
    ];
    const length = legs.reduce((sum, leg) => sum + leg.length, 0);
    if (length < this.length) Object.assign(this, { legs, length });
  }

  /** Where the route has got to after `s`. */
  at(s: number): Stand {
    let { x, z, heading } = this.from;
    let left = s;
    for (const { turn, length } of this.legs) {
      const go = Math.min(left, length);
      const onward = heading + (turn * go) / this.radius;
      if (turn) {
        x += turn * this.radius * (Math.sin(onward) - Math.sin(heading));
        z -= turn * this.radius * (Math.cos(onward) - Math.cos(heading));
      } else {
        x += Math.cos(heading) * go;
        z += Math.sin(heading) * go;
      }
      heading = onward;
      left -= go;
    }
    return { x, z, heading };
  }
}
