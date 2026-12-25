/** CHAINS: soft ropes of cells carried by the current and held loosely around the large diatom. */
import * as THREE from 'three';
import { Swarm, addBody, type Anatomy } from '../bodies';
import { anchorOf, currentAt, keepClear, type Orbit } from '../current';
import { TAU, UP, V3, around, makeRng, times } from '../utils';
import { beadCell, bristleCell } from './species';

const { rnd, rr } = makeRng(1201);
/** Nothing drifts closer to the large diatom than this. */
const CLEARANCE = 3.4;
const TIGHTENING_PASSES = 4;
const STIFFNESS = 0.08;

interface Joint {
  p: THREE.Vector3;
  v: THREE.Vector3;
}

interface Chain {
  joints: Joint[];
  spacing: number;
  /** Pulls on the middle of the chain. */
  orbit: Orbit;
  body: THREE.Group;
  swarm: Swarm;
  places: THREE.Matrix4[];
}
export const chains: Chain[] = [];

interface ChainSpec {
  cells: number;
  spacing: number;
  radius: number;
  y: number;
  angle: number;
  sway?: boolean;
}

function addChain(anatomy: Anatomy, { cells, spacing, radius, y, angle, sway }: ChainSpec) {
  const dir = V3(rr(-1, 1), rr(-0.4, 0.4), rr(-1, 1)).normalize();
  const middle = around(angle, radius, y);
  const body = addBody(middle);
  const hue = rnd();
  chains.push({
    joints: times(cells + 1, (i) => ({ p: middle.clone().addScaledVector(dir, (i - cells / 2) * spacing), v: V3() })),
    spacing,
    orbit: { radius, y, angle, speed: rr(0.02, 0.05) * (rnd() < 0.5 ? 1 : -1), bob: [0.6, 0.13] },
    body,
    swarm: new Swarm(anatomy, times(cells, (i) => hue + i * 0.035 + rr(-0.05, 0.05)), body, { sway }),
    places: times(cells, () => new THREE.Matrix4()),
  });
}
const CHAINS_PER_SPECIES = 3;
const BRISTLE_SPACING = 0.42;
const BEAD_SPACING = 0.27;
/** Chains of one species start evenly spread around the middle. */
const spread = (i: number, from: number) => (i / CHAINS_PER_SPECIES) * TAU + from;
times(CHAINS_PER_SPECIES, (i) =>
  addChain(bristleCell(BRISTLE_SPACING), {
    cells: 7,
    spacing: BRISTLE_SPACING,
    radius: rr(5, 8),
    y: rr(-2.5, 3),
    angle: spread(i, 0.4),
    sway: true,
  }),
);
times(CHAINS_PER_SPECIES, (i) =>
  addChain(beadCell(BEAD_SPACING), { cells: 12, spacing: BEAD_SPACING, radius: rr(4.5, 7.5), y: rr(-3, 3), angle: spread(i, 1.4) }),
);

const flow = V3();
const step = V3();

function drift({ joints, orbit }: Chain, dt: number, t: number) {
  const anchor = anchorOf(orbit, t);
  joints.forEach(({ p, v }, i) => {
    currentAt(p, t, flow).multiplyScalar(1 + 0.25 * Math.sin(i * 0.9 + t * 0.7));
    v.addScaledVector(flow.sub(v), dt * 1.5);
    if (i === joints.length >> 1) v.addScaledVector(step.subVectors(anchor, p), dt * 0.12);
    keepClear(p, v, CLEARANCE, dt);
    p.addScaledVector(v, dt);
  });
}

/** Pulls every pair of neighbours back to the right distance, then resists sharp bends. */
function holdTogether({ joints, spacing }: Chain) {
  for (let pass = 0; pass < TIGHTENING_PASSES; pass++)
    for (let i = 0; i < joints.length - 1; i++) {
      const [a, b] = [joints[i].p, joints[i + 1].p];
      const length = step.subVectors(b, a).length();
      const correction = ((length - spacing) / length) * 0.5;
      a.addScaledVector(step, correction);
      b.addScaledVector(step, -correction);
    }
  for (let i = 1; i < joints.length - 1; i++) {
    const halfway = step.addVectors(joints[i - 1].p, joints[i + 1].p).multiplyScalar(0.5);
    joints[i].p.lerp(halfway, STIFFNESS);
  }
}

const spin = new THREE.Quaternion();
const lean = new THREE.Quaternion();
const middle = V3();
const ONE = V3(1, 1, 1);

function placeCells({ joints, body, swarm, places }: Chain, t: number) {
  body.position.copy(joints[joints.length >> 1].p);
  places.forEach((m, i) => {
    const [a, b] = [joints[i].p, joints[i + 1].p];
    lean.setFromUnitVectors(UP as THREE.Vector3, step.subVectors(b, a).normalize());
    spin.setFromAxisAngle(UP as THREE.Vector3, i * 0.4 + t * 0.05);
    m.compose(middle.addVectors(a, b).multiplyScalar(0.5).sub(body.position), lean.multiply(spin), ONE);
  });
  swarm.arrange(places);
}

export function updateChains(dt: number, t: number) {
  chains.forEach((chain) => {
    drift(chain, dt, t);
    holdTogether(chain);
    placeCells(chain, t);
  });
}
