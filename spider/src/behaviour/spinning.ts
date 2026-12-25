/** Silk on its way from the spinnerets: a sheet laid on the prey by the hind feet, and the lifeline the spider trails as it runs. */
import { TAU, V3, lerp, makeRng } from '../utils';
import { looseThreads, type Thread } from '../web';
import { feet } from './gait';
import { motion, type Mode } from './motion';
import { prey } from './prey';
import { drawn, spigotAt } from './tasks';

const { rr } = makeRng(4242);

/** Strands in each foot's sheet, spread about its middle, and where each goes on to on the prey. */
const STRANDS = Array.from({ length: 13 }, (_, i) => ({ across: rr(-1, 1), round: rr(0, TAU), along: (i / 12 - 0.5) * 0.8, radius: rr(0.0016, 0.0032) }));
const TRAILING: readonly Mode[] = ['run', 'feel', 'turn', 'face', 'bite', 'return'];

const lay = looseThreads(STRANDS.length * 4 + 1);
const spigot = V3();
const anchor = V3();
const hind = feet.filter(({ leg }) => leg.pair === 3);

/** From the spinnerets, over the foot, to the prey. */
function sheet({ leg, toe }: (typeof hind)[number], t: number): Thread[] {
  const taut = drawn(leg.s, t);
  const [sin, cos] = [Math.sin(motion.heading), Math.cos(motion.heading)];
  return STRANDS.flatMap(({ across, round, along, radius }) => {
    const spread = lerp(0.015, 0.09, taut) * across;
    const over = V3(toe.x - sin * spread, toe.y + cos * spread, toe.z - 0.02);
    const end = V3(prey.at.x - sin * along + cos * 0.15 * Math.cos(round + t * 3), prey.at.y + cos * along + sin * 0.15 * Math.cos(round + t * 3), prey.at.z + 0.15 * Math.abs(Math.sin(round + t * 3)));
    return [
      { from: spigot.clone(), to: over, radius, sag: 0.03 * (1 - taut), white: 0.6 },
      { from: over, to: end, radius, sag: 0.05 * (1 - taut), white: 0.6 },
    ];
  });
}

export function spinSilk(t: number) {
  spigotAt(spigot);
  if (motion.mode === 'wait' || motion.mode === 'alert') anchor.set(spigot.x, spigot.y, 0.02);
  const winding = motion.mode === 'wrap' && motion.clock > 0.4;
  const line: Thread[] = TRAILING.includes(motion.mode) ? [{ from: anchor, to: spigot, radius: 0.0032, sag: 0.06, white: 0.3 }] : [];
  lay(winding ? hind.flatMap((foot) => sheet(foot, t)) : line);
}
