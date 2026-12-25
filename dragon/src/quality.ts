/**
 * QUALITY
 * A ladder of settings. The scene starts at a sensible rung, steps down when frames run late and
 * back up when there is room, but `ultra` is only ever chosen by hand. Add ?quality=lowest, low,
 * medium, high or ultra to the address to fix it.
 */
interface Quality {
  /** Most pixels to draw, whatever the size and density of the display. */
  pixels: number;
  /** Samples along each line of sight through the clouds. */
  cloudSteps: number;
  /** Every facet of every scale, or a quarter of them. */
  fine: boolean;
  /** Fraction of grass blades drawn. */
  grass: number;
  /** Shadow map width in texels. */
  shadow: number;
  /** Soft glow around bright things, and shafts of sunlight. */
  glow: boolean;
}

const NAMES = ['lowest', 'low', 'medium', 'high', 'ultra'];
const MEDIUM = NAMES.indexOf('medium');
/** The best level reached without asking. */
const HIGH = NAMES.indexOf('high');
const LADDER: Quality[] = [
  { pixels: 0.5e6, cloudSteps: 14, fine: false, grass: 0.3, shadow: 1024, glow: false },
  { pixels: 0.9e6, cloudSteps: 18, fine: false, grass: 0.5, shadow: 1024, glow: false },
  { pixels: 1.5e6, cloudSteps: 24, fine: true, grass: 0.75, shadow: 1024, glow: true },
  { pixels: 2e6, cloudSteps: 32, fine: true, grass: 1, shadow: 2048, glow: true },
  { pixels: 3.2e6, cloudSteps: 44, fine: true, grass: 1, shadow: 2048, glow: true },
];

const WARM_UP_MS = 2500;
const WINDOW_MS = 1500;
/** Longer gaps are a hidden tab or a stall elsewhere, not slow rendering. */
const STALL_MS = 250;
const LATE_MS = 1000 / 48;
const SMOOTH_MS = 1000 / 56;

function startLevel() {
  const { deviceMemory = 8 } = navigator as Navigator & { deviceMemory?: number };
  const modest = deviceMemory <= 4 || navigator.hardwareConcurrency <= 4;
  return modest || matchMedia('(pointer: coarse)').matches ? MEDIUM : HIGH;
}

const pinned = NAMES.indexOf(new URLSearchParams(location.search).get('quality') ?? '');
let level = pinned >= 0 ? pinned : startLevel();
const listeners: ((q: Quality) => void)[] = [];

/** Calls back now, and again whenever the quality changes. */
export function onQuality(apply: (q: Quality) => void) {
  listeners.push(apply);
  apply(LADDER[level]);
}

function setLevel(next: number) {
  level = next;
  listeners.forEach((apply) => apply(LADDER[level]));
}

let adapting = pinned < 0;
let warmUp = WARM_UP_MS;
let elapsed = 0;
let frames = 0;
let lateWindows = 0;
let smoothWindows = 0;
let smoothNeeded = 6;
/** Level and frame time before the first step down. */
let before: { level: number; ms: number } | null = null;

/** Feed with the real time between frames. */
export function watchFrameRate(ms: number) {
  if (!adapting || ms > STALL_MS) return;
  if (warmUp > 0) {
    warmUp -= ms;
    return;
  }
  elapsed += ms;
  frames++;
  if (elapsed < WINDOW_MS) return;
  judge(elapsed / frames);
  elapsed = frames = 0;
}

function judge(ms: number) {
  lateWindows = ms > LATE_MS ? lateWindows + 1 : 0;
  smoothWindows = ms < SMOOTH_MS ? smoothWindows + 1 : 0;
  if (lateWindows >= 2) {
    lateWindows = 0;
    if (level > 0) {
      before ??= { level, ms };
      smoothNeeded *= 2;
      setLevel(level - 1);
    } else if (before && ms > before.ms * 0.9) {
      // Nothing helped, so the browser is capping the frame rate (energy saver). Keep the detail.
      adapting = false;
      setLevel(before.level);
    }
  } else if (smoothWindows >= smoothNeeded && level < HIGH) {
    smoothWindows = 0;
    before = null;
    setLevel(level + 1);
  }
}
