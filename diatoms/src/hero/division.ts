/**
 * DIVISION
 * The large diatom repeats one cycle: rest, lengthen, build two new valves back to back in the middle,
 * split, and let one daughter drift away while the other settles back into place.
 */
import { GIRDLE_TOP, HALF } from './anatomy';
import type { CellPose } from './cell';
import { lerp, smooth } from '../utils';

const PHASES = [
  { name: 'rest', seconds: 9 },
  { name: 'lengthen', seconds: 5 },
  { name: 'build', seconds: 6 },
  { name: 'split', seconds: 4 },
  { name: 'drift', seconds: 7 },
] as const;
type PhaseName = (typeof PHASES)[number]['name'];

/** How far each half moves out while the cell lengthens. */
const STRETCH = 0.5;
/** Gap that opens on each side when the daughters split. */
const GAP = 0.9;
const RESTING_GIRDLE = 2 * HALF * 0.72;
/** Reaches from valve to valve, and no farther. */
const STRETCHED_GIRDLE = 2 * (GIRDLE_TOP + STRETCH);

interface DivisionPose {
  /** The daughter that stays keeps the parent's top valve; the one that leaves keeps the bottom. */
  stays: CellPose;
  leaves: CellPose;
  /** Opacity of the daughter that leaves. */
  fade: number;
  /** 0 to 1 as she drifts off. */
  away: number;
  /** Whether the daughters have parted. */
  apart: boolean;
}

/** Progress of everything that changes, from 0 to 1. */
interface Progress {
  stretch: number;
  valves: number;
  split: number;
  away: number;
  /** Seconds since the daughter began to drift. */
  driftSeconds: number;
}
const BEFORE: Progress = { stretch: 0, valves: 0, split: 0, away: 0, driftSeconds: 0 };

const PROGRESS: Record<PhaseName, (k: number, seconds: number) => Progress> = {
  rest: () => BEFORE,
  lengthen: (stretch) => ({ ...BEFORE, stretch }),
  build: (valves) => ({ ...BEFORE, stretch: 1, valves }),
  split: (split) => ({ ...BEFORE, stretch: 1, valves: 1, split }),
  drift: (away, driftSeconds) => ({ stretch: 1, valves: 1, split: 1, away, driftSeconds }),
};

function poseFor({ stretch, valves, split, away, driftSeconds }: Progress): DivisionPose {
  const offset = STRETCH * stretch;
  const oldGirdle = lerp(lerp(RESTING_GIRDLE, STRETCHED_GIRDLE, stretch), RESTING_GIRDLE, split);
  const newGirdle = RESTING_GIRDLE * valves;
  return {
    stays: {
      y: (offset + GAP * split) * (1 - away),
      topValve: 1,
      bottomValve: valves,
      upperGirdle: oldGirdle,
      lowerGirdle: newGirdle,
      contents: 1,
    },
    leaves: {
      y: -offset - GAP * split - 6 * away,
      topValve: valves,
      bottomValve: 1,
      upperGirdle: newGirdle,
      lowerGirdle: oldGirdle,
      contents: stretch,
    },
    fade: 1 - smooth((driftSeconds - 2) / 5),
    away,
    apart: split > 0,
  };
}

export class Division {
  private index = 0;
  private seconds = 0;

  /** Moves on by `dt` seconds. Returns the phase that has just begun, if any. */
  advance(dt: number): PhaseName | null {
    this.seconds += dt;
    if (this.seconds <= PHASES[this.index].seconds) return null;
    this.index = (this.index + 1) % PHASES.length;
    this.seconds = 0;
    return PHASES[this.index].name;
  }

  pose() {
    const { name, seconds } = PHASES[this.index];
    return poseFor(PROGRESS[name](smooth(this.seconds / seconds), this.seconds));
  }
}
