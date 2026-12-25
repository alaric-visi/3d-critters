/** Skull, jaw, teeth, horns and frill. Local +z is the way the dragon looks, with the origin inside the skull. */
import * as THREE from 'three';
import { bell, clamp, DEG, elevation, lerp, profile, ramp, SIDES, TAU, UP, V3 } from '../utils';
import { CREASE, FIN, HORN, MOUTH, SCALE, TONGUE, TOOTH } from './paints';
import { pose, root } from './pose';
import { addChain, setFrame } from './rig';
import { type Paint, Sculpture, shade, type Surface } from './sculpt';
import { stationAt } from './spine';

/** Where fire leaves, and which way. */
export const MOUTH_AT = V3(0, -0.12, 1.15);
export const FIRE_DIR = V3(0, -0.02, 1);
export const NOSTRILS = SIDES.map((side) => V3(side * 0.11, 0.09, 1.1));

/** Two frames side by side, so skin at the corner of the mouth can stretch from one to the other. */
const face = addChain(2);
const SKULL = face.first;
const JAW = face.first + 1;
const HINGE = V3(0, -0.12, -0.05);

/* ---------- form ---------- */

const NOSE = 1.25;
const NAPE = -0.52;
const skullWidth = profile([NAPE, 0.16], [-0.3, 0.27], [0, 0.325], [0.2, 0.31], [0.4, 0.235], [0.6, 0.185], [0.85, 0.165], [1.05, 0.165], [1.17, 0.145], [1.225, 0.1], [NOSE, 0.03]);
const skullTop = profile([NAPE, 0.1], [-0.3, 0.24], [0, 0.29], [0.25, 0.26], [0.45, 0.185], [0.7, 0.125], [0.95, 0.12], [1.1, 0.12], [1.19, 0.085], [1.23, 0.035], [NOSE, -0.03]);
const skullBase = profile([NAPE, -0.12], [-0.25, -0.2], [0, -0.17], [0.25, -0.12], [0.6, -0.1], [1.1, -0.12], [1.2, -0.115], [NOSE, -0.055]);
const jawWidth = profile([-0.24, 0.16], [0, 0.255], [0.25, 0.215], [0.55, 0.155], [0.9, 0.135], [1.06, 0.1], [1.15, 0.02]);
const jawTop = profile([-0.24, -0.06], [0, -0.13], [0.3, -0.125], [0.9, -0.125], [1.15, -0.13]);
const jawBase = profile([-0.24, -0.16], [0, -0.27], [0.3, -0.25], [0.7, -0.205], [1.0, -0.2], [1.15, -0.15]);

const EYE = { x: 0.245, y: 0.125, z: 0.31, r: 0.1 };

/** Brows, sockets, cheeks, nostrils and lips: how far the skin stands out here. */
function features(y: number, z: number, high: number) {
  const eye = Math.hypot((z - EYE.z) * 0.85, y - EYE.y);
  return (
    0.075 * bell(z - 0.24, 0.2) * bell(high - 52, 13) + // brow
    0.028 * bell(eye - 0.098, 0.022) - // eyelid
    0.05 * bell(eye, 0.06) +
    0.045 * bell(z + 0.06, 0.17) * bell(high + 12, 26) + // cheek
    0.02 * bell(z - 0.62, 0.16) * bell(high - 8, 16) + // muscle along the muzzle
    0.022 * bell(high - 90, 13) * ramp(0.2, 0.6, z) + // bridge of the nose
    0.042 * bell(z - 1.08, 0.075) * bell(high - 42, 20) - // nostril
    0.06 * bell(z - 1.11, 0.026) * bell(high - 36, 9) +
    0.017 * bell(high + 40, 9) * ramp(-0.05, 0.15, z) * (1 + 0.45 * Math.sin(z * 46)) // lip
  );
}

/** Rounded box from side, top and bottom outlines. */
function loft(frame: number, from: number, to: number, width: (z: number) => number, top: (z: number) => number, base: (z: number) => number, bumps: (y: number, z: number, high: number) => number): Surface {
  const boxy = (x: number) => Math.sign(x) * Math.abs(x) ** 0.84;
  return (t, a, lift) => {
    const z = lerp(from, to, clamp(t, 0, 1));
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [high, low] = [top(z), base(z)];
    const y = (high + low) / 2 + ((high - low) / 2) * boxy(s);
    const out = bumps(y, z, elevation(a)) + lift;
    return { frame, x: width(z) * boxy(c) + c * out, y: y + s * out, z, rest: 0 };
  };
}
const skull = loft(SKULL, NOSE, NAPE, skullWidth, skullTop, skullBase, features);
const jaw = loft(JAW, 1.15, -0.24, jawWidth, jawTop, jawBase, (_, z, high) => 0.014 * bell(high - 38, 10) * (1 + 0.4 * Math.sin(z * 46)) + 0.02 * bell(high + 30, 25) * bell(z, 0.15));
const skullZ = (t: number) => lerp(NOSE, NAPE, t);
const jawZ = (t: number) => lerp(1.15, -0.24, t);

/* ---------- colour ---------- */

function facePaint(z: number, high: number): Paint {
  const crown = ramp(15, 80, high);
  return { ...SCALE, hue: SCALE.hue + 0.02 - 0.07 * crown + 0.1 * ramp(0.4, 1.2, z), light: SCALE.light * (1.1 - 0.45 * crown), film: 0.65 };
}

/* ---------- parts ---------- */

function skin(sculpture: Sculpture) {
  sculpture.skin(skull, 150, 88, [1.8, 1.6], (t, a) => {
    const [z, high] = [skullZ(t), elevation(a)];
    if (high < -52 && z > -0.02) return shade(MOUTH, 0.8, 0.8 + 0.25 * Math.sin(z * 60));
    const nostril = bell(z - 1.11, 0.03) * bell(high - 36, 11);
    const lip = bell(high + 42, 8) * ramp(0, 0.1, z);
    const crease = { ...CREASE, ...facePaint(z, high), light: lerp(0.24, 0.13, lip), grain: 1, rough: 0.5 };
    return shade(crease, 1 - 0.95 * nostril);
  });
  sculpture.skin(jaw, 96, 64, [1.4, 1.2], (t, a) => {
    const [z, high] = [jawZ(t), elevation(a)];
    if (high > 48) return shade(MOUTH, 0.8);
    return { ...CREASE, ...facePaint(z, -20), light: high < -35 ? 0.42 : 0.22, grain: 1, rough: 0.5 };
  });
  // The corners of the mouth, stretched between skull and jaw.
  for (const side of SIDES)
    sculpture.sheet(10, 8, 0.012, (u, v, out) => {
      const z = lerp(-0.12, 0.2, u);
      const inward = 0.05 * Math.sin(v * Math.PI);
      const x = lerp(skullWidth(z) * 0.93, jawWidth(z) * 0.95, v) - inward + out * side;
      return {
        spot: { frame: SKULL + v, x: x * side, y: lerp(skullBase(z) + 0.05, jawTop(z) - 0.04, v), z: z - 0.1 * inward, rest: 0 },
        paint: shade(MOUTH, 0.6 + 0.4 * u, 0.7),
        uv: [u * 0.3, v * 0.3],
      };
    });
}

function scales(sculpture: Sculpture) {
  sculpture.scales(skull, {
    around: 46,
    pitch: (t) => 0.011 + 0.008 * ramp(0.15, 0.6, t),
    from: 0.035,
    to: 0.96,
    long: 1.8,
    wide: 1.08,
    lift: (t) => 0.007 + 0.008 * t,
    keel: 0.7,
    paint: (t, a) => {
      const [z, high] = [skullZ(t), elevation(a)];
      const y = lerp(skullBase(z), skullTop(z), (Math.sin(a) + 1) / 2);
      const nearEye = Math.hypot((z - EYE.z) * 0.85, y - EYE.y) < 0.1 && high > -20 && high < 60;
      const nearNostril = Math.abs(z - 1.11) < 0.045 && Math.abs(high - 36) < 17;
      return high < -34 || nearEye || nearNostril ? null : facePaint(z, high);
    },
  });
  sculpture.scales(jaw, {
    around: 34,
    pitch: (t) => 0.017 + 0.008 * t,
    from: 0.05,
    to: 0.95,
    long: 1.8,
    wide: 1.08,
    lift: () => 0.009,
    keel: 0.5,
    paint: (t, a) => {
      const high = elevation(a);
      if (high > 26) return null;
      const under = ramp(-20, -55, high);
      return { ...facePaint(jawZ(t), -20), light: lerp(0.46, 0.62, under), sat: lerp(0.85, 0.6, under) };
    },
  });
}

function teeth(sculpture: Sculpture) {
  const tooth = (frame: number, x: number, y: number, z: number, size: number, dir: number) => {
    const path = [V3(x, y - dir * 0.02, z), V3(x * 1.03, y + dir * size * 0.5, z + size * 0.04), V3(x * 1.0, y + dir * size, z - size * 0.28)];
    sculpture.spike(frame, path, (t) => (0.011 + size * 0.1) * Math.pow(1 - t, 0.7) + 0.001, (t) => shade({ ...TOOTH, hue: lerp(0.07, 0.13, t) }, 0.5 + 0.5 * t, lerp(0.62, 1.05, t)), { nt: 7, na: 7 });
    // Gum.
    sculpture.spike(frame, [V3(x, y - dir * 0.03, z), V3(x, y + dir * 0.005, z), V3(x, y + dir * 0.018, z)], (t) => (0.022 + size * 0.08) * Math.sqrt(1 - t * t * 0.9), () => MOUTH, { nt: 4, na: 7 });
  };
  const FANGS = [0.6, 1.5, 1.75, 1.0, 0.7];
  for (const side of SIDES) {
    for (let k = 0; k < 15; k++) {
      const z = lerp(1.14, 0.2, k / 14);
      tooth(SKULL, side * skullWidth(z) * 0.83, skullBase(z) + 0.012, z, 0.085 * (FANGS[k] ?? (k % 3 === 1 ? 0.95 : 0.6)), -1);
    }
    for (let k = 0; k < 13; k++) {
      const z = lerp(1.07, 0.24, k / 12);
      tooth(JAW, side * jawWidth(z) * 0.8, jawTop(z) - 0.004, z, 0.075 * ([0.7, 1.5, 0.8][k] ?? (k % 3 === 2 ? 0.95 : 0.6)), 1);
    }
  }
}

function tongue(sculpture: Sculpture) {
  const lay = (points: THREE.Vector3[], wide: number, tip: number) =>
    sculpture.spike(JAW, points, (t) => lerp(wide, tip, t), (t) => shade(TONGUE, 0.7 + 0.3 * t), { nt: 14, na: 12, flatten: 2.3 });
  lay([V3(0, -0.12, 0), V3(0, -0.085, 0.35), V3(0, -0.09, 0.7)], 0.05, 0.02);
  for (const side of SIDES) lay([V3(side * 0.008, -0.09, 0.66), V3(side * 0.025, -0.075, 0.8), V3(side * 0.07, -0.05, 0.93)], 0.016, 0.003);
}

function horns(sculpture: Sculpture) {
  const horn = (points: [number, number, number][], girth: number, rings: number, frame = SKULL) =>
    SIDES.forEach((side) =>
      sculpture.spike(frame, points.map(([x, y, z]) => V3(side * x, y, z)), (t) => girth * Math.pow(1 - t, 0.85) + 0.003, (t) => shade({ ...HORN, light: lerp(0.4, 0.7, Math.min(1, t * 1.6)) * (t > 0.85 ? 0.7 : 1) }, 1), {
        rings,
        nt: rings * 4 + 8,
        na: 14,
      }),
    );
  // The great swept pair, then a crown of smaller ones, brow spikes, cheek horns and a beard of spikes under the jaw.
  horn([[0.17, 0.17, -0.06], [0.3, 0.44, -0.42], [0.38, 0.55, -0.95], [0.3, 0.42, -1.45], [0.18, 0.48, -1.78]], 0.115, 20);
  horn([[0.08, 0.2, -0.22], [0.13, 0.36, -0.5], [0.15, 0.4, -0.86]], 0.055, 9);
  horn([[0.26, 0.1, -0.22], [0.42, 0.22, -0.5], [0.47, 0.24, -0.82]], 0.055, 9);
  horn([[0.27, -0.04, -0.12], [0.5, -0.0, -0.4], [0.6, 0.1, -0.72]], 0.055, 9);
  for (let k = 0; k < 4; k++) horn([[0.2 - k * 0.012, 0.24 + 0.015 * k, 0.36 - k * 0.11], [0.225, 0.31 + 0.02 * k, 0.32 - k * 0.12], [0.24, 0.35 + 0.03 * k, 0.22 - k * 0.14]], 0.02 + 0.004 * k, 3);
  for (let k = 0; k < 5; k++) {
    const z = 0.1 + k * 0.15;
    const [x, y] = [jawWidth(z) * 0.62, jawBase(z) + 0.045];
    horn([[x, y, z], [x + 0.03, y - 0.07, z - 0.05], [x + 0.045, y - 0.14 + k * 0.012, z - 0.15]], 0.026 - 0.002 * k, 3, JAW);
  }
  sculpture.spike(SKULL, [V3(0, 0.1, 0.98), V3(0, 0.2, 0.97), V3(0, 0.27, 0.9)], (t) => 0.034 * (1 - t) + 0.002, () => HORN, { rings: 4, nt: 14 });
}

/** A webbed fan on spines behind each cheek. */
function frill(sculpture: Sculpture) {
  const RAYS = 6;
  const at = (side: number, u: number, r: number, out: number) => {
    const lean = lerp(-62, 48, u) * DEG;
    const spread = 0.62 + 0.12 * Math.sin(u * Math.PI);
    return V3(side * (0.24 + r * spread * 0.62 + out * 0.8), -0.02 + 0.12 * u + Math.sin(lean) * r, -0.2 - Math.cos(lean) * r * 0.78 + out * 0.6);
  };
  const reach = (u: number) => 0.44 + 0.14 * Math.sin(u * Math.PI);
  for (const side of SIDES) {
    sculpture.sheet((RAYS - 1) * 6, 10, 0.01, (u, v, out) => {
      const between = Math.abs(Math.sin(u * (RAYS - 1) * Math.PI));
      const p = at(side, u, 0.04 + v * reach(u) * (1 - 0.2 * between), out * side + 0.02 * between * v);
      return {
        spot: { frame: SKULL, x: p.x, y: p.y, z: p.z, rest: 0 },
        paint: shade({ ...FIN, hue: FIN.hue - 0.08 + 0.2 * v, film: 1 }, 0.55 + 0.45 * v, 0.6 + 0.6 * v),
        uv: [u * 1.2, v * 0.7],
      };
    });
    for (let k = 0; k < RAYS; k++) {
      const u = k / (RAYS - 1);
      const path = [0.02, 0.4, 0.8, 1.12].map((f) => at(side, u, f * reach(u), 0));
      sculpture.spike(SKULL, path, (t) => 0.017 * (1 - t) + 0.002, (t) => shade({ ...HORN, film: 0.3 }, 1, 0.8 + 0.3 * t), { nt: 10, na: 6 });
    }
  }
}

/** Two eyeballs, as a piece of their own: `eyeMaterial` paints them. */
export function buildEyes(sculpture: Sculpture) {
  const outwards = V3();
  const [across, tall] = [V3(), V3()];
  for (const side of SIDES)
    sculpture.grid(
      22,
      32,
      (u, v) => {
        const polar = u * 1.65;
        const turn = v * TAU;
        outwards.set(side * 0.86, 0.12, 0.5).normalize();
        across.crossVectors(UP, outwards).normalize();
        tall.crossVectors(outwards, across);
        const [x, y] = [Math.sin(polar) * Math.cos(turn), Math.sin(polar) * Math.sin(turn)];
        const p = V3(side * (EYE.x - 0.03), EYE.y, EYE.z).addScaledVector(outwards, Math.cos(polar) * EYE.r).addScaledVector(across, x * EYE.r).addScaledVector(tall, y * EYE.r);
        return { spot: { frame: SKULL, x: p.x, y: p.y, z: p.z, rest: 0 }, paint: TOOTH, uv: [x, y] };
      },
    );
}

export function buildHead(sculpture: Sculpture) {
  skin(sculpture);
  scales(sculpture);
  teeth(sculpture);
  tongue(sculpture);
  horns(sculpture);
  frill(sculpture);
}

/* ---------- movement ---------- */

/** The head's own place, turned by `aimHead`. */
export const head = new THREE.Group();
root.add(head);
/** Where the head turns: `aim` above 0 pulls it round to face `target`, in the world. */
export const gaze = { yaw: 0, pitch: 0, aim: 0, target: V3() };

const matrix = new THREE.Matrix4();
const turnTo = new THREE.Quaternion();
const [x, y, z] = [V3(), V3(), V3()];
/** Faces along `z`, as upright as `up` allows. */
function facing(up: THREE.Vector3, out: THREE.Quaternion) {
  x.crossVectors(up, z).normalize();
  y.crossVectors(z, x);
  return out.setFromRotationMatrix(matrix.makeBasis(x, y, z));
}

export function aimHead() {
  const { at, ahead, up } = stationAt(0);
  z.copy(ahead);
  facing(up, head.quaternion);
  head.position.copy(at).addScaledVector(ahead, 0.15);
  // Keep the head near level however steep the neck is, then look about.
  head.rotateY(gaze.yaw);
  head.rotateX(Math.asin(clamp(ahead.y, -1, 1)) + 0.12 * pose.perched + gaze.pitch);
  head.scale.setScalar(1.05);
  if (gaze.aim > 0.001) {
    root.updateMatrixWorld(true);
    z.copy(gaze.target);
    root.worldToLocal(z).sub(head.position).normalize();
    head.quaternion.slerp(facing(UP, turnTo), gaze.aim);
  }
  // Effects ask the head where its mouth and nostrils are.
  head.updateMatrixWorld(true);
  frameHead();
}

const open = new THREE.Quaternion();
const RIGHT = V3(1, 0, 0);
function frameHead() {
  const axes = (q: THREE.Quaternion) => {
    x.set(1, 0, 0).applyQuaternion(q);
    y.set(0, 1, 0).applyQuaternion(q);
  };
  axes(head.quaternion);
  setFrame(SKULL, head.position, x, y, head.scale.x);
  // The jaw is modelled in place on the skull and swings about its hinge.
  open.setFromAxisAngle(RIGHT, pose.jaw);
  z.copy(HINGE).applyQuaternion(open).negate().add(HINGE).multiplyScalar(head.scale.x).applyQuaternion(head.quaternion).add(head.position);
  open.premultiply(head.quaternion);
  axes(open);
  setFrame(JAW, z, x, y, head.scale.x);
}
