/** What the animal is asked to do, and the values its shaders share. `behaviour.ts` sets the intent; the body works out how. */
export const intent = {
  /** Walking speed. */
  speed: 0,
  /** Reach down until the mouth touches the leaf. */
  graze: false,
  /** Push the stylets out. */
  pierce: false,
  /** Suck, with the muscles of the throat. */
  suck: false,
  /** 0 active, 1 shrivelled into a tun. */
  tun: 0,
  /** How green the gut is. */
  fullness: 0.15,
};

export const uTun = { value: 0 };
/** Squeeze of the throat, 0 to 1. */
export const uPump = { value: 0 };
export const uFullness = { value: 0 };
/** Body fluid lags behind when the body moves. */
export const uSlosh = { value: [0, 0, 0] as [number, number, number] };
/** Rises and falls with each breath-like squeeze of the body wall. */
export const uTone = { value: 0 };
