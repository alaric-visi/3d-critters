/** Values that the log, the moss and the beetle share. Shaders read these same objects. */
import { V3 } from './utils';

/** How far the log has passed under the beetle. */
export const uScroll = { value: 0 };
/** Points along the beetle's middle, on the bark: x, z, and half its width there. They shade the bark and part the moss. */
export const TRACK = 6;
export const uTrack = { value: Array.from({ length: TRACK }, () => V3(0, 0, 0.5)) };
/** How close the armour is to the bark: 0 walking, 1 pressed down. */
export const uPress = { value: 0 };
