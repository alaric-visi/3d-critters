/** One of the two daughter cells of the large diatom: shell, contents and nucleus as meshes. */
import * as THREE from 'three';
import { gel, glass, tissue, type Fade } from '../materials';
import { GIRDLE_TOP, HALF, cellContents, chloroplastPoints, lowerGirdle, nucleusCore, nucleusShape, upperGirdle, valveShell } from './anatomy';

/** How a daughter cell is laid out at one moment. Sizes run from 0 (absent) to 1. */
export interface CellPose {
  /** Height of the cell's middle. */
  y: number;
  topValve: number;
  bottomValve: number;
  /** Lengths of the two halves of the girdle. */
  upperGirdle: number;
  lowerGirdle: number;
  contents: number;
}

/** Half a turn, which points a part downwards. */
const FLIPPED = Math.PI;
const NUCLEUS_SIZE = 0.26;
/** Drawing order within the whole diatom, from the farthest walls to the nearest. */
const LAYERS = { contents: 0, nucleus: 1, outerFar: 2, sleeveFar: 3, newFar: 4, newNear: 5, sleeveNear: 6, outerNear: 7, girdleNear: 8 };
/** Added to every layer of a cell to draw it after its sister. */
const SISTER = 10;
const SMALLEST = 0.01;

type Layered = { object: THREE.Object3D; layer: number };

export class HeroCell {
  readonly node = new THREE.Object3D();
  readonly fade: Fade = { value: 1 };
  private readonly parts: Layered[] = [];
  private readonly glass = { far: glass({ inner: true, fade: this.fade }), near: glass({ fade: this.fade }) };
  private readonly bands = {
    far: glass({ inner: true, fade: this.fade, telescoping: true }),
    near: glass({ fade: this.fade, telescoping: true }),
  };
  private readonly top: THREE.Object3D;
  private readonly bottom: THREE.Object3D;
  private readonly upper: THREE.Object3D;
  private readonly lower: THREE.Object3D;
  private readonly contents = new THREE.Object3D();
  private readonly nucleus = new THREE.Object3D();

  /** `oldValve` is the one the cell keeps from its parent; the other grows during division. */
  constructor(oldValve: 'top' | 'bottom') {
    const [old, grown] = [[LAYERS.outerFar, LAYERS.outerNear] as const, [LAYERS.newFar, LAYERS.newNear] as const];
    this.top = this.walls(valveShell, this.glass, oldValve === 'top' ? old : grown);
    this.bottom = this.walls(valveShell, this.glass, oldValve === 'top' ? grown : old);
    this.upper = this.walls(upperGirdle, this.bands, [LAYERS.outerFar, LAYERS.girdleNear]);
    this.lower = this.walls(lowerGirdle, this.bands, [LAYERS.sleeveFar, LAYERS.sleeveNear]);
    this.top.position.y = HALF;
    this.bottom.position.y = -HALF;
    this.upper.position.y = GIRDLE_TOP;
    this.lower.position.y = -GIRDLE_TOP;
    this.bottom.rotation.x = this.lower.rotation.x = FLIPPED;

    const living = tissue({ fade: this.fade });
    const sap = gel({ colour: new THREE.Color(0.62, 0.72, 0.55), middle: 0.3, edge: 0.75, grain: 0.8, fade: this.fade });
    this.add(new THREE.Mesh(cellContents, living), this.contents, LAYERS.contents);
    this.add(new THREE.Mesh(nucleusCore, living), this.nucleus, LAYERS.contents);
    this.add(new THREE.Mesh(nucleusShape, sap), this.nucleus, LAYERS.nucleus);
    this.contents.add(this.nucleus);
    this.node.add(this.contents);
  }

  private add(object: THREE.Object3D, parent: THREE.Object3D, layer: number) {
    object.renderOrder = layer;
    this.parts.push({ object, layer });
    parent.add(object);
  }

  private walls(shape: THREE.BufferGeometry, material: { far: THREE.Material; near: THREE.Material }, [far, near]: readonly [number, number]) {
    const holder = new THREE.Object3D();
    this.add(new THREE.Mesh(shape, material.far), holder, far);
    this.add(new THREE.Mesh(shape, material.near), holder, near);
    this.node.add(holder);
    return holder;
  }

  layOut(pose: CellPose) {
    this.node.position.set(0, pose.y, 0);
    const stretch = (part: THREE.Object3D, across: number, along: number) => {
      part.visible = Math.min(across, along) > SMALLEST;
      if (part.visible) part.scale.set(across, along, across);
    };
    stretch(this.top, pose.topValve, 1);
    stretch(this.bottom, pose.bottomValve, 1);
    stretch(this.upper, 1, pose.upperGirdle);
    stretch(this.lower, 1, pose.lowerGirdle);
    stretch(this.contents, pose.contents, pose.contents);
  }

  /** The nucleus swells and shrinks very slightly. */
  pulse(t: number) {
    this.nucleus.scale.setScalar(NUCLEUS_SIZE * (1 + 0.04 * Math.sin(t * 1.3)));
  }

  /** Whether to draw this cell whole after its sister, once they have parted. */
  drawAfterSister(after: boolean) {
    this.parts.forEach(({ object, layer }) => (object.renderOrder = layer + (after ? SISTER : 0)));
  }

  get isLiving() {
    return this.node.visible && this.contents.visible;
  }

  /** Where one of the chloroplasts is in the world. `choice` runs from 0 to 1. */
  chloroplastAt(choice: number) {
    return this.contents.localToWorld(chloroplastPoints[Math.floor(choice * chloroplastPoints.length)].clone());
  }
}
