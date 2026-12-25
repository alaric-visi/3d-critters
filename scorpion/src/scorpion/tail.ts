/** The tail: five keeled segments hinged on soft joints, then the bulb that holds the venom, and the sting. */
import * as THREE from 'three';
import { dim, mixPaint } from '../finish';
import { Part, ball, capped, group, loft, mesh, scatter, sweep } from '../geometry';
import type { Hair } from '../hair';
import { V3, bell, lerp, makeRng, ramp, wrapAngle } from '../utils';
import { keeled, type Keel } from './limbs';
import { TAIL } from './plan';
import { COLOURS, PLATE_Z, back, skin } from './rig';

const rng = makeRng(5511);
const { rr } = rng;

const backwards = (g: THREE.BufferGeometry) => g.rotateY(Math.PI / 2);
const THICK = [0.195, 0.186, 0.18, 0.176, 0.172];

/** The tail swings from side to side about this, and curls up at every joint after it. */
export const tailRoot = group(back[back.length - 1], V3(0, 0.035, PLATE_Z[PLATE_Z.length - 1] - PLATE_Z[PLATE_Z.length - 2] + 0.03));
/** Five segments, then the bulb. Each hangs from the one before and lies along -Z. */
export const tailJoints = [...TAIL, 0].reduce<THREE.Group[]>((joints, _length, i) => [...joints, group(joints[i - 1] ?? tailRoot, V3(0, 0, i ? -TAIL[i - 1] : 0))], []);

const furOn = (g: THREE.BufferGeometry, count: number, reach: readonly [number, number]) =>
  scatter(g, count, rng).map(({ point, normal }): Hair => ({ root: point, out: normal, dir: normal.clone().add(V3(0, 0, -rr(0.2, 0.8))), length: rr(...reach), radius: 0.0016, colour: COLOURS.hair }));

function segment(i: number) {
  const [length, thick] = [TAIL[i], THICK[i]];
  const beads = Math.round(length * 22);
  const last = i === TAIL.length - 1;
  const keels: Keel[] = [
    { at: 0.55, height: 0.13, beads },
    { at: 1.2, height: 0.1, beads },
    ...(i < 2 ? [{ at: 1.65, height: 0.07, beads }] : []),
    { at: 2.15, height: 0.09, beads: last ? beads : 0 },
    { at: 2.78, height: 0.08, beads: last ? beads : 0 },
  ];
  const profile = capped((t) => 0.84 + 0.1 * Math.sin(Math.PI * t) + 0.11 * bell(t - 0.9, 0.08) - 0.05 * bell(t - 0.97, 0.03), 0.07, 0.06);
  /** A trough along the top, between the first pair of keels, which end in a tooth. */
  const trough = (a: number, t: number) => bell(Math.abs(wrapAngle(a)), 0.27) * ramp(0.05, 0.2, t) * ramp(0.97, 0.85, t);
  const tooth = (a: number, t: number) => bell(Math.abs(wrapAngle(a)) - 0.55, 0.12) * bell(t - 0.9, 0.035);
  const g = backwards(
    loft((t) => ({ x: length * (0.02 + 0.975 * t), tall: thick * 0.93 * profile(t), wide: thick * 1.03 * profile(t) }), {
      rings: 58,
      sides: 54,
      section: (a, t) => keeled(keels, a, t) - 0.17 * trough(a, t) + 0.13 * tooth(a, t),
    }),
  );
  const hairs = furOn(g, 190, [0.03, 0.1]);
  const part = new Part({ rough: 0.28, coat: 0.85 });
  part.add(g, ({ x, y, z }) => {
    const t = -z / length;
    const a = Math.atan2(x, y);
    const ridge = Math.max(0, keeled(keels, a, t) - 1) * 7;
    const deep = Math.max(ramp(0.13, 0.02, t), 0.7 * ramp(0.95, 1, t));
    const tone = mixPaint(COLOURS.tail, COLOURS.trim, 0.45 * Math.min(1, ridge) * (last ? 0.4 : 1));
    // The last segment darkens towards the sting.
    const shade = last ? 1 - 0.35 * ramp(0.2, 1, t) : 1;
    return { ...tone, light: tone.light * shade * (1 - 0.55 * deep) * (1 - 0.35 * trough(a, t)), open: (1 - 0.6 * deep) * (1 - 0.35 * trough(a, t)) };
  });
  // Soft skin filling the hinge.
  part.add(ball(thick * 0.8, thick * 0.74, thick * 0.62, 16, 28), { ...COLOURS.membrane, rough: 0.5, coat: 0.4, open: 0.6 });
  return { shape: part.geometry(), hairs };
}

/** The bulb and sting are one smooth, curving shape. */
const STING = new THREE.CatmullRomCurve3([V3(0, 0, -0.01), V3(0, 0, -0.14), V3(0, -0.012, -0.28), V3(0, -0.022, -0.42), V3(0, -0.06, -0.53), V3(0, -0.14, -0.62), V3(0, -0.25, -0.665)]);
export const STING_TIP = STING.getPointAt(1);
/** Way the very tip points, in the bulb's frame. */
export const STING_AIM = STING.getTangentAt(1);
/** Thickness along the curve: neck, bulb, then a long fine point. */
function stingWidth(t: number) {
  const bulb = 0.172 * Math.sin(Math.PI * Math.min(1, t / 0.62) ** 0.8) ** 0.75;
  const needle = 0.052 * (1 - ramp(0.5, 1.02, t)) + 0.004;
  return Math.max(bulb, t < 0.3 ? 0.075 : needle);
}
function telson() {
  const g = sweep(STING, capped(stingWidth, 0.04, 0.012), { rings: 64, sides: 30 });
  const part = new Part({ rough: 0.2, coat: 1, relief: 0.55 });
  const fur = furOn(g, 330, [0.04, 0.13]).filter(({ root }) => root.z > -0.44);
  part.add(g, ({ y, z }) => {
    const t = ramp(-0.42, -0.53, z);
    const tone = mixPaint(COLOURS.vesicle, COLOURS.sting, t);
    const deep = ramp(-0.08, 0, z);
    return { ...tone, light: tone.light * (1 - 0.5 * deep) * (1 - 0.25 * bell(y, 0.03) * (1 - t)), glow: COLOURS.vesicle.glow * (1 - t), relief: 0.55 * (1 - t), rough: lerp(0.2, 0.1, t), open: 1 - 0.5 * deep };
  });
  // The little tooth beneath the sting.
  part.add(ball(0.022, 0.026, 0.024, 10, 14), dim(COLOURS.vesicle, 0.5), V3(0, -0.092, -0.455));
  part.add(ball(0.12, 0.11, 0.09, 14, 24), { ...COLOURS.membrane, rough: 0.5, coat: 0.4, open: 0.6 });
  return { shape: part.geometry(), hairs: fur };
}

tailJoints.forEach((joint, i) => skin.attach(i < TAIL.length ? segment(i) : telson(), joint));

/** A drop of venom that swells at the tip. */
export const venom = mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ color: 0xe8f6ff, roughness: 0.03, transparent: true, opacity: 0.8, envMapIntensity: 2.2 }), tailJoints[TAIL.length]);
venom.position.copy(STING_TIP).addScaledVector(STING_AIM, 0.006);
venom.castShadow = false;
