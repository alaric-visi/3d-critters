/** The skeleton everything hangs from, and the colours and materials the parts share. */
import { plain, shell } from '../finish';
import { group } from '../geometry';
import type { HairStyle } from '../hair';
import { scene } from '../scene';
import { surface } from '../surface';
import { shellRelief } from '../textures';
import { V3 } from '../utils';

/** Height of the body above the sand when standing. */
export const BODY_Y = 0.78;
/** Stays on the sand, facing the way the locust faces. */
export const locust = group(scene);
export const body = group(locust, V3(0, BODY_Y, 0));
export const HEAD_TILT = 0.1;
export const head = group(body, V3(0, 0.05, 1.25));
head.scale.setScalar(1.13);
head.rotation.x = HEAD_TILT;

export const relief = { texture: shellRelief(), scale: 2.4, strength: 0.5 };
/** Every rigid part shares this, whatever its colour. */
export const chitin = surface({ relief });

/** Hue and lightness when iridescent, then the natural colour. */
export const COLOURS = {
  saddle: shell(0.17, 0.45, 0xb48a3e, 0.2),
  stripe: shell(0.2, 0.13, 0x3a2212, 0),
  trim: shell(0.12, 0.62, 0xe0c27a, 0.3),
  thorax: shell(0.27, 0.4, 0xa8843f),
  breast: shell(0.33, 0.48, 0xcdb06a, 0.3),
  tergite: shell(0.86, 0.45, 0xc08e34, 0.3),
  sternite: shell(0.93, 0.52, 0xd8b45e, 0.4),
  membrane: shell(0.72, 0.4, 0xc9a070, 0.4),
  head: shell(0.04, 0.46, 0xb9893f, 0.2),
  face: shell(-0.02, 0.52, 0xd0a75c, 0.25),
  lip: shell(-0.07, 0.54, 0xc79a58, 0.3),
  palp: shell(-0.1, 0.52, 0xcfa668, 0.35),
  tegmen: shell(0.53, 0.5, 0xc4ab7c, 0.5),
  thigh: shell(0.9, 0.48, 0xbd9143, 0.2),
  shin: shell(0.76, 0.5, 0xa9583c, 0.3),
  limb: shell(0.62, 0.46, 0xb1883f, 0.25),
  jaw: plain(0x2a1409),
  spine: plain(0x24130b),
  claw: plain(0x1a0c06),
  pad: plain(0xd9b780),
  ocellus: plain(0xe6cf9a),
  eye: plain(0x4a2716),
};

export const BRISTLE: HairStyle = { curl: 0.12, rootShade: 0.5, coat: 0.35, shine: 0.25, sway: 0.03, segments: 3, thinFrom: 2 };
