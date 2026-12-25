/**
 * SKIN
 * Gathers every rigid part of a jointed animal into one mesh, and all its hair into another. Each vertex remembers which
 * joint it rides on, so the graphics chip does the posing and the whole animal costs two draw calls.
 */
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addHair, type Hair, type HairStyle } from './hair';
import { scene } from './scene';
import { V3, clamp } from './utils';

/** A finished part and what grows on it, in the frame of the joint it belongs to. */
export interface Limb {
  shape: THREE.BufferGeometry;
  hairs?: Hair[];
}
type Axis = 'x' | 'z';

/** A part spread over a row of joints. `at` says how far along the row a point is: 2.5 is half way from joint 2 to 3. */
interface Spread {
  frame: THREE.Object3D;
  joints: readonly THREE.Object3D[];
  at: (p: THREE.Vector3) => number;
}

/** The same shape seen in a mirror, still the right way out. */
function mirrorShape(shape: THREE.BufferGeometry, axis: Axis) {
  const g = shape.clone();
  const component = axis === 'x' ? 0 : 2;
  [g.attributes.position, g.attributes.normal].forEach(({ array }) => {
    const values = array as Float32Array;
    for (let i = component; i < values.length; i += 3) values[i] *= -1;
  });
  const index = g.index!.array as Uint16Array;
  for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  return g;
}
const mirrorVector = (v: THREE.Vector3, axis: Axis) => v.clone().setComponent(axis === 'x' ? 0 : 2, axis === 'x' ? -v.x : -v.z);
const mirrorHair = (hair: Hair, axis: Axis): Hair => ({ ...hair, root: mirrorVector(hair.root, axis), dir: mirrorVector(hair.dir, axis), out: mirrorVector(hair.out, axis) });

export function mirrorLimb({ shape, hairs = [] }: Limb, axis: Axis): Limb {
  return { shape: mirrorShape(shape, axis), hairs: hairs.map((hair) => mirrorHair(hair, axis)) };
}

/** Three.js would do this at the first frame, but the hair reads the joints from the same texture. */
function keepInTexture(skeleton: THREE.Skeleton) {
  // Four pixels to a joint, and a power of two on each side.
  const size = Math.max(4, THREE.MathUtils.ceilPowerOfTwo(Math.sqrt(skeleton.bones.length * 4)));
  const matrices = new Float32Array(size * size * 4);
  matrices.set(skeleton.boneMatrices);
  skeleton.boneMatrices = matrices;
  skeleton.boneTexture = new THREE.DataTexture(matrices, size, size, THREE.RGBAFormat, THREE.FloatType);
  skeleton.boneTextureSize = size;
}

export class Skin {
  private readonly shapes: THREE.BufferGeometry[] = [];
  private readonly hairs: (Hair & { joint: number })[] = [];
  private readonly joints: THREE.Object3D[] = [];

  /** Joints must already be where they will be when `build` is called. */
  attach(limb: Limb, to: THREE.Object3D | Spread) {
    const spread = to instanceof THREE.Object3D ? { frame: to, joints: [to], at: () => 0 } : to;
    const { frame, at } = spread;
    const ids = spread.joints.map((joint) => this.idOf(joint));
    const last = ids.length - 1;
    const g = limb.shape.clone();
    const { position } = g.attributes;
    const bones = new Uint8Array(position.count * 4);
    const weights = new Uint8Array(position.count * 4);
    const p = V3();
    for (let i = 0; i < position.count; i++) {
      const place = clamp(at(p.fromBufferAttribute(position, i)), 0, last);
      const own = Math.min(last, Math.floor(place));
      const share = Math.round((place - own) * 255);
      bones.set([ids[own], ids[Math.min(last, own + 1)]], i * 4);
      weights.set([255 - share, share], i * 4);
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
    frame.updateWorldMatrix(true, false);
    g.applyMatrix4(frame.matrixWorld);
    this.shapes.push(g);
    limb.hairs?.forEach((hair) => {
      this.hairs.push({
        ...hair,
        root: hair.root.clone().applyMatrix4(frame.matrixWorld),
        dir: hair.dir.clone().transformDirection(frame.matrixWorld),
        out: hair.out.clone().transformDirection(frame.matrixWorld),
        joint: ids[Math.round(clamp(at(hair.root), 0, last))],
      });
    });
    return this;
  }

  /** `middle` is what the distance to the camera is measured from. */
  build(material: THREE.Material, middle: THREE.Object3D, style?: HairStyle) {
    this.joints.forEach((joint) => joint.updateWorldMatrix(true, false));
    const skeleton = new THREE.Skeleton(this.joints as THREE.Bone[]);
    keepInTexture(skeleton);
    const m = new THREE.SkinnedMesh(BufferGeometryUtils.mergeBufferGeometries(this.shapes), material);
    m.bind(skeleton, new THREE.Matrix4());
    m.castShadow = m.receiveShadow = true;
    // The bounds describe the animal before it is posed.
    m.frustumCulled = false;
    scene.add(m);
    const coat = this.hairs.length ? addHair(skeleton, middle, this.hairs, style) : null;
    return { mesh: m, coat };
  }

  private idOf(joint: THREE.Object3D) {
    const known = this.joints.indexOf(joint);
    return known >= 0 ? known : this.joints.push(joint) - 1;
  }
}
