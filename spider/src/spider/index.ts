/** THE SPIDER: every part, joined into one skin. */
import { surface } from '../surface';
import { shellRelief } from '../textures';
import './abdomen';
import './head';
import './legs';
import { body, skin } from './rig';

skin.build(surface({ relief: shellRelief, skinning: true }), body, { curl: 0.16, rootShade: 0.5, coat: 0.45, shine: 0.22, sway: 0.05, segments: 3, thinFrom: 4 });

export { SPIGOT, abdomen } from './abdomen';
export { jaws } from './head';
export { FEELER, feelers, legs, type Feeler, type Leg } from './legs';
export { BODY_Y, body, spider } from './rig';
