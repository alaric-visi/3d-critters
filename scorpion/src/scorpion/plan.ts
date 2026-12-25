/** Measurements of the limbs, shared by the parts that are modelled and the code that moves them. Right side only. */
import { V3 } from '../utils';

interface LegPlan {
  /** Where the leg hinges on the body, and where its foot rests. */
  hip: ReturnType<typeof V3>;
  foot: ReturnType<typeof V3>;
  /** Lengths, from the body outwards. */
  femur: number;
  patella: number;
  tibia: number;
  tarsus: number;
  thick: number;
}
/** Front to back. */
export const LEG_PLANS: readonly LegPlan[] = [
  { hip: V3(0.3, -0.1, 1.0), foot: V3(1.02, 0, 1.66), femur: 0.35, patella: 0.34, tibia: 0.27, tarsus: 0.32, thick: 0.058 },
  { hip: V3(0.35, -0.105, 0.84), foot: V3(1.36, 0, 1.08), femur: 0.41, patella: 0.39, tibia: 0.32, tarsus: 0.36, thick: 0.063 },
  { hip: V3(0.37, -0.105, 0.66), foot: V3(1.5, 0, 0.18), femur: 0.47, patella: 0.45, tibia: 0.37, tarsus: 0.4, thick: 0.067 },
  { hip: V3(0.36, -0.1, 0.47), foot: V3(1.4, 0, -0.64), femur: 0.58, patella: 0.54, tibia: 0.46, tarsus: 0.48, thick: 0.07 },
];
export const HIPS = LEG_PLANS.map(({ hip }) => hip);

export const PALP = { shoulder: V3(0.31, 0.005, 1.11), femur: 0.56, patella: 0.58, hand: 0.97 };

/** Lengths of the five tail segments. */
export const TAIL = [0.5, 0.56, 0.62, 0.7, 0.86];
