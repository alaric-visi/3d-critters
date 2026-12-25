/** The spire: stepped, cracked ledges falling into the clouds, and the summit with its gravel and boulders. */
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cells, fbm } from '../noise';
import { scene } from '../scene';
import { bell, clamp, lerp, makeRng, ramp, TAU, V3 } from '../utils';
import { rockMaterial } from './rock';
import { cliffRadius, PERCH_BEARING, summitHeight } from './shape';
import { gridGeometry, stoneGeometry } from './stone';

const { rnd, rr } = makeRng(9041);

const AROUND = 288;
const DOWN = 210;
/** Just below the floor of the clouds. */
const FOOT = -27;
/** Height of a full turn of the noise patterns. */
const TILE = 14;

const roughness = fbm(9, 7, 6, 101);
const layerNoise = fbm(3, 24, 3, 111);
const slabs = cells(11, 13, 121);
const fissures = cells(17, 4, 131);

/** How far the face is cut back from its bare form. The rim is left alone, so stones and feet still rest on it. */
function cutBack(y: number, a: number) {
  const u = a / TAU;
  const v = y / TILE;
  const bedding = y * 1.15 + (roughness(u, v) - 0.5) * 1.5;
  const step = bedding - Math.floor(bedding);
  // Each bed juts out at its top and is worn back beneath.
  const ledge = (1 - ramp(0.55, 1, step)) * ramp(0, 0.12, step) * (0.1 + 0.3 * layerNoise(u, Math.floor(bedding) / 24));
  const joint = 0.2 * (1 - ramp(0, 0.16, slabs.border(u, v))) + 0.3 * (1 - ramp(0, 0.1, fissures.border(u, v)));
  const rubble = (0.62 - roughness(u * 2, v * 2)) * 0.3;
  return clamp(ledge + joint + rubble, -0.06, 0.6) * ramp(0, 0.7, -y);
}

function cliff() {
  const open: number[] = [];
  const g = gridGeometry(DOWN, AROUND, (u, v) => {
    const a = v * TAU;
    const y = FOOT * Math.pow(u, 1.12);
    const bare = cliffRadius(y, a);
    const cut = cutBack(y, a);
    const r = bare * 0.999 - cut;
    const rim = summitHeight(Math.cos(a) * bare * 0.999, Math.sin(a) * bare * 0.999);
    open.push(clamp(1.05 - cut * 1.7, 0.25, 1));
    return [Math.cos(a) * r, y + Math.min(0, rim), Math.sin(a) * r];
  });
  g.setAttribute('aOpen', new THREE.Float32BufferAttribute(open, 1));
  return g;
}

const ground = fbm(7, 7, 6, 141);
const cracks = cells(9, 9, 151);
function summit() {
  const open: number[] = [];
  const g = gridGeometry(110, AROUND, (u, v) => {
    const a = v * TAU;
    const r = u * cliffRadius(0, a) * 0.999;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const inner = 1 - ramp(0.9, 1, u);
    const crack = 1 - ramp(0, 0.13, cracks.border(x / 8, z / 8));
    open.push(1 - 0.65 * crack * inner);
    return [x, summitHeight(x, z) - (0.11 * crack + 0.09 * (ground(x / 8, z / 8) - 0.45)) * inner, z];
  });
  g.setAttribute('aOpen', new THREE.Float32BufferAttribute(open, 1));
  return g;
}

/** A stone set down at bearing `a` and distance `r`, sunk a little into the ground. */
function lay(geometry: THREE.BufferGeometry, a: number, r: number, size: THREE.Vector3, sink: number) {
  const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-0.3, 0.3), rnd() * TAU, rr(-0.3, 0.3)));
  const at = V3(x, summitHeight(x, z) + size.y * sink, z);
  return geometry.applyMatrix4(new THREE.Matrix4().compose(at, turn, size));
}
function boulders() {
  return [
    { turn: -1.9, r: 2.1, s: 0.5, tall: 0.6 },
    { turn: 2.4, r: 2.3, s: 0.42, tall: 0.7 },
    { turn: -0.9, r: 2.6, s: 0.3, tall: 0.8 },
    { turn: 2.9, r: 2.45, s: 0.24, tall: 0.7 },
  ].map(({ turn, r, s, tall }) => lay(stoneGeometry(rnd, 40, 28), PERCH_BEARING + turn, r, V3(s, s * tall, s * 1.1), 0.5));
}
function gravel() {
  return Array.from({ length: 420 }, () => {
    const s = 0.012 + 0.06 * rnd() ** 3;
    return lay(stoneGeometry(rnd, 9, 6), rnd() * TAU, lerp(0.4, 2.85, Math.sqrt(rnd())), V3(s, s * rr(0.5, 0.9), s * rr(0.8, 1.3)), 0.25);
  });
}

const merged = BufferGeometryUtils.mergeBufferGeometries([cliff(), summit(), ...boulders(), ...gravel()]);
const spire = new THREE.Mesh(merged, rockMaterial());
spire.castShadow = spire.receiveShadow = true;
scene.add(spire);

/** Where grass finds a hold: thicker towards the rim, never where the dragon stands. */
export const grassHold = (r: number) => bell(r - 2.55, 0.45);
