/** The front of the body: a granular shield with its eyes, the jaws under its front edge, and the bases of the limbs beneath. */
import * as THREE from 'three';
import { dim, mixPaint } from '../finish';
import { Part, aim, ball, between, capped, grid, group, loft, scatter, sweep } from '../geometry';
import type { Hair } from '../hair';
import { cells, fbm } from '../noise';
import { mirrorLimb } from '../skin';
import { SIDES, V3, bell, clamp, lerp, makeRng, mirrored, ramp } from '../utils';
import { addShaft, addSpine } from './limbs';
import { HIPS } from './plan';
import { COLOURS, body, skin } from './rig';

const rng = makeRng(2211);
const { rr } = rng;

const FRONT = 1.27;
const REAR = 0.25;
/** Middle of the mound that carries the main eyes. */
const MOUND = V3(0, 0, 0.84);
const lumps = cells(17, 23, 5);
const swells = fbm(4, 5, 3, 9);

/** A point on the shield. `u` runs from back to front, `across` from -1 to 1. */
function shield(u: number, across: number) {
  const side = Math.abs(across);
  const s = Math.sign(across) || 1;
  const corner = ramp(0.86, 1, u);
  const w = (0.468 - 0.115 * u ** 1.7 + 0.012 * Math.sin(Math.PI * u)) * (1 - 0.24 * corner * corner);
  const a = Math.min(1, side / 0.94) * (Math.PI / 2);
  // The outer edge rolls under.
  const under = ramp(0.94, 1, side);
  const x = w * Math.sin(a) - 0.045 * under;
  // The front edge is hollowed in the middle, and everything curves back towards the sides.
  const z = lerp(REAR, FRONT, u) - (0.055 * bell(x, 0.085) + 0.045 * (x / w) ** 2) * ramp(0.75, 1, u) + 0.035 * (x / w) ** 2 * ramp(0.2, 0, u);
  let y = lerp(0.225, 0.155, u) * Math.cos(a) ** 0.62 - 0.03 - 0.03 * under - 0.05 * ramp(0.93, 1, u) * (1 - 0.4 * side);
  const away = Math.hypot(x / 0.095, (z - MOUND.z) / 0.11);
  y += 0.05 * bell(away, 0.95);
  // Furrows: one down the middle, broken by the mound, and curved ones spreading out behind and in front of it.
  const middle = bell(x, 0.013) * ramp(0.75, 1.3, away) * ramp(0, 0.06, u) * ramp(1, 0.94, u);
  const behind = bell(x - (0.04 + 0.62 * Math.max(0, 0.5 - u) ** 0.8), 0.02) * ramp(0.52, 0.44, u) * ramp(0.0, 0.1, u);
  const ahead = bell(x - (0.1 + 0.55 * Math.max(0, u - 0.62)), 0.018) * ramp(0.62, 0.7, u) * ramp(0.97, 0.88, u);
  // Beaded ridges beside the furrows.
  const beads = 0.6 + 0.4 * Math.cos(u * 150);
  const ridge = (bell(x - (0.085 + 0.62 * Math.max(0, 0.5 - u) ** 0.8), 0.014) * ramp(0.54, 0.46, u) + bell(x - (0.06 + 0.1 * Math.max(0, u - 0.6)), 0.012) * ramp(0.66, 0.74, u) * ramp(0.98, 0.93, u)) * beads;
  const lump = Math.sqrt(Math.max(0, 1 - (lumps.near(u, 0.5 + across * 0.5) / 0.34) ** 2)) * ramp(0.6, 1, away) * ramp(0.95, 0.8, side);
  const furrow = Math.max(middle, 0.9 * behind, 0.7 * ahead);
  y += 0.012 * ridge + 0.0065 * lump + 0.016 * (swells(u, 0.5 + across * 0.45) - 0.5) - 0.021 * furrow;
  return { point: V3(s * x, y, z), furrow, ridge };
}
/** Where a point of the shield is and the way it faces. */
function onShield(u: number, across: number) {
  const e = 0.004;
  const at = (du: number, da: number) => shield(clamp(u + du, 0, 1), across + da).point;
  const normal = at(e, 0).sub(at(-e, 0)).cross(at(0, -e).sub(at(0, e))).normalize();
  return { point: at(0, 0), normal: normal.y < 0 ? normal.negate() : normal };
}

const part = new Part({ rough: 0.3, coat: 0.8 });
const hairs: Hair[] = [];

const plate = grid(88, 112, (u, v) => shield(u, 2 * v - 1).point);
hairs.push(
  ...scatter(plate, 210, rng, (_p, n) => n.y > -0.1).map(({ point, normal }) => ({
    root: point,
    out: normal,
    dir: normal.clone().multiplyScalar(rr(0.7, 1.3)).add(V3(0, 0, 0.7)),
    length: rr(0.02, 0.055),
    radius: 0.0014,
    colour: COLOURS.hair,
  })),
);
part.add(plate, ({ x, y, z }, _n, uv) => {
  const { furrow, ridge } = shield(uv.x, 2 * uv.y - 1);
  const side = Math.abs(2 * uv.y - 1);
  const around = Math.hypot(x / 0.1, (z - MOUND.z) / 0.12);
  const edge = Math.max(ramp(0.82, 0.97, side), ramp(0.94, 1, uv.x));
  const tone = mixPaint(COLOURS.carapace, COLOURS.trim, 0.6 * edge + 0.2 * ridge);
  return { ...tone, light: tone.light * (1 - 0.6 * furrow) * lerp(0.35, 1, ramp(0.5, 1.4, around)), open: (1 - 0.65 * furrow) * ramp(-0.12, 0.02, y) * (1 - 0.6 * ramp(0.03, 0, uv.x)) };
});

/* ---------- eyes ---------- */

const EYE = { ...COLOURS.eye, rough: 0.05, coat: 1, relief: 0 };
/** A glossy bead in a raised dark socket. */
function addEye(at: THREE.Vector3, facing: THREE.Vector3, size: number) {
  const place = aim(at, facing);
  part.add(new THREE.TorusGeometry(size * 0.93, size * 0.24, 7, 20), { ...dim(COLOURS.carapace, 0.4), rough: 0.35, relief: 0.4 }, place);
  part.add(ball(size, size, size * 0.86, 12, 18), EYE, place);
}
SIDES.forEach((s) => {
  addEye(V3(s * 0.046, 0.189, MOUND.z + 0.018), V3(s * 0.8, 0.62, 0.3), 0.036);
  // Three small ones at each front corner.
  [
    [0.945, 0.62, 0.0205],
    [0.905, 0.71, 0.018],
    [0.865, 0.78, 0.0145],
  ].forEach(([u, across, size]) => {
    const { point, normal } = onShield(u, s * across);
    addEye(point.addScaledVector(normal, size * 0.1), normal.add(V3(s * 0.7, 0, 0.35)), size);
  });
});

/* ---------- underside ---------- */

part
  .add(ball(0.36, 0.085, 0.47, 20, 32), { ...COLOURS.membrane, rough: 0.6, coat: 0.2, open: 0.45 }, V3(0, -0.075, 0.76))
  // The breastplate between the legs.
  .add(ball(0.055, 0.03, 0.1, 12, 18), { ...COLOURS.sternite, open: 0.6 }, V3(0, -0.165, 0.56));
SIDES.forEach((s) => {
  HIPS.forEach((hip, pair) => {
    // The fixed first piece of each leg, fanning out from the middle of the chest.
    const coxa = new Part({ rough: 0.34, coat: 0.6 });
    const [from, to] = [V3(s * 0.05, -0.13, 0.62 + 0.55 * (hip.z - 0.72)), mirrored(s, hip)];
    addShaft(coxa, { length: from.distanceTo(to) + 0.03, tall: 0.058, wide: 0.088 - 0.004 * pair, colour: dim(COLOURS.sternite, 0.85), taper: 0.1, keels: [{ at: 2.4, height: 0.08, beads: 12 }], rings: 14, sides: 14 });
    skin.attach({ shape: coxa.geometry().applyMatrix4(between(from, to)) }, body);
  });
  const shoulder = new Part({ rough: 0.32, coat: 0.7 });
  const [from, to] = [V3(s * 0.12, -0.075, 0.95), V3(s * 0.31, 0.005, 1.11)];
  addShaft(shoulder, { length: from.distanceTo(to) + 0.05, tall: 0.088, wide: 0.1, colour: dim(COLOURS.palp, 0.9), taper: -0.05, swell: 0.2, keels: [{ at: 0.9, height: 0.07, beads: 7 }], sides: 30 });
  skin.attach({ shape: shoulder.geometry().applyMatrix4(between(from, to)) }, body);
});
skin.attach({ shape: part.geometry(), hairs }, body);

/* ---------- jaws ---------- */

/** Turns something that lies along +X to point forwards. */
const forwards = (g: THREE.BufferGeometry) => g.rotateY(-Math.PI / 2);

/** A stout little claw: a swollen hand ending in a fixed finger on its outer side. Right side, reaching along +Z. */
function jawHand() {
  const hand = new Part({ rough: 0.3, coat: 0.8, relief: 0.4 });
  const swell = capped((t) => 0.066 * Math.sin(Math.PI * (0.2 + 0.62 * t)) ** 0.6, 0.12, 0.12);
  hand.add(forwards(loft((t) => ({ x: 0.2 * t, tall: swell(t) * 0.95, wide: swell(t) }), { rings: 26, sides: 28 })), ({ z }) => ({
    ...mixPaint(COLOURS.jaw, COLOURS.finger, 0.7 * ramp(0.13, 0.19, z)),
    // Dark net-like marbling.
    light: lerp(COLOURS.jaw.light, COLOURS.finger.light, 0.6 * ramp(0.13, 0.19, z)),
    glow: COLOURS.jaw.glow,
  }));
  const finger = new THREE.CatmullRomCurve3([V3(0.026, 0.008, 0.16), V3(0.036, 0.006, 0.215), V3(0.024, -0.012, 0.265), V3(0.0, -0.032, 0.286)]);
  hand.add(sweep(finger, capped((t) => 0.025 * (1 - 0.82 * t), 0.06, 0.05), { rings: 18, sides: 14 }), { ...COLOURS.finger, rough: 0.22, coat: 1, relief: 0 });
  [0.3, 0.5, 0.7].forEach((t) => addSpine(hand, finger.getPointAt(t).add(V3(-0.012, -0.004, 0)), V3(-1, -0.3, 0.3), 0.024, 0.009));
  const fur = Array.from({ length: 46 }, (): Hair => {
    const root = V3(rr(-0.05, 0.03), rr(-0.045, 0.045), rr(0.08, 0.19));
    return { root, out: V3(root.x, root.y, 0.02), dir: V3(-0.6, -0.5, 1), length: rr(0.03, 0.065), radius: 0.0013, colour: COLOURS.hair };
  });
  return { shape: hand.geometry(), hairs: fur };
}
function jawFinger() {
  const part = new Part({ rough: 0.22, coat: 1, relief: 0 });
  const curve = new THREE.CatmullRomCurve3([V3(0, 0, -0.012), V3(-0.012, -0.004, 0.05), V3(-0.004, -0.018, 0.1), V3(0.022, -0.034, 0.122)]);
  part.add(sweep(curve, capped((t) => 0.021 * (1 - 0.8 * t), 0.08, 0.05), { rings: 18, sides: 14 }), COLOURS.finger);
  [0.4, 0.6, 0.78].forEach((t) => addSpine(part, curve.getPointAt(t).add(V3(0.01, -0.004, 0)), V3(1, -0.3, 0.3), 0.021, 0.008));
  return { shape: part.geometry() };
}
const [hand, finger] = [jawHand(), jawFinger()];
/** Left then right. */
export const jaws = SIDES.map((s) => {
  const base = group(body, V3(s * 0.072, 0.012, 1.13));
  const tip = group(base, V3(-s * 0.022, -0.012, 0.165));
  const own = s > 0 ? [hand, finger] : [mirrorLimb(hand, 'x'), mirrorLimb(finger, 'x')];
  skin.attach(own[0], base).attach(own[1], tip);
  return { s, base, tip, z: base.position.z };
});
