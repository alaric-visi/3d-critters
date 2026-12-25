/** Fire, the heat it leaves in the boulder, smoke, and dust thrown up by the wings. */
import * as THREE from 'three';
import { FIRE_DIR, head, MOUTH_AT, NOSTRILS } from '../dragon';
import { comeAndGo, drag, dust, fire, type Particle, smoke, sparks, uFire } from '../particles';
import { blowGrass, boulderAt, boulderHeat, cliffRadius, summitHeight } from '../pinnacle';
import { scene } from '../scene';
import { ease, lerp, makeRng, TAU, V3 } from '../utils';
import { knockStones } from './stones';

const { rnd, rr } = makeRng(8117);
/** Flames a second. */
const FLAME_RATE = 840;
const SPARK_RATE = 55;
const BOULDER_RADIUS = 0.75;

const DUST = [0.62, 0.46, 0.36] as const;
const SOOT = [0.2, 0.18, 0.18] as const;
const HAZE = [0.34, 0.32, 0.32] as const;

const [at, v, jitter, mouth, ahead] = [V3(), V3(), V3(), V3(), V3()];

const glow = new THREE.PointLight(0xff8a30, 0, 22, 1.6);
scene.add(glow);

/** Counts out events at a steady rate, however long the frame. */
function ticker(rate: number) {
  let owed = 0;
  return (dt: number) => {
    owed += dt * rate;
    const n = Math.floor(owed);
    owed -= n;
    return n;
  };
}
const flamesDue = ticker(FLAME_RATE);
const sparksDue = ticker(SPARK_RATE);

/** Wings beating down on the summit: a ring of dust, stones knocked loose, and grass pressed flat. */
export function downdraught(centre: THREE.Vector3, strength: number) {
  for (let k = 0; k < Math.round(60 * strength); k++) {
    const a = rnd() * TAU;
    const r = rr(0.3, 3.2);
    const [x, z] = [centre.x + Math.cos(a) * r, centre.z + Math.sin(a) * r];
    if (Math.hypot(x, z) > cliffRadius(0, Math.atan2(z, x))) continue;
    v.set(Math.cos(a), 0, Math.sin(a)).multiplyScalar(rr(2, 5) * strength).setY(rr(0.3, 1.6));
    dust.emit(at.set(x, summitHeight(x, z) + 0.1, z), v, rr(0.35, 0.8), rr(1.5, 3), DUST);
  }
  knockStones(centre, strength);
  blowGrass(centre.x, centre.z, strength);
}

function breathe(dt: number, burning: boolean) {
  head.localToWorld(mouth.copy(MOUTH_AT));
  ahead.copy(FIRE_DIR).transformDirection(head.matrixWorld);
  if (burning) {
    const spray = (spread: number) => v.copy(ahead).add(jitter.set(rr(-spread, spread), rr(-spread, spread), rr(-spread, spread))).normalize();
    for (let n = flamesDue(dt); n > 0; n--) {
      spray(0.1).multiplyScalar(rr(8, 11));
      // Spread along the distance covered this frame, so the stream has no gaps.
      fire.emit(at.copy(mouth).addScaledVector(v, rnd() * dt), v, rr(0.25, 0.45), rr(0.45, 0.7));
    }
    for (let n = sparksDue(dt); n > 0; n--) sparks.emit(mouth, spray(0.22).multiplyScalar(rr(6, 12)), rr(0.02, 0.05), rr(0.6, 1.8));
    glow.position.copy(mouth).addScaledVector(ahead, 1.5);
  }
  glow.intensity = burning ? lerp(glow.intensity, 7 + Math.random() * 3, ease(40, dt)) : lerp(glow.intensity, 0, ease(6, dt));
  uFire.value.set(glow.position.x, glow.position.y, glow.position.z, glow.intensity / 8);
}

/** Flames splash off the boulder and spread over its surface, heating it. */
function splash({ at: p, velocity }: Particle) {
  const out = jitter.subVectors(p, boulderAt);
  const d = out.length();
  if (d >= BOULDER_RADIUS) return false;
  out.divideScalar(d);
  velocity.addScaledVector(out, -1.6 * velocity.dot(out));
  velocity.set(velocity.x * 0.35, Math.abs(velocity.y) * 0.3 + 1.2, velocity.z * 0.35);
  boulderHeat.value = Math.min(1, boulderHeat.value + 0.004);
  if (rnd() < 0.05) sparks.emit(p, v.copy(out).multiplyScalar(rr(1, 4)).setY(rr(1.5, 4.5)), rr(0.015, 0.04), rr(0.7, 1.9));
  return true;
}
function burn(p: Particle, dt: number) {
  const { at: here, velocity } = p;
  p.size += dt * 1.6;
  p.struck ||= splash(p);
  if (here.y < summitHeight(here.x, here.z) + 0.05 && Math.hypot(here.x, here.z) < 3) velocity.set(velocity.x * 0.6, Math.abs(velocity.y) * 0.2 + 0.8, velocity.z * 0.6);
  velocity.y += dt * 2.2;
  drag(p, dt, 1.2, 0.6);
  p.opacity = (1 - p.age) * 0.9;
  if (p.age > 0.9 && Math.random() < ease(5, dt)) smoke.emit(here, v.set(velocity.x * 0.3, 1.2, velocity.z * 0.3), 0.45, 2.2, SOOT);
}
function fly(p: Particle, dt: number) {
  p.velocity.y -= dt * 2.6;
  p.velocity.x += Math.sin(p.seed * 40 + p.age * 9) * dt * 3;
  drag(p, dt, 1.1, 0.5);
  const ground = summitHeight(p.at.x, p.at.z);
  if (p.at.y < ground && p.at.y > ground - 0.3 && Math.hypot(p.at.x, p.at.z) < 3) p.velocity.y = Math.abs(p.velocity.y) * 0.4;
}

/** The boulder slowly cools, smoking while it is hot. */
function cool(dt: number) {
  const heat = boulderHeat.value;
  boulderHeat.value = Math.max(0, heat - dt * 0.025);
  if (heat > 0.2 && Math.random() < dt * heat * 10)
    smoke.emit(at.copy(boulderAt).add(jitter.set(rr(-0.4, 0.4), 0.5, rr(-0.4, 0.4))), v.set(rr(-0.2, 0.2), rr(0.6, 1.2), rr(-0.2, 0.2)), rr(0.4, 0.8), 3, SOOT);
}

/** Seconds of smoke left in the nostrils after the fire. */
let smouldering = 0;
function smoulder(dt: number, topUp: boolean) {
  if (topUp) smouldering = 4;
  if (smouldering <= 0) return;
  smouldering -= dt;
  if (Math.random() >= dt * 8) return;
  for (const nostril of NOSTRILS) smoke.emit(head.localToWorld(at.copy(nostril)), v.set(rr(-0.1, 0.1), rr(0.4, 0.8), rr(-0.1, 0.1)).addScaledVector(ahead, 0.3), 0.18, 2.2, HAZE);
}

export function updateEffects(dt: number, breath: { fire: boolean; smoulder: boolean }) {
  breathe(dt, breath.fire);
  fire.update(dt, burn);
  sparks.update(dt, fly);
  cool(dt);
  smoulder(dt, breath.smoulder);
  smoke.update(dt, (p) => {
    p.size += dt * 0.9;
    drag(p, dt, 0.5, 0);
    p.velocity.x += dt * 0.3;
    p.opacity = comeAndGo(p.age, 0.42, 6);
  });
  dust.update(dt, (p) => {
    p.size += dt * 0.8;
    p.velocity.y -= dt * 0.4;
    drag(p, dt, 1.4, 1);
    p.opacity = comeAndGo(p.age, 0.5, 8);
  });
}
