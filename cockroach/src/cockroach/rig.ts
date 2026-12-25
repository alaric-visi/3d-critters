/** The skeleton everything hangs from, and the colours and materials the parts share. */
import { plain, shell } from '../finish';
import { group } from '../geometry';
import type { HairStyle } from '../hair';
import { scene } from '../scene';
import { surface } from '../surface';
import { shellRelief } from '../textures';
import { V3 } from '../utils';

/** Height of the body above the floor. */
export const BODY_Y = 0.44;
export const roach = group(scene);
export const body = group(roach, V3(0, BODY_Y, 0));
export const abdomen = group(body);
export const head = group(body, V3(0, 0, 1.3));
head.rotation.x = 0.5;

export const relief = { texture: shellRelief(), scale: 2.6, strength: 0.5 };
/** Every rigid part shares this, whatever its colour. */
export const chitin = surface({ relief });

/** Hue and lightness when iridescent, then the natural colour. */
export const COLOURS = {
  shield: shell(0.05, 0.43, 0xa87434),
  blotch: shell(0.03, 0.2, 0x451c0b, 0.05),
  tegmen: shell(0.52, 0.5, 0x8a4722, 0.5),
  tergite: shell(0.82, 0.44, 0x7a3c1c),
  sternite: shell(0.9, 0.46, 0x94562a, 0.25),
  membrane: shell(0.72, 0.4, 0xb07d4c, 0.4),
  thorax: shell(0.3, 0.4, 0x6a3216),
  head: shell(0, 0.46, 0x743a1c),
  face: shell(-0.05, 0.5, 0x9a5628),
  lip: shell(-0.08, 0.54, 0xac6832, 0.3),
  palp: shell(-0.1, 0.52, 0x9c5c30, 0.3),
  cercus: shell(-0.02, 0.46, 0x7c4322),
  jaw: plain(0x2a1107),
  spine: plain(0x26120b),
  claw: plain(0x1a0c06),
  pad: plain(0xd3ab72),
  ocellus: plain(0xd8b888),
};

export const BRISTLE: HairStyle = { drift: true, curl: 0.12, rootShade: 0.5, coat: 0.35, shine: 0.25, sway: 0.03, segments: 3, thinFrom: 2 };
