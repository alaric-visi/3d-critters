/** Antennae and mouth feelers: each a chain of bones under a single skin. */
import { dim, shell, type Paint } from '../finish';
import { Part, aim, capped, chain, group, reshape, rod, startsOf } from '../geometry';
import { surface } from '../surface';
import { SIDES, TAU, V3, clamp, lerp, makeRng, mirrored, mixTint } from '../utils';
import { SOCKET } from './head';
import { COLOURS, head, relief } from './rig';

const { rnd, rr } = makeRng(7788);
const jointed = surface({ relief: { ...relief, strength: 0.25 }, skinning: true });
const FORWARD = V3(0, 0, 1);

/** A joint's sideways and upward bend at rest. */
interface Bend {
  x: number;
  y: number;
}

/** A fine hair part way round a shaft that runs along +Z, leaning towards its tip. */
function addBristle(part: Part, turn: number, radius: number, z: number, length: number, lean: number, colour: Paint) {
  const out = V3(Math.cos(turn), Math.sin(turn), 0);
  const root = out.clone().multiplyScalar(radius * 0.9).setZ(z);
  part.add(rod(length, (t) => 0.0014 * (1 - t), { rings: 1, sides: 3 }), { ...dim(colour, 0.7), coat: 0 }, aim(root, out.setZ(lean)));
}

/* ---------- antennae ---------- */

const JOINTS = 48;
/** Two stout joints at the base, then a whip of many. */
const BASE = [
  { length: 0.13, from: 0.042, to: 0.034 },
  { length: 0.06, from: 0.03, to: 0.028 },
];
const WHIP = Array.from({ length: JOINTS }, (_, i) => {
  const t = i / (JOINTS - 1);
  const from = lerp(0.02, 0.005, t);
  return BASE[i] ?? { length: lerp(0.085, 0.05, t), from, to: from * 1.18 };
});
/** Beads drawn on each joint of the whip. */
const BEADS = 3;
const ROWS_PER_JOINT = 12;

/** Splits a fraction along the whole chain into a joint and a fraction along that. */
function locate(t: number) {
  const joint = Math.min(JOINTS - 1, Math.floor(t * JOINTS + 1e-6));
  return { joint, along: clamp(t * JOINTS - joint, 0, 1) };
}
const whipLengths = WHIP.map(({ length }) => length);
const jointStart = startsOf(whipLengths);
const zAt = (t: number) => {
  const { joint, along } = locate(t);
  return jointStart[joint] + along * WHIP[joint].length;
};
const tAt = (z: number) => {
  const next = jointStart.findIndex((start) => start > z);
  const joint = next < 0 ? JOINTS - 1 : Math.max(0, next - 1);
  return (joint + (z - jointStart[joint]) / WHIP[joint].length) / JOINTS;
};
/** How swollen the shaft is within a bead: 0 at the waist, 1 at the widest. */
function swelling(t: number) {
  const { joint, along } = locate(t);
  if (joint < BASE.length) return Math.sin(Math.PI * clamp(along * 1.02, 0, 1)) ** 0.35;
  return Math.sin(Math.PI * ((along * BEADS) % 1) ** 1.4) ** 0.7;
}
function thickness(t: number) {
  const { joint, along } = locate(t);
  return lerp(WHIP[joint].from, WHIP[joint].to, along) * (joint < BASE.length ? 0.72 + 0.28 * swelling(t) : 0.8 + 0.26 * swelling(t));
}
/** Runs through the colour wheel from base to tip. */
const [WHIP_BASE, WHIP_TIP] = [shell(0, 0.5, 0x46200e), shell(0.86, 0.5, 0x96532a)];
const whipColour = (t: number): Paint => ({ ...WHIP_BASE, ...mixTint(WHIP_BASE, WHIP_TIP, t) });

function antennaSkin() {
  const part = new Part({ rough: 0.36, coat: 0.6, relief: 0.3 });
  const shaft = rod(1, capped(thickness, 0.001, 0.004), { rings: JOINTS * ROWS_PER_JOINT, sides: 10 });
  part.add(
    reshape(shaft, (p) => p.setZ(zAt(p.z))),
    ({ z }) => dim(whipColour(tAt(z)), 0.35 + 0.75 * swelling(tAt(z))),
  );
  // A whorl of bristles round every bead.
  for (let joint = 1; joint < JOINTS; joint++)
    for (let bead = 0; bead < BEADS; bead++) {
      const t = (joint + (bead + 0.6) / BEADS) / JOINTS;
      const r = thickness(t);
      const turn = rnd() * TAU;
      for (let k = 0; k < 6; k++) {
        const around = turn + (k / 6) * TAU + rr(-0.3, 0.3);
        addBristle(part, around, r, zAt(t), rr(0.018, 0.034), 1.3, whipColour(t));
      }
    }
  return part.geometry();
}

const antennaShape = antennaSkin();
export const antennae = SIDES.map((s) => {
  const root = group(head, mirrored(s, SOCKET));
  // Points forward and out from the body, whichever way the head is tipped.
  const heading = V3(s * 0.42, 0.32, 1).normalize().applyQuaternion(head.quaternion.clone().invert());
  root.quaternion.setFromUnitVectors(FORWARD, heading);
  const joints = chain(antennaShape, whipLengths, jointed, root);
  const rest = joints.map((_, i): Bend => (i < BASE.length ? { x: 0, y: 0 } : { x: 0.022 + (0.012 * i) / (JOINTS - 1), y: s * 0.012 }));
  return { joints, rest, s };
});

/* ---------- palps ---------- */

const PALPS = [
  { at: V3(0.12, -0.25, 0.05), heading: V3(0.35, -1, 0.5), lengths: [0.07, 0.06, 0.1, 0.11, 0.12], radius: 0.023, pace: 5 },
  { at: V3(0.04, -0.3, 0.02), heading: V3(0.2, -1, 0.2), lengths: [0.05, 0.05, 0.07], radius: 0.015, pace: 7 },
];
const PALP_REST = [0, 0.35, -0.5, 0.3, 0.25];

function palpSkin(lengths: number[], radius: number) {
  const part = new Part({ rough: 0.36, coat: 0.65, relief: 0.4 });
  lengths.reduce((start, length, k) => {
    const last = k === lengths.length - 1;
    const wide = radius * (1 - k * 0.1);
    const shape = capped((t) => wide * (0.72 + 0.32 * t + 0.12 * Math.sin(Math.PI * t)) + (last ? 0.007 * t : 0), 0.14, last ? 0.3 : 0.12);
    part.add(rod(length * 1.04, shape, { rings: 16, sides: 14 }), ({ z }) => dim(COLOURS.palp, (0.6 + 0.5 * Math.min(1, (z / length) * 3)) * (1 + 0.1 * k)), V3(0, 0, start));
    for (let h = 0; h < 40; h++) {
      const t = rr(0.1, 0.97);
      const around = rnd() * TAU;
      addBristle(part, around, shape(t), start + t * length, rr(0.014, 0.034), 1.1, COLOURS.palp);
    }
    return start + length;
  }, 0);
  return part.geometry();
}
const palpShapes = PALPS.map(({ lengths, radius }) => palpSkin(lengths, radius));
export const palps = SIDES.flatMap((s) =>
  PALPS.map(({ at, heading, lengths, pace }, kind) => {
    const root = group(head, mirrored(s, at));
    root.quaternion.setFromUnitVectors(FORWARD, mirrored(s, heading).normalize());
    return { joints: chain(palpShapes[kind], lengths, jointed, root), rest: PALP_REST, pace, s };
  }),
);
