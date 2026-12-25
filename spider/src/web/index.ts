/** THE ORB WEB */
import { hangDew } from './dew';
import { DEW, THREADS } from './plan';
import { hangThreads } from './silk';

hangThreads(THREADS);
hangDew(DEW);

export { pullFoot, pullPrey, ripple } from './dynamics';
export { onSpoke, onWeb } from './plan';
export type { Thread } from './plan';
export { looseThreads } from './silk';
