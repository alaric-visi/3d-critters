/** A moth wound in silk. There are two: one being wound, and the last one still hanging in the web. */
import * as THREE from 'three';
import { plain } from '../finish';
import { Part, capped, loft, mesh } from '../geometry';
import { fbm } from '../noise';
import { scene } from '../scene';
import { surface } from '../surface';
import { silkRelief } from '../textures';
import { TAU, bell } from '../utils';

const lumps = fbm(5, 7, 3, 55);
const LENGTH = 1.02;

/** Follows the body and folded wings beneath, with a waist where the silk is pulled tight. Along Z. */
function parcel() {
  const part = new Part({ ...plain(0xaaa59c), rough: 0.62, coat: 0.12 });
  const girth = capped((t) => 0.2 * (1 + 0.16 * bell(t - 0.34, 0.16) - 0.1 * bell(t - 0.56, 0.05) - 0.24 * t) * (1 + 0.018 * Math.sin(t * 70)), 0.2, 0.26);
  part.add(
    loft((t) => ({ x: LENGTH * t, tall: girth(t) * 0.92, wide: girth(t) * 1.06 }), { rings: 84, sides: 48, section: (a, t) => 0.9 + 0.24 * lumps(a / TAU, t) })
      .rotateY(Math.PI / 2)
      .translate(0, 0, 0.44),
    ({ z }) => ({ open: 0.8 + 0.2 * Math.sin(z * 70) }),
  );
  return part.geometry();
}
const shape = parcel();

function wrapping() {
  const cover = { value: 0 };
  // Both sides show while it is only half covered.
  const m = mesh(shape, surface({ relief: silkRelief, side: THREE.DoubleSide, cover }), scene);
  m.visible = false;
  return {
    place: m,
    /** 0 is bare, 1 wholly covered. */
    cover(amount: number) {
      cover.value = amount;
      m.visible = amount > 0.01;
    },
  };
}
export const [fresh, old] = [wrapping(), wrapping()];
