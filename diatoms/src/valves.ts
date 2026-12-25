/** Round shells: the lace-covered valve at each end, and the banded girdle between. */
import { lathe, shell } from './geometry';
import { Lace, PROFILE, SECTORS } from './lace';
import { TAU } from './utils';

export interface ValveShape {
  radius: number;
  /** How far the middle stands above the rim. */
  dome: number;
  /** Depth of the turned-over edge. */
  mantle: number;
}

/** Height of a valve's face at a distance from its middle. */
export const faceHeight = ({ radius, dome }: ValveShape, r: number) => dome * (1 - (r / radius) ** 2);

/** Radius and height along a valve, from its middle, over the rounded rim and down the mantle. */
function profile(shape: ValveShape, s: number): [radius: number, y: number] {
  const { radius, mantle } = shape;
  const { face, rim, faceRadius } = PROFILE;
  const round = (1 - faceRadius) * radius;
  if (s <= face) {
    const r = Math.max((s / face) * faceRadius * radius, 0.001);
    return [r, faceHeight(shape, r)];
  }
  const edge = faceHeight(shape, faceRadius * radius);
  if (s <= rim) {
    const a = ((s - face) / (rim - face)) * (Math.PI / 2);
    return [radius - round + Math.sin(a) * round, edge - (1 - Math.cos(a)) * round];
  }
  return [radius, edge - round - ((s - rim) / (1 - rim)) * mantle];
}

/** `lift` reshapes the face: extra height at a radius fraction and angle. */
export function valve(
  shape: ValveShape,
  lace: Lace.Hero | Lace.Rosette,
  [around, along]: readonly [number, number],
  lift: (reach: number, angle: number) => number = () => 0,
) {
  const sectors = lace === Lace.Hero ? SECTORS.hero : SECTORS.rosette;
  // Slopes do not change with size, so relief drawn for one radius suits any other.
  return shell(
    lathe(
      around,
      along,
      (v, angle) => {
        const [r, y] = profile(shape, v);
        return [r, y + lift(r / shape.radius, angle)];
      },
      (u, v) => [u * sectors, v],
    ),
    lace,
  );
}

/** World size of one tile of girdle lace on the large diatom. */
const BAND_TILE = 0.3;

/** An open tube hanging down from y = 0. `tile` is the size of its lace. */
export const girdle = (radius: number, length: number, around: number, tile = BAND_TILE) =>
  shell(
    lathe(around, 1, (v) => [radius, -v * length], (u, v) => [u * Math.round((TAU * radius) / tile), (v * length) / tile]),
    Lace.Girdle,
  );
