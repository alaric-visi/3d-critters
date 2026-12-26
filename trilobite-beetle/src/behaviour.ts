/**
 * BEHAVIOUR
 * Creep along the log, stop at slime mould to graze, look around, and now and then clamp down flat in defence. Each
 * state says what it asks of the beetle, and what follows it.
 */
import { intent, mouth, update as moveBeetle } from './beetle';
import { eat, mealAt, regrow } from './log/slime';
import { ease, makeRng, reduceMotion } from './utils';
import { uScroll } from './world';

const { rnd, rr } = makeRng(271828);
const WALKING_SPEED = 0.21;

type Name = 'walk' | 'look' | 'hide' | 'feed';
interface State {
  seconds: () => number;
  /** Every frame, with the time spent here so far. */
  during: (s: number, dt: number) => void;
  next: () => Name;
}

const STATES: Record<Name, State> = {
  walk: {
    seconds: () => rr(7, 12),
    during: () => (intent.peek = 0.42),
    next: () => (rnd() < 0.5 ? 'look' : 'hide'),
  },
  look: { seconds: () => rr(2.5, 4.5), during: () => (intent.peek = 0.9), next: () => 'walk' },
  hide: {
    seconds: () => rr(4, 5.5),
    during: (s) => {
      intent.clamp = s < 3;
      // The head stays in until the armour has lifted.
      intent.peek = s < 3.4 ? 0 : 0.35;
    },
    next: () => 'look',
  },
  feed: {
    seconds: () => 9,
    during: (s, dt) => {
      intent.peek = 0.8;
      // Time to lower her head first.
      if (s > 1) eat(mouth, dt);
    },
    next: () => 'walk',
  },
};

const now = { name: 'walk' as Name, spent: 0, lasts: 8 };
function go(name: Name) {
  Object.assign(now, { name, spent: 0, lasts: STATES[name].seconds() });
  intent.clamp = false;
  intent.graze = name === 'feed';
}

export function update(dt: number, t: number) {
  now.spent += dt;
  STATES[now.name].during(now.spent, dt);
  if (now.name === 'walk' && mealAt(mouth.z + uScroll.value)) go('feed');
  // With reduced motion she only walks to her first meal, and stays there.
  if (now.spent >= now.lasts && !reduceMotion) go(STATES[now.name].next());

  const wanted = now.name === 'walk' ? WALKING_SPEED * (0.9 + 0.1 * Math.sin(t * 0.7)) : 0;
  intent.speed += (wanted - intent.speed) * ease(2.5, dt);
  uScroll.value += intent.speed * dt;
  moveBeetle(dt, t);
  regrow();
}
