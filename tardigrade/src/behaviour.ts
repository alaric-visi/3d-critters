/**
 * BEHAVIOUR
 * Walk, feed, walk again; after a few meals the water dries up, the animal shrivels into a tun, and it wakes when the
 * water returns. Each state says what it asks of the animal and the water, and what follows it.
 */
import { moveCrowds, nudge } from './life/crowds';
import { drain, finish, moveMeal } from './meal';
import { intent, mouth, throat, update as moveAnimal } from './tardigrade';
import { ease, makeRng, reduceMotion, smooth } from './utils';
import { fill } from './water';
import { uScroll } from './world';

const { rnd, rr } = makeRng(271828);

const WALKING_SPEED = 0.3;
const MEALS_BEFORE_DROUGHT = 2;

type Name = 'walk' | 'feed' | 'dry' | 'tun' | 'wake';
interface State {
  seconds: () => number;
  /** Every frame, with the time spent here so far. */
  during: (s: number, dt: number) => void;
  next: () => Name;
}

let meals = 0;
const between = (s: number, from: number, to: number) => s > from && s < to;

const STATES: Record<Name, State> = {
  walk: {
    seconds: () => rr(6, 9),
    during: (_, dt) => {
      intent.fullness = Math.max(0.1, intent.fullness - dt * 0.008);
    },
    next: () => (meals >= MEALS_BEFORE_DROUGHT && rnd() < 0.6 ? 'dry' : 'feed'),
  },
  feed: {
    seconds: () => 6.5,
    during: (s, dt) => {
      intent.graze = s < 5.4;
      intent.pierce = between(s, 1.3, 5.3);
      intent.suck = between(s, 1.7, 5.2);
      if (!intent.suck) return;
      drain(dt, mouth);
      intent.fullness = Math.min(1, intent.fullness + dt * 0.16);
    },
    next: () => {
      finish();
      meals++;
      return 'walk';
    },
  },
  dry: {
    seconds: () => 4.5,
    during: (s) => {
      fill(1 - smooth(s / 3.4));
      intent.tun = smooth((s - 1.1) / 3.3);
    },
    next: () => 'tun',
  },
  tun: { seconds: () => 4.5, during: () => {}, next: () => 'wake' },
  wake: {
    seconds: () => 5.2,
    during: (s) => {
      fill(smooth(s / 2.8));
      intent.tun = 1 - smooth((s - 1.3) / 3.8);
    },
    next: () => {
      meals = 0;
      return 'walk';
    },
  },
};

const now = { name: 'walk' as Name, spent: 0, lasts: 6 };
fill(1);

function go(name: Name) {
  now.name = name;
  now.spent = 0;
  now.lasts = STATES[name].seconds();
}

export function update(dt: number, t: number) {
  now.spent += dt;
  const state = STATES[now.name];
  state.during(now.spent, dt);
  // With reduced motion the animal just keeps walking.
  if (now.spent >= now.lasts && !(reduceMotion && now.name === 'walk')) go(state.next());

  const wanted = now.name === 'walk' ? WALKING_SPEED * (0.88 + 0.12 * Math.sin(t * 0.7)) : 0;
  intent.speed += (wanted - intent.speed) * ease(2.5, dt);
  uScroll.value += intent.speed * dt;
  moveAnimal(dt, t, (x, s) => nudge(x, s, 0.2, 0.4));
  moveMeal(dt, mouth, throat);
  moveCrowds(dt, t);
}
