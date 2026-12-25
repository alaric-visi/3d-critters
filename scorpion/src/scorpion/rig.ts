/** The joints everything hangs from, and the colours the parts share. In the body's frame +Z is forward and +Y is up. */
import { plain, shell } from '../finish';
import { group } from '../geometry';
import { scene } from '../scene';
import { Skin } from '../skin';
import { V3, clamp, lerp } from '../utils';

/** Height of the body above the clay when standing. */
export const BODY_Y = 0.36;
/** Where the scorpion stands and how it leans with the ground. */
export const scorpion = group(scene, V3(0, BODY_Y, 0));
/** Sways, breathes and rears on top of that. */
export const body = group(scorpion);

/** Length of each of the seven plates of the back, front to back. */
const PLATES = [0.17, 0.21, 0.25, 0.27, 0.29, 0.3, 0.34];
/** Where the back begins, behind the carapace. */
export const BACK_FRONT = 0.31;
/** Where each plate begins, and where the last one ends. */
export const PLATE_Z = PLATES.reduce((at, length) => [...at, at[at.length - 1] - length], [BACK_FRONT]);
/** One joint for each plate, each hung from the one before. */
export const back = PLATES.reduce<ReturnType<typeof group>[]>((joints, _length, i) => {
  const parent = joints[i - 1] ?? body;
  return [...joints, group(parent, V3(0, 0, i ? -PLATES[i - 1] : BACK_FRONT))];
}, []);
/** How far along the row of plates a point is, for `Skin`. */
export function plateAt(z: number) {
  const i = PLATE_Z.findIndex((_, k) => k === PLATES.length - 1 || z > PLATE_Z[k + 1]);
  return clamp(i + (PLATE_Z[i] - z) / PLATES[i] - 0.5, 0, PLATES.length - 1);
}
/** Half the width of the back at each place in `PLATE_Z`. */
const WIDTHS = [0.455, 0.485, 0.51, 0.52, 0.515, 0.48, 0.41, 0.27];
export function backWidth(z: number) {
  const at = plateAt(z) + 0.5;
  const i = clamp(Math.floor(at), 0, WIDTHS.length - 2);
  return lerp(WIDTHS[i], WIDTHS[i + 1], clamp(at - i, 0, 1));
}

/** Every part of the scorpion is attached to this, whatever its colour. */
export const skin = new Skin();

/** Hue and lightness when iridescent, then the natural colour. */
export const COLOURS = {
  carapace: shell(0.56, 0.3, 0x4d3c26, 0.12),
  tergite: shell(0.53, 0.29, 0x58452b, 0.12),
  trim: shell(0.05, 0.42, 0xc79d55, 0.35),
  membrane: shell(0.68, 0.33, 0xa88a5c, 0.4),
  sternite: shell(0.46, 0.46, 0xb58f52, 0.35),
  tail: shell(0.6, 0.45, 0xaa7c3a, 0.2),
  vesicle: shell(0.74, 0.46, 0xb9803a, 0.45),
  palp: shell(0.41, 0.45, 0xa97b38, 0.18),
  hand: shell(0.36, 0.47, 0xa87334, 0.2),
  finger: shell(0.31, 0.26, 0x5a2f18, 0.1),
  jaw: shell(0.3, 0.47, 0xc39a56, 0.3),
  leg: shell(0.47, 0.46, 0xb88f4a, 0.2),
  comb: shell(0.14, 0.55, 0xd9bd86, 0.5),
  /** Hair, tipped spines and other dark points look much the same either way. */
  dark: plain(0x1c100a),
  sting: plain(0x170a07),
  eye: plain(0x050407),
  hair: { ...shell(0.08, 0.3, 0x9a6a34, 0), sat: 0.5 },
};
