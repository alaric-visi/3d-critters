/** The moth's part in the story: it flies in, struggles, is wound in silk and left hanging until the next one comes. */
import * as THREE from 'three';
import { moth, poseMoth, showMoth } from '../moth';
import { fresh, old } from '../moth/wrapping';
import { onSpoke, onWeb, pullPrey, ripple } from '../web';
import { TAU, V3, ease, makeRng, ramp, smooth } from '../utils';

const { rnd, rr } = makeRng(1931);

type PreyMode = 'gone' | 'flying' | 'stuck' | 'held';
export const prey = {
  mode: 'gone' as PreyMode,
  /** Seconds in this mode. */
  clock: 0,
  /** Where it is in the world. */
  at: V3(),
  /** 0 free, 1 wholly wound in silk. */
  wound: 0,
};
/** Way its head points in the plane of the web, and how far it has been rolled about its length. */
let angle = 0;
let roll = 0;
let flap = 1;
const FLIGHT = 2.2;
/** Height of its middle above the web. */
const ABOVE = 0.13;
const SIDEWAYS = Math.PI / 2;
let path = new THREE.CubicBezierCurve3(V3(), V3(), V3(), V3());

function go(mode: PreyMode) {
  prey.mode = mode;
  prey.clock = 0;
}

export function spawnPrey() {
  const [round, r] = [rnd() * TAU, rr(1.75, 2.45)];
  const hit = onSpoke(Math.cos(round) * r, Math.sin(round) * r, V3());
  const start = V3(hit.x + rr(-4, 4), hit.y + rr(1, 3), rr(4.5, 6.5));
  // Flutters about rather than flying straight.
  path = new THREE.CubicBezierCurve3(start, start.clone().add(V3(rr(-2.5, 2.5), rr(-1.5, 1.5), -1.5)), hit.clone().add(V3(rr(-1, 1), rr(-0.5, 0.8), 1.7)), hit.clone().setZ(ABOVE));
  // Comes to rest across the spokes, so that it can be rolled up from the hub.
  angle = round + SIDEWAYS * (rnd() < 0.5 ? 1 : -1) + rr(-0.25, 0.25);
  roll = flap = 0;
  prey.wound = 0;
  showMoth(true);
  go('flying');
}

/** Winds some more silk on, rolling it over. */
export function windPrey(share: number) {
  if (prey.mode !== 'held') go('held');
  prey.wound = Math.min(1, prey.wound + share);
  roll += share * 15;
}

/** Leaves the parcel in the web. */
export function leavePrey() {
  old.place.position.copy(fresh.place.position);
  old.place.quaternion.copy(fresh.place.quaternion);
  hanging.copy(prey.at);
  remains = 1;
  fresh.cover(0);
  showMoth(false);
  go('gone');
}
const hanging = V3();
/** How much of the last parcel is left. */
let remains = 0;

const [head, back, right, ahead] = [V3(), V3(0, 0, 1), V3(), V3()];
const [basis, lying, turn] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Quaternion()];
const LONG = V3(0, 0, 1);
/** Lies on the web, belly down before it is rolled. */
function layPrey() {
  onWeb(prey.at, ABOVE);
  head.set(Math.cos(angle), Math.sin(angle), 0);
  basis.makeBasis(right.crossVectors(back, head), back, head);
  lying.setFromRotationMatrix(basis).multiply(turn.setFromAxisAngle(LONG, roll));
}

const DOES: Record<PreyMode, (dt: number, t: number) => void> = {
  gone() {},
  flying(dt, t) {
    const s = smooth(Math.min(1, prey.clock / FLIGHT));
    path.getPoint(s, prey.at);
    const wander = ramp(1, 0.75, s);
    prey.at.x += 0.12 * wander * Math.sin(t * 7);
    prey.at.y += 0.1 * wander * Math.sin(t * 9 + 1);
    path.getPoint(Math.min(1, s + 0.03), ahead);
    moth.position.copy(prey.at);
    if (s < 0.9) moth.lookAt(ahead);
    else {
      layPrey();
      moth.quaternion.slerp(lying, ease(12, dt));
    }
    flap = 1;
    if (prey.clock < FLIGHT) return;
    ripple(prey.at.x, prey.at.y, 0.3);
    if (remains) remains = 0.999;
    go('stuck');
  },
  stuck(dt, t) {
    // Struggles in bursts that slowly weaken.
    const fighting = Math.sin(t * 1.9) + 0.4 * Math.sin(t * 5.3) > 0.15;
    flap += ((fighting ? 1 : 0.06) * (1 - 0.4 * ramp(1, 7, prey.clock)) - flap) * ease(9, dt);
    if (fighting && rnd() < dt * 4) ripple(prey.at.x, prey.at.y, 0.05);
    layPrey();
    moth.quaternion.slerp(lying, ease(12, dt)).multiply(turn.setFromAxisAngle(LONG, 0.03 * flap * Math.sin(t * 31)));
  },
  held(dt) {
    flap *= 1 - ease(5, dt);
    layPrey();
    moth.quaternion.slerp(lying, ease(12, dt));
  },
};

export function tickPrey(dt: number, t: number) {
  prey.clock += dt;
  DOES[prey.mode](dt, t);
  if (prey.mode !== 'gone') {
    const inWeb = prey.mode !== 'flying';
    moth.position.copy(prey.at);
    pullPrey(prey.at.x, prey.at.y, inWeb ? 0.05 * ramp(0, 0.3, prey.clock + (prey.mode === 'held' ? 1 : 0)) : 0);
    const folded = ramp(0.02, 0.4, prey.wound);
    moth.scale.setScalar(1 - 0.28 * folded);
    poseMoth(t, { flap, folded, flying: !inWeb });
    fresh.place.position.copy(moth.position);
    fresh.place.quaternion.copy(moth.quaternion);
    fresh.cover(prey.wound);
    // Nothing of the moth shows through a finished parcel.
    if (prey.wound >= 1) showMoth(false);
  } else pullPrey(0, 0, 0);
  // The last parcel comes apart once a new moth strikes.
  if (remains && remains < 1) remains = Math.max(0, remains - dt * 0.4);
  old.cover(remains);
  if (remains) old.place.position.copy(onWeb(hanging, ABOVE));
}
