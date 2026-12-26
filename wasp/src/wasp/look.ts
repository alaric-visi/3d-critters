/** Colours, and how each point of the wasp's surface is described to its shader. */
import * as THREE from 'three';
import { hair } from '../geometry';
import { V3, clamp, light, makeRng, type Rgb } from '../utils';
import type { Pull } from './rig';

export const TONE = {
  black: light(0x14100f),
  yellow: light(0xd28003),
  amber: light(0xb8620c),
  orange: light(0xa84a0e),
  brown: light(0x5a2a0e),
  skin: light(0x6b4a2c),
  jaw: light(0x2a120a),
  hair: light(0xb08c56),
  dark: light(0x3a2a20),
  bead: light(0x3a1605),
  pulp: light(0xa89878),
} as const;

export interface Look {
  tint: Rgb;
  /** A marking in another colour. `inside` is the distance within its edge, negative outside it, which keeps the edge sharp however close the view. */
  mark?: { tint: Rgb; inside: number };
  /** 1 out in the open, 0 deep in a fold. */
  open?: number;
  /** Polish. */
  gloss?: number;
  /** How strongly the black shimmers. */
  sheen?: number;
  /** How deeply it is pitted. */
  grain?: number;
}

/** Distances to an edge are stored up to this far. */
export const MARK_REACH = 0.04;
const byte = (x: number) => Math.round(255 * clamp(x, 0, 1));
/** Stored as square roots, which keeps dark tones apart in 8 bits. */
const tone = (rgb: Rgb) => rgb.map((c) => byte(Math.sqrt(c)));

/** Bones for a whole shape, or for each point of it. */
type Pulls = Pull | ((p: THREE.Vector3) => Pull);

/** Finishes a shape: colours every vertex, and hangs it on its bones. */
export function part(g: THREE.BufferGeometry, pull: Pulls, look: Look | ((p: THREE.Vector3, vertex: number) => Look)) {
  const { position } = g.attributes;
  const n = position.count;
  const [tint, mark, trait, index, weight] = [0, 0, 0, 0, 0].map(() => new Uint8Array(n * 4));
  const p = V3();
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(position as THREE.BufferAttribute, i);
    const { tint: rgb, mark: marking, open = 1, gloss = 0.5, sheen = 0, grain = 0.3 } = typeof look === 'function' ? look(p, i) : look;
    tint.set([...tone(rgb), byte(marking ? 0.5 + (0.5 * marking.inside) / MARK_REACH : 0)], i * 4);
    mark.set([...tone(marking?.tint ?? rgb), 255], i * 4);
    trait.set([open, gloss, sheen, grain].map(byte), i * 4);
    const { bones, share } = typeof pull === 'function' ? pull(p) : pull;
    index.set([bones[0], bones[1], 0, 0], i * 4);
    const second = byte(share);
    weight.set([255 - second, second, 0, 0], i * 4);
  }
  Object.entries({ aTint: tint, aMark: mark, aTrait: trait, skinWeight: weight }).forEach(([name, data]) => g.setAttribute(name, new THREE.BufferAttribute(data, 4, true)));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  return g;
}

interface Fuzz {
  count: number;
  long: readonly [least: number, most: number];
  /** Added to the way out from the surface, to comb the hair flat. */
  comb?: THREE.Vector3;
  radius?: number;
  tint?: Rgb;
  /** Leaves bare patches. */
  where?: (p: THREE.Vector3) => boolean;
}
const { rnd, rr } = makeRng(90210);

/** Hair, spread evenly over a finished part and moving with it. */
export function fuzz(g: THREE.BufferGeometry, pull: Pulls, { count, long, comb = V3(), radius = 0.0014, tint = TONE.hair, where = () => true }: Fuzz) {
  const { position, normal } = g.attributes as Record<string, THREE.BufferAttribute>;
  const corners = g.index!.array;
  const [a, b, c, n] = [V3(), V3(), V3(), V3()];
  const faces = corners.length / 3;
  const areas = new Float32Array(faces);
  let total = 0;
  for (let f = 0; f < faces; f++) {
    a.fromBufferAttribute(position, corners[f * 3]);
    b.fromBufferAttribute(position, corners[f * 3 + 1]).sub(a);
    c.fromBufferAttribute(position, corners[f * 3 + 2]).sub(a);
    areas[f] = total += b.cross(c).length();
  }
  /** The face that a random share of the whole area falls in. */
  const pickFace = () => {
    const goal = rnd() * total;
    let [low, high] = [0, faces - 1];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (areas[middle] < goal) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  const hairs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const vertex = corners[pickFace() * 3];
    a.fromBufferAttribute(position, vertex);
    if (!where(a)) continue;
    n.fromBufferAttribute(normal, vertex);
    const way = n.clone().add(comb).add(V3(rr(-0.25, 0.25), rr(-0.25, 0.25), rr(-0.25, 0.25))).normalize();
    const root = a.clone().addScaledVector(n, -0.002).add(V3(rr(-0.003, 0.003), rr(-0.003, 0.003), rr(-0.003, 0.003)));
    hairs.push(part(hair(root, way, rr(...long), radius), typeof pull === 'function' ? pull(a) : pull, { tint, gloss: 0.35, grain: 0, open: 0.85 }));
  }
  return hairs;
}
