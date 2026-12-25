/** THE SCORPION: every part, joined into one skin. */
import { surface } from '../surface';
import { shellRelief } from '../textures';
import { jaws } from './carapace';
import { legs } from './legs';
import { palps } from './palps';
import { back, body, scorpion, skin } from './rig';
import { combs } from './trunk';
import { STING_AIM, STING_TIP, tailJoints, tailRoot, venom } from './tail';

skin.build(surface({ relief: shellRelief, skinning: true }), body, { curl: 0.14, rootShade: 0.5, coat: 0.35, shine: 0.3, sway: 0.05, segments: 3, thinFrom: 3 });

export { BODY_Y } from './rig';
export { PALP, TAIL } from './plan';
export { STING_AIM, STING_TIP, back, body, combs, jaws, legs, palps, scorpion, tailJoints, tailRoot, venom };
export type { Leg } from './legs';
export type { Palp } from './palps';
