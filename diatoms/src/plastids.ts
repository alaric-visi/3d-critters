/** Chloroplasts, the golden-brown plates that every diatom here is filled with. */
import { ball, flesh } from './geometry';
import { TAU, V3, linear, type Rng } from './utils';

export const PIGMENTS = [0xb87a1c, 0xa8731c, 0xc48f2a, 0x96701a, 0x8a7a22].map(linear);

/** Lobed plate lying flat, with a dimple in the middle. */
export function chloroplast(size: number, { rr, pick }: Rng) {
  const lobes = pick([2, 3, 4, 5]);
  const phase = rr(0, TAU);
  const shape = ball(V3(size * 1.2, 0.034, size), { rings: 8, sides: 20 }, (n) => {
    const edge = Math.hypot(n.x, n.z);
    return 1 + 0.1 * edge * Math.sin(Math.atan2(n.z, n.x) * lobes + phase) - 0.45 * (1 - edge) ** 2;
  });
  return flesh(shape, pick(PIGMENTS));
}
