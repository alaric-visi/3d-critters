/**
 * BODIES
 * Clear things have to be drawn from far to near. Each floating body is a group that is drawn whole,
 * in order of distance; inside one, far walls are drawn before near ones.
 * Use plain `Object3D`s, not groups, for the parts of a body: a nested group would leave the queue.
 */
import * as THREE from 'three';
import { handOver } from './geometry';
import { glass, tissue } from './materials';
import { camera, scene } from './scene';

const bodies: THREE.Group[] = [];

/** `renderOrder` of the parts within a body. */
export const Order = { contents: 0, farWall: 1, nearWall: 2 };
/** Drawn after every body. */
export const IN_FRONT = 1e4;

export function addBody(position?: THREE.Vector3) {
  const body = new THREE.Group();
  if (position) body.position.copy(position);
  bodies.push(body);
  scene.add(body);
  return body;
}

const distance = new WeakMap<THREE.Group, number>();
/** Call once the camera and every body are in place. */
export function sortBodies() {
  bodies.forEach((body) => distance.set(body, body.position.distanceToSquared(camera.position)));
  bodies.sort((a, b) => distance.get(b)! - distance.get(a)!).forEach((body, i) => (body.renderOrder = i + 1));
}

/* ---------- what bodies are made of ---------- */

/** One cell, or a rigid cluster of them: its glass and what lives inside. */
export interface Anatomy {
  shell: THREE.BufferGeometry;
  flesh: THREE.BufferGeometry;
}

const farWall = glass({ inner: true });
const nearWall = glass();
const swayingFarWall = glass({ inner: true, sway: true });
const swayingNearWall = glass({ sway: true });
const contents = tissue();

/** Adds an anatomy as three meshes: contents, far walls, near walls. */
export function embody({ shell, flesh }: Anatomy, parent: THREE.Object3D) {
  [shell, flesh].forEach(handOver);
  const parts = [
    { mesh: new THREE.Mesh(flesh, contents), order: Order.contents },
    { mesh: new THREE.Mesh(shell, farWall), order: Order.farWall },
    { mesh: new THREE.Mesh(shell, nearWall), order: Order.nearWall },
  ];
  parts.forEach(({ mesh, order }) => {
    mesh.renderOrder = order;
    parent.add(mesh);
  });
}

/** Many copies of one anatomy, each with its own hue, placed afresh every frame. */
export class Swarm {
  private readonly matrices: THREE.InstancedBufferAttribute;
  private readonly hues: THREE.InstancedBufferAttribute;
  private readonly order: number[];
  private readonly depth: number[];

  constructor(
    { shell, flesh }: Anatomy,
    private readonly ownHues: readonly number[],
    private readonly parent: THREE.Object3D,
    { sway = false } = {},
  ) {
    const count = ownHues.length;
    this.order = ownHues.map((_, i) => i);
    this.depth = ownHues.map(() => 0);
    this.matrices = new THREE.InstancedBufferAttribute(new Float32Array(count * 16), 16);
    this.hues = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
    [this.matrices, this.hues].forEach((attribute) => attribute.setUsage(THREE.DynamicDrawUsage));
    [shell, flesh].forEach(handOver);
    shell.setAttribute('aHue', this.hues);
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, order: number) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.instanceMatrix = this.matrices;
      mesh.renderOrder = order;
      // Bounds only cover the first copy, so let every copy draw.
      mesh.frustumCulled = false;
      parent.add(mesh);
    };
    add(flesh, contents, Order.contents);
    add(shell, sway ? swayingFarWall : farWall, Order.farWall);
    add(shell, sway ? swayingNearWall : nearWall, Order.nearWall);
  }

  /** Places every copy, relative to the parent. Farther copies go first so nearer glass covers them. */
  arrange(places: readonly THREE.Matrix4[]) {
    this.parent.updateWorldMatrix(true, false);
    const eye = camera.position.clone().applyMatrix4(this.parent.matrixWorld.clone().invert());
    places.forEach(({ elements: e }, i) => (this.depth[i] = (e[12] - eye.x) ** 2 + (e[13] - eye.y) ** 2 + (e[14] - eye.z) ** 2));
    this.order.sort((a, b) => this.depth[b] - this.depth[a]);
    this.order.forEach((from, to) => {
      places[from].toArray(this.matrices.array as Float32Array, to * 16);
      this.hues.setX(to, this.ownHues[from]);
    });
    this.matrices.needsUpdate = this.hues.needsUpdate = true;
  }
}
