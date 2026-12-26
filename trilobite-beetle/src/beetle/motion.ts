/** What the beetle is asked to do, and how far through a stride she is. `behaviour.ts` sets the intent; the body works out how. */
export const intent = {
  /** Walking speed. */
  speed: 0,
  /** Head down, eating. */
  graze: false,
  /** How far the head is out: 0 hidden, 1 stretched. */
  peek: 0.4,
  /** Press the armour to the bark and hide. */
  clamp: false,
};

/** Distance walked in one full cycle of the legs, and of the ripple along the body. */
export const CYCLE = 0.44;
/** Everything that moves with walking is worked out from this, so nothing slides when she slows down or stops. */
export const stride = { cycles: 0 };
