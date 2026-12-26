/** Colours, and how each point of the beetle's surface is described to its shader. */
import * as THREE from 'three';
import { V3, clamp, light, type Rgb } from '../utils';
import type { Pull } from './rig';

export const TONE = {
  armour: light(0x221626),
  trough: light(0x140b18),
  ember: light(0x9c2f0a),
  amber: light(0xb85c16),
  rust: light(0x5a1c0e),
  belly: light(0x6b4238),
  fold: light(0xa06a55),
  limb: light(0x33190f),
  joint: light(0xa04a1e),
  jaw: light(0x1c0d08),
  bristle: light(0xb98a4e),
  eye: light(0x050406),
} as const;

export interface Look {
  tint: Rgb;
  /** 1 out in the open, 0 deep in a fold. */
  open?: number;
  /** Polish. */
  gloss?: number;
  /** How strongly the armour shimmers. */
  sheen?: number;
  /** How rough with granules. */
  grain?: number;
}

const byte = (x: number) => Math.round(255 * clamp(x, 0, 1));

/** Finishes a shape: colours every vertex, and hangs it on its bones. */
export function part(g: THREE.BufferGeometry, pull: Pull | ((p: THREE.Vector3) => Pull), look: Look | ((p: THREE.Vector3, vertex: number) => Look)) {
  const { position } = g.attributes;
  const n = position.count;
  const [tint, trait, index, weight] = [0, 0, 0, 0].map(() => new Uint8Array(n * 4));
  const p = V3();
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(position as THREE.BufferAttribute, i);
    const { tint: rgb, open = 1, gloss = 0.4, sheen = 0, grain = 0.4 } = typeof look === 'function' ? look(p, i) : look;
    // Stored as square roots, which keeps dark tones apart in 8 bits.
    tint.set([...rgb.map((c) => byte(Math.sqrt(c))), 255], i * 4);
    trait.set([open, gloss, sheen, grain].map(byte), i * 4);
    const { bones, share } = typeof pull === 'function' ? pull(p) : pull;
    index.set([bones[0], bones[1], 0, 0], i * 4);
    const second = byte(share);
    weight.set([255 - second, second, 0, 0], i * 4);
  }
  g.setAttribute('aTint', new THREE.BufferAttribute(tint, 4, true));
  g.setAttribute('aTrait', new THREE.BufferAttribute(trait, 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true));
  return g;
}
