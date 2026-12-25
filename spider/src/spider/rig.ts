/** Measurements, the joints everything hangs from, and the colours the parts share. In the body's frame +Z is the head and +Y the back. */
import { plain, shell } from '../finish';
import { group } from '../geometry';
import { scene } from '../scene';
import { Skin } from '../skin';
import { V3 } from '../utils';

/** Height of the body above the web when standing. */
export const BODY_Y = 0.36;
/** Where the spider stands and how it leans with the web. */
export const spider = group(scene);
/** Sways, crouches and breathes on top of that. */
export const body = group(spider);

interface LegPlan {
  /** Where the leg hinges on the body, and where its foot rests. */
  hip: ReturnType<typeof V3>;
  foot: ReturnType<typeof V3>;
  /** Lengths, from the body outwards. */
  femur: number;
  patella: number;
  tibia: number;
  metatarsus: number;
  tarsus: number;
  thick: number;
  /** How far the knee leans out to the side rather than straight up. The hind legs go round the abdomen. */
  splay: number;
}
/** Front to back, right side only. */
export const LEG_PLANS: readonly LegPlan[] = [
  { hip: V3(0.27, -0.04, 0.27), foot: V3(1.0, 0, 2.3), femur: 0.86, patella: 0.32, tibia: 0.7, metatarsus: 0.66, tarsus: 0.27, thick: 0.069, splay: 0 },
  { hip: V3(0.32, -0.04, 0.1), foot: V3(1.95, 0, 1.2), femur: 0.8, patella: 0.3, tibia: 0.6, metatarsus: 0.6, tarsus: 0.25, thick: 0.067, splay: 0 },
  { hip: V3(0.32, -0.04, -0.07), foot: V3(1.42, 0, -0.18), femur: 0.52, patella: 0.2, tibia: 0.33, metatarsus: 0.34, tarsus: 0.18, thick: 0.057, splay: 0 },
  { hip: V3(0.27, -0.04, -0.23), foot: V3(1.5, 0, -1.66), femur: 0.8, patella: 0.28, tibia: 0.58, metatarsus: 0.58, tarsus: 0.23, thick: 0.065, splay: 1.1 },
];

/** Every part of the spider is attached to this, whatever its colour. */
export const skin = new Skin();

/** Hue and lightness when iridescent, then the natural colour. */
export const COLOURS = {
  carapace: shell(0.62, 0.3, 0x6b4526, 0.1),
  carapacePale: shell(0.48, 0.5, 0xc9a271, 0.2),
  carapaceDark: shell(0.7, 0.13, 0x2c1a0f, 0.05),
  abdomen: shell(0.56, 0.35, 0xa9713a, 0.25),
  folium: shell(0.72, 0.22, 0x55301a, 0.12),
  foliumEdge: shell(0.8, 0.1, 0x2b160b, 0.1),
  flank: shell(0.46, 0.3, 0x8d6236, 0.25),
  belly: shell(0.74, 0.14, 0x2e2016, 0.1),
  leg: shell(0.53, 0.45, 0xc08f55, 0.25),
  band: shell(0.74, 0.17, 0x4a2915, 0.1),
  membrane: shell(0.66, 0.2, 0x8f6540, 0.3),
  jaw: shell(0.42, 0.3, 0x5a3318, 0.1),
  sternum: shell(0.76, 0.16, 0x38220f, 0.1),
  /** Points and eyes look much the same either way. */
  dark: plain(0x160c08),
  fang: plain(0x2a0d08),
  eye: plain(0x040306),
  hair: { ...shell(0.6, 0.72, 0xd8c09a, 0), sat: 0.3 },
  hairDark: { ...shell(0.7, 0.16, 0x3a2414, 0), sat: 0.4 },
};
