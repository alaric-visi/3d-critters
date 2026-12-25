/** GLIDERS: raphid diatoms that slide back and forth over the marine snow, leaving glowing mucilage. */
import * as THREE from 'three';
import { Order, Swarm } from '../bodies';
import { boatCell } from '../colonies/species';
import { grid } from '../geometry';
import { SEA_GLSL, seaUniforms } from '../sea';
import { V3, makeRng, times } from '../utils';
import { RADIUS, snowball, surfaceAt } from './snowball';

const { rnd, rr, dir } = makeRng(4096);
const COUNT = 7;
/** Points remembered along each trail, and how often one is added. */
const TRAIL = 90;
const TRAIL_SECONDS = 0.08;
const TRAIL_WIDTH = 0.055;
const SIZE = { length: 0.43, width: 0.13 };

interface Glider {
  /** Where it is, as a direction from the middle of the clump. */
  out: THREE.Vector3;
  heading: THREE.Vector3;
  speed: number;
  /** 1 forwards, -1 backwards. */
  way: number;
  untilTurn: number;
  scale: THREE.Vector3;
  sinceTrail: number;
  /** Left and right edges of the trail, newest first. */
  edges: Float32Array;
}

export const gliders: Glider[] = times(COUNT, () => {
  const out = dir();
  const heading = dir();
  heading.addScaledVector(out, -heading.dot(out)).normalize();
  const at = out.clone().multiplyScalar(surfaceAt(out) + 0.02);
  return {
    out,
    heading,
    speed: rr(0.12, 0.2),
    way: 1,
    untilTurn: rr(3, 8),
    scale: V3(rr(0.85, 1.15), 1, rr(0.85, 1.1)),
    sinceTrail: 0,
    edges: new Float32Array(times(TRAIL * 2, () => at.toArray()).flat()),
  };
});

const cells = new Swarm(boatCell(SIZE.length, SIZE.width), times(COUNT, rnd), snowball);
const places = times(COUNT, () => new THREE.Matrix4());

/* ---------- trails ---------- */

/** One ribbon per glider in a single mesh. `uv` runs along the trail and across it. */
const VERTICES = TRAIL * 2;
const ribbons = new THREE.BufferGeometry();
const edges = new THREE.BufferAttribute(new Float32Array(COUNT * VERTICES * 3), 3).setUsage(THREE.DynamicDrawUsage);
{
  const strip = grid(TRAIL - 1, 1, (u, v) => V3(u, v, 0));
  ribbons.setAttribute('position', edges);
  ribbons.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(times(COUNT, () => Array.from(strip.attributes.uv.array)).flat()), 2));
  ribbons.setIndex(times(COUNT, (k) => Array.from(strip.index!.array, (i) => i + k * VERTICES)).flat());
}
const trails = new THREE.Mesh(
  ribbons,
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: seaUniforms,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      ${SEA_GLSL}
      varying vec2 vUv;
      void main() {
        float across = abs(vUv.y * 2.0 - 1.0);
        float fade = pow(1.0 - vUv.x, 1.6);
        float slime = texture2D(uGrain, vec2(vUv.x * 2.0, vUv.y * 0.2)).g;
        float thread = exp(-across * across * 40.0) + 0.35 * exp(-across * across * 5.0) * (0.4 + 1.2 * slime);
        gl_FragColor = vec4(shown(vec3(0.3, 0.72, 0.62) * thread * fade), 1.0);
      }`,
  }),
);
trails.frustumCulled = false;
trails.renderOrder = Order.nearWall + 1;
snowball.add(trails);

const side = V3();
const at = V3();

function layTrail(glider: Glider) {
  const { out, heading, edges: own } = glider;
  own.copyWithin(6, 0, (TRAIL - 1) * 6);
  at.copy(out).multiplyScalar(surfaceAt(out) + 0.03);
  side.crossVectors(heading, out).setLength(TRAIL_WIDTH);
  [-1, 1].forEach((s, i) => at.clone().addScaledVector(side, s).toArray(own, i * 3));
}

/* ---------- movement ---------- */

const axis = V3();
const across = V3();

function glide(glider: Glider, dt: number, t: number) {
  const { out, heading, speed } = glider;
  glider.untilTurn -= dt;
  if (glider.untilTurn <= 0) {
    glider.way *= -1;
    glider.untilTurn = rr(3, 9);
  }
  axis.crossVectors(out, heading).normalize();
  const angle = (speed * glider.way * dt) / RADIUS;
  out.applyAxisAngle(axis, angle).normalize();
  heading.applyAxisAngle(axis, angle).applyAxisAngle(out, 0.15 * Math.sin(t * 0.5 + speed * 40) * dt);
  heading.addScaledVector(out, -heading.dot(out)).normalize();
}

export function updateGliders(dt: number, t: number) {
  gliders.forEach((glider, i) => {
    glide(glider, dt, t);
    const { out, heading, scale } = glider;
    across.crossVectors(heading, out);
    places[i].makeBasis(heading, out, across).scale(scale).setPosition(at.copy(out).multiplyScalar(surfaceAt(out) + 0.05));
    glider.sinceTrail += dt;
    if (glider.sinceTrail <= TRAIL_SECONDS) return;
    glider.sinceTrail = 0;
    layTrail(glider);
    edges.set(glider.edges, i * VERTICES * 3);
    edges.needsUpdate = true;
  });
  cells.arrange(places);
}
