/** Shape builders, plus the assembler that merges a rigid part into a single mesh. */
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Paint } from './finish';
import { TAU, V3, clamp, ramp, type Rng } from './utils';

type Vec3 = THREE.Vector3;
/** Radius at a fraction along a length. */
type Profile = (t: number) => number;
/** Signed distance to a surface: negative inside. */
type Field = (p: Vec3) => number;

/* ---------- surfaces ---------- */

interface GridOptions {
  /** Join the last column to the first, making a tube. Closed surfaces carry no uv. */
  closed?: boolean;
}

/** A surface from a function of (u, v). It faces the direction of du x dv. */
export function grid(nu: number, nv: number, at: (u: number, v: number) => Vec3, { closed = false }: GridOptions = {}) {
  const cols = closed ? nv : nv + 1;
  const pos = new Float32Array((nu + 1) * cols * 3);
  const uv = new Float32Array((nu + 1) * cols * 2);
  const index: number[] = [];
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j < cols; j++) {
      const k = i * cols + j;
      at(i / nu, j / nv).toArray(pos, k * 3);
      uv.set([i / nu, j / nv], k * 2);
    }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * cols + j;
      const a1 = i * cols + ((j + 1) % cols);
      index.push(a, a + cols, a1, a + cols, a1 + cols, a1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (!closed) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  if (closed) [0, nu].forEach((row) => smoothPole(g, row * cols, cols));
  return g;
}

/** Where a row of vertices meets at one point, share one normal so the tip is not faceted. */
function smoothPole(g: THREE.BufferGeometry, start: number, count: number) {
  const { position, normal } = g.attributes;
  const first = V3().fromBufferAttribute(position, start);
  const sum = V3();
  for (let i = start; i < start + count; i++) {
    if (V3().fromBufferAttribute(position, i).distanceTo(first) > 1e-6) return;
    sum.add(V3().fromBufferAttribute(normal, i));
  }
  sum.normalize();
  for (let i = start; i < start + count; i++) normal.setXYZ(i, sum.x, sum.y, sum.z);
}

interface RodOptions {
  rings?: number;
  sides?: number;
  /** Radius multiplier around the rod, for flattened or ridged sections. */
  section?: (angle: number, t: number) => number;
}

/** A rod along +Z. Where the profile reaches zero the end is closed. */
export const rod = (length: number, radius: Profile, { rings = 16, sides = 14, section = () => 1 }: RodOptions = {}) =>
  grid(
    rings,
    sides,
    (t, v) => {
      const a = v * TAU;
      const r = radius(t) * section(a, t);
      return V3(r * Math.cos(a), -r * Math.sin(a), t * length);
    },
    { closed: true },
  );

export const rodX = (length: number, radius: Profile, options?: RodOptions) =>
  rod(length, radius, options).rotateY(Math.PI / 2);

/** A rod that follows a curve. Where the profile reaches zero the end is closed. */
export function sweep(curve: THREE.Curve<Vec3>, radius: Profile, { rings = 32, sides = 12, section = () => 1 }: RodOptions = {}) {
  const { normals, binormals } = curve.computeFrenetFrames(rings, false);
  const centres = curve.getSpacedPoints(rings);
  return grid(
    rings,
    sides,
    (t, v) => {
      const k = Math.round(t * rings);
      const a = v * TAU;
      const r = radius(t) * section(a, t);
      return centres[k].clone().addScaledVector(normals[k], Math.cos(a) * r).addScaledVector(binormals[k], -Math.sin(a) * r);
    },
    { closed: true },
  );
}

/** Rounds off both ends of a profile so the rod is closed. */
export const capped =
  (radius: Profile, start = 0.05, end = start): Profile =>
  (t) => {
    const near = t < start ? 1 - t / start : t > 1 - end ? 1 - (1 - t) / end : 0;
    return radius(t) * Math.sqrt(Math.max(0, 1 - near * near));
  };

/* ---------- blended organic forms ---------- */

export const ellipsoid = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): Field =>
  ({ x, y, z }) => {
    const px = (x - cx) / rx;
    const py = (y - cy) / ry;
    const pz = (z - cz) / rz;
    const k0 = Math.hypot(px, py, pz);
    return (k0 * (k0 - 1)) / Math.max(Math.hypot(px / rx, py / ry, pz / rz), 1e-6);
  };
/** Union with a soft seam of width `k`. */
export function blend(k: number, ...distances: number[]) {
  return distances.reduce((a, b) => {
    const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
    return b + (a - b) * h - k * h * (1 - h);
  });
}

interface MoldOptions {
  centre: Vec3;
  /** Any radius that encloses the whole form. */
  reach: number;
  rings: number;
  sides: number;
}

/** Skins a field whose whole surface is visible from `centre`. Poles lie along Z. */
export function mold(field: Field, { centre, reach, rings, sides }: MoldOptions) {
  const p = V3();
  return grid(
    rings,
    sides,
    (u, v) => {
      const theta = u * Math.PI;
      const phi = v * TAU;
      const dir = V3(Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta));
      let t = reach;
      for (let i = 0; i < 48; i++) {
        const d = field(p.copy(centre).addScaledVector(dir, t));
        if (d < 2e-4) break;
        t -= d * 0.8;
      }
      return dir.multiplyScalar(t).add(centre);
    },
    { closed: true },
  );
}

/** Moves every vertex of a shape in place, then relights it. */
export function reshape(g: THREE.BufferGeometry, move: (p: Vec3) => void) {
  const { position } = g.attributes;
  const p = V3();
  for (let i = 0; i < position.count; i++) {
    move(p.fromBufferAttribute(position, i));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Random points spread evenly over a surface. */
export function scatter(g: THREE.BufferGeometry, count: number, { rnd }: Rng, keep: (p: Vec3, n: Vec3) => boolean = () => true) {
  const { position, normal } = g.attributes;
  const index = g.index!;
  const corner = (attribute: typeof position, i: number) => V3().fromBufferAttribute(attribute, index.getX(i));
  const triangle = new THREE.Triangle();
  const areas: number[] = [];
  let total = 0;
  for (let i = 0; i < index.count; i += 3) {
    triangle.set(corner(position, i), corner(position, i + 1), corner(position, i + 2));
    areas.push((total += triangle.getArea()));
  }
  const found: { point: Vec3; normal: Vec3 }[] = [];
  for (let tries = 0; found.length < count && tries < count * 20; tries++) {
    const target = rnd() * total;
    let lo = 0;
    let hi = areas.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (areas[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const a = Math.sqrt(rnd());
    const b = rnd();
    const weights = [1 - a, a * (1 - b), a * b];
    const mix = (attribute: typeof position) =>
      weights.reduce((sum, w, k) => sum.addScaledVector(corner(attribute, lo * 3 + k), w), V3());
    const point = mix(position);
    const n = mix(normal).normalize();
    if (keep(point, n)) found.push({ point, normal: n });
  }
  return found;
}

/* ---------- assembling ---------- */

/** Surface settings, stored per vertex so differently finished pieces can share a mesh. */
interface Look extends Paint {
  rough: number;
  /** Strength of the clear lacquer reflection. */
  coat: number;
  /** 1 is fully open to the surroundings, 0 fully shadowed. */
  open: number;
  /** Strength of the baked micro-relief. */
  relief: number;
}
/** `uv` stays at zero on closed surfaces, which carry none. */
type LookAt = Partial<Look> | ((p: Vec3, n: Vec3, uv: THREE.Vector2) => Partial<Look>);

const PLAIN: Look = { hue: 0, sat: 0, light: 0.5, glow: 0, rough: 0.5, coat: 0, open: 1, relief: 1 };

/** Writes the settings into the vertex attributes `surface.ts` reads. */
export function paint(g: THREE.BufferGeometry, look: LookAt, base: Partial<Look> = {}) {
  const { position, normal, uv } = g.attributes;
  const colour = new Uint8Array(position.count * 4);
  const finish = new Uint8Array(position.count * 4);
  const p = V3();
  const n = V3();
  const at = new THREE.Vector2();
  const bytes = (values: number[]) => values.map((x) => clamp(x, 0, 1) * 255);
  for (let i = 0; i < position.count; i++) {
    if (uv) at.fromBufferAttribute(uv as THREE.BufferAttribute, i);
    const own = typeof look === 'function' ? look(p.fromBufferAttribute(position, i), n.fromBufferAttribute(normal, i), at) : look;
    const l = { ...PLAIN, ...base, ...own };
    colour.set(bytes([(l.hue + 0.5) / 2, l.sat, l.light, l.glow]), i * 4);
    finish.set(bytes([l.rough, l.coat, l.open, l.relief]), i * 4);
  }
  g.setAttribute('aColour', new THREE.BufferAttribute(colour, 4, true));
  g.setAttribute('aFinish', new THREE.BufferAttribute(finish, 4, true));
  return g;
}

/** Collects the pieces of one rigid part and merges them into a single draw call. */
export class Part {
  private readonly pieces: THREE.BufferGeometry[] = [];
  constructor(private readonly base: Partial<Look> = {}) {}
  add(g: THREE.BufferGeometry, look: LookAt = {}, place?: THREE.Matrix4 | Vec3) {
    paint(g, look, this.base);
    g.deleteAttribute('uv');
    if (place instanceof THREE.Matrix4) g.applyMatrix4(place);
    else if (place) g.translate(place.x, place.y, place.z);
    this.pieces.push(g);
    return this;
  }
  geometry() {
    return BufferGeometryUtils.mergeBufferGeometries(this.pieces);
  }
  build(parent: THREE.Object3D, material: THREE.Material) {
    return mesh(this.geometry(), material, parent);
  }
}

export function mesh(g: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D) {
  const m = new THREE.Mesh(g, material);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function group(parent: THREE.Object3D, position = V3()) {
  const g = new THREE.Group();
  g.position.copy(position);
  parent.add(g);
  return g;
}

/** Smooth ball or egg. */
export const ball = (rx: number, ry = rx, rz = rx, rings = 16, sides = 20) =>
  mold(ellipsoid(0, 0, 0, rx, ry, rz), { centre: V3(), reach: Math.max(rx, ry, rz) * 1.01, rings, sides });

/** Places something that points along +Z at `at`, pointing along `dir`. */
export const aim = (at: Vec3, dir: Vec3) =>
  new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), dir.clone().normalize()), V3(1, 1, 1));

/** One geometry drawn at many places in a single call, each copy optionally dimmed or tinted. */
export function repeat(
  g: THREE.BufferGeometry,
  material: THREE.Material,
  places: THREE.Matrix4[],
  parent: THREE.Object3D,
  tones?: THREE.Color[],
) {
  const m = new THREE.InstancedMesh(g, material, places.length);
  places.forEach((place, i) => m.setMatrixAt(i, place));
  tones?.forEach((tone, i) => m.setColorAt(i, tone));
  m.castShadow = m.receiveShadow = true;
  // Bounds only cover the first copy, so let every copy draw.
  m.frustumCulled = false;
  parent.add(m);
  return m;
}

const [ax, ay, az] = [V3(), V3(), V3()];
const basis = new THREE.Matrix4();
/** Turns +X from `from` towards `to`, keeping +Y as close to `up` as it can. */
function basisAlong(from: Vec3, to: Vec3, up: Vec3) {
  ax.subVectors(to, from).normalize();
  az.crossVectors(ax, up).normalize();
  ay.crossVectors(az, ax);
  return basis.makeBasis(ax, ay, az);
}
/** Stretches an object that lies along +X between two points. */
export function orient(o: THREE.Object3D, from: Vec3, to: Vec3, up: Vec3) {
  o.quaternion.setFromRotationMatrix(basisAlong(from, to, up));
  o.position.copy(from);
}
/** The same, as a matrix for placing a piece in a `Part`. */
export const between = (from: Vec3, to: Vec3, up = V3(0, 1, 0)) => basisAlong(from, to, up).clone().setPosition(from);

/* ---------- jointed things ---------- */

/** Where each link of a chain begins. */
export function startsOf(lengths: readonly number[]) {
  let end = 0;
  return lengths.map((length) => (end += length) - length);
}

/** One skin over a chain of bones along +Z, so however many links it has it costs a single draw call. */
export function chain(skin: THREE.BufferGeometry, lengths: readonly number[], material: THREE.Material, parent: THREE.Object3D) {
  const joints = lengths.map(() => new THREE.Bone());
  const starts = startsOf(lengths);
  joints.slice(1).forEach((joint, i) => {
    joint.position.z = lengths[i];
    joints[i].add(joint);
  });
  const { position } = skin.attributes;
  const bones = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i);
    let own = 0;
    while (own + 1 < starts.length && starts[own + 1] <= z) own++;
    // Blended across each joint, so the chain curves instead of kinking.
    const past = (z - starts[own]) / lengths[own] - 0.5;
    const other = clamp(own + (past < 0 ? -1 : 1), 0, lengths.length - 1);
    const share = 0.5 * ramp(0.2, 0.5, Math.abs(past));
    bones.set([own, other, 0, 0], i * 4);
    weights.set([1 - share, share, 0, 0], i * 4);
  }
  skin.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
  skin.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  const m = new THREE.SkinnedMesh(skin, material);
  m.castShadow = m.receiveShadow = true;
  // The bounds describe the unbent shape.
  m.frustumCulled = false;
  parent.add(m);
  m.add(joints[0]);
  m.bind(new THREE.Skeleton(joints));
  return joints;
}
