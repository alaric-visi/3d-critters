/** Maths helpers and seeded random streams. */
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const SIDES = [-1, 1] as const;

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** A point given for the right side, moved to side `s`: 1 right, -1 left. */
export const mirrored = (s: number, { x, y, z }: THREE.Vector3) => V3(s * x, y, z);
/** Unit vector at height `y`, turned by `angle` around the vertical. */
function onSphere(y: number, angle: number) {
  const ring = Math.sqrt(1 - y * y);
  return V3(ring * Math.cos(angle), y, ring * Math.sin(angle));
}
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
/** 0 at `a`, 1 at `b`, eased between and held beyond. */
export const ramp = (a: number, b: number, x: number) => smooth((x - a) / (b - a));
export const bell = (x: number, width: number) => Math.exp(-((x / width) ** 2));
/** Fraction of the way to a target after `dt` seconds, independent of frame rate. */
export const ease = (rate: number, dt: number) => 1 - Math.exp(-dt * rate);
/** The same angle, between -PI and PI. */
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** A number that follows a target with some weight: it gathers speed and slows down again, without overshooting. */
export class Follower {
  private rate = 0;
  constructor(public value = 0) {}
  /** `pace` is roughly how many times a second it could get there. */
  follow(target: number, pace: number, dt: number) {
    const omega = pace * 4;
    const gap = this.value - target;
    const pull = (this.rate + omega * gap) * dt;
    const left = Math.exp(-omega * dt);
    this.rate = (this.rate - omega * pull) * left;
    return (this.value = target + (gap + pull) * left);
  }
}
/** Three of them, for a point. */
export class PointFollower {
  private readonly axes: readonly [Follower, Follower, Follower];
  constructor(readonly value: THREE.Vector3) {
    this.axes = [new Follower(value.x), new Follower(value.y), new Follower(value.z)];
  }
  follow(target: THREE.Vector3, pace: number, dt: number) {
    const [x, y, z] = this.axes;
    return this.value.set(x.follow(target.x, pace, dt), y.follow(target.y, pace, dt), z.follow(target.z, pace, dt));
  }
}

/** Names the options that are on, as the switches a shader is compiled with. */
export const switches = (options: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(options).flatMap(([name, on]) => (on ? [[name, '']] : [])));

export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

type Rgb = readonly [r: number, g: number, b: number];
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** A colour as turns of the wheel, saturation and lightness, all as displayed. */
export interface Tint {
  hue: number;
  sat: number;
  light: number;
}
export function tint(hex: number): Tint {
  const { h, s, l } = new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 });
  // Reds sit just below zero rather than just below one, so they blend with orange the short way.
  return { hue: h > 0.75 ? h - 1 : h, sat: s, light: l };
}
export const mixTint = (a: Tint, b: Tint, t: number): Tint => ({
  hue: lerp(a.hue, b.hue, t),
  sat: lerp(a.sat, b.sat, t),
  light: lerp(a.light, b.light, t),
});

export interface Rng {
  /** Uniform in 0..1. */
  rnd(): number;
  /** Uniform between two values. */
  rr(a: number, b: number): number;
  /** Random unit vector. */
  dir(): THREE.Vector3;
  pick<T>(from: readonly T[]): T;
}

/** Each module owns a stream, so changing one part of the scene never reshuffles another. */
export function makeRng(seed: number): Rng {
  let state = seed;
  const rnd = () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
  const rr = (a: number, b: number) => a + (b - a) * rnd();
  const dir = () => onSphere(rr(-1, 1), rnd() * TAU);
  return { rnd, rr, dir, pick: (from) => from[Math.floor(rnd() * from.length)] };
}
