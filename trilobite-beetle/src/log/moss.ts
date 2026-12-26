/** Cushions of leafy moss shoots. The graphics chip bends them out of the beetle's way. */
import * as THREE from 'three';
import { merge, wrapped } from '../geometry';
import { onQuality } from '../quality';
import { surface } from '../surface';
import { TAU, UP, V3, blend, lerp, light, makeRng, ramp } from '../utils';
import { TRACK, uTrack } from '../world';
import { PIECE_LENGTH, onPieceMoved, pieces, type Piece } from './pieces';
import { glowAt, mossAt, onLog, outwards } from './shape';
import { RADIUS } from './sites';

const { rnd, rr, pick } = makeRng(5150);

/** One shoot, a unit tall: a spiral of narrow leaves that curl outwards, longest in the middle. */
function shoot(leaves: number, width: number, stemmed: boolean) {
  const blades = Array.from({ length: leaves }, (_, i) => {
    const t = i / (leaves - 1);
    const spin = i * 2.4;
    const out = V3(Math.cos(spin), 0, Math.sin(spin));
    const side = V3(-Math.sin(spin), 0, Math.cos(spin)).multiplyScalar(width);
    const long = 0.32 * Math.sin(Math.PI * lerp(0.25, 0.92, t)) + 0.08;
    const base = V3(0, 0.12 + 0.74 * t, 0);
    const middle = base.clone().addScaledVector(out, long * 0.6).addScaledVector(UP, long * 0.55);
    const tip = base.clone().addScaledVector(out, long).addScaledVector(UP, long * lerp(0.35, 1.3, t));
    const corners = [base, middle.clone().add(side), middle.clone().sub(side), tip];
    const g = new THREE.BufferGeometry().setFromPoints(corners);
    g.setIndex([0, 2, 1, 1, 2, 3]);
    // Lit as if the shoot were round, which looks softer than flat leaves.
    const normal = out.clone().multiplyScalar(0.7).addScaledVector(UP, 0.7);
    return g.setAttribute('normal', new THREE.Float32BufferAttribute(corners.flatMap(() => normal.toArray()), 3));
  });
  const stem = wrapped(3, 1, (u, v) => V3(0.02 * Math.cos(u * TAU), v * 0.9, 0.02 * Math.sin(u * TAU)));
  return merge(stemmed ? [stem, ...blades] : blades);
}
const FINE = shoot(10, 0.066, true);
/** For moss too far away to make out its leaves. */
const SIMPLE = shoot(5, 0.13, false);
const SIMPLE_FROM = 1.2;

const material = surface(
  {
    varyings: 'varying float vUp; varying vec3 vShoot; varying vec3 vWorld;',
    vertexHead: `
      uniform vec3 uTrack[${TRACK}];
      attribute vec4 aShoot;`,
    vertex: `
      vec4 at = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
      vec3 foot = (modelMatrix * instanceMatrix[3]).xyz;
      if (abs(foot.z) < 2.8) {
        // Pushed aside and down by the nearest part of the body.
        for (int i = 0; i < ${TRACK}; i++) {
          vec2 away = foot.xz - uTrack[i].xy;
          float push = smoothstep(1.3, 0.75, length(away) / uTrack[i].z) * position.y;
          at.xz += normalize(away + 0.001) * push * 0.07;
          at.y -= push * 0.05;
        }
      }
      at.x += 0.006 * position.y * sin(uTime * 0.9 + foot.x * 3.0 + foot.z * 2.0);
      gl_Position = projectionMatrix * viewMatrix * at;
      mvPosition = viewMatrix * at;
      vUp = position.y; vShoot = aShoot.rgb; vWorld = at.xyz;`,
    uniforms: { uTrack },
    paint: `
      if (!gl_FrontFacing) normal = -normal;
      own = vShoot * mix(0.35, 1.5, smoothstep(0.1, 1.0, vUp));
      open = mix(0.12, 1.0, smoothstep(0.0, 0.75, vUp));
      through = 0.7;
      rough = 0.75;
      dazzle = 0.25;`,
    within: true,
  },
  { side: THREE.DoubleSide },
);

const TONES = [light(0x25360f), light(0x354715), light(0x596322), light(0x2a3d18)];
/** Shoots per unit of bark where the moss is thickest. */
const DENSITY = 740;
/** How far round the log it is planted; the flanks below are out of sight. */
const REACH = 1.36;

function plant({ start }: Piece) {
  const tries = Math.floor(DENSITY * PIECE_LENGTH * 2 * REACH * RADIUS);
  const places: { matrix: THREE.Matrix4; tone: readonly number[] }[] = [];
  const lean = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  for (let i = 0; i < tries; i++) {
    const [turn, s] = [rr(-REACH, REACH), start + rnd() * PIECE_LENGTH];
    const thick = mossAt(turn, s);
    if (rnd() > ramp(0.05, 0.6, thick)) continue;
    const tall = rr(0.06, 0.115) * lerp(0.55, 1.15, thick);
    const way = outwards(turn).multiplyScalar(1.1).add(V3(rr(-0.4, 0.4), 0.35, rr(-0.4, 0.4))).normalize();
    lean.setFromUnitVectors(UP, way).multiply(spin.setFromAxisAngle(UP, rnd() * TAU));
    const matrix = new THREE.Matrix4().compose(onLog(turn, s, -0.012, start), lean, V3(0.105, tall, 0.105).multiplyScalar(rr(0.85, 1.15)));
    const tone = blend(pick(TONES), [0.06, 0.6, 0.16], 0.22 * Math.min(1, glowAt(turn, s)));
    places.push({ matrix, tone });
  }
  const tones = new THREE.InstancedBufferAttribute(new Uint8Array(places.flatMap(({ tone }) => [...tone.map((c) => 255 * Math.min(1, c)), 255])), 4, true);
  const [fine, simple] = [FINE, SIMPLE].map((shape) => {
    const g = shape.clone().setAttribute('aShoot', tones);
    // The shape is only one shoot; the bounds must hold the whole cushion.
    g.boundingSphere = new THREE.Sphere(V3(0, -0.8, PIECE_LENGTH / 2), 4.2);
    return g;
  });
  const mesh = new THREE.InstancedMesh(fine, material, places.length);
  places.forEach(({ matrix }, i) => mesh.setMatrixAt(i, matrix));
  mesh.receiveShadow = true;
  return { mesh, fine, simple, total: places.length };
}
const cushions = new Map(
  pieces.map((piece) => {
    const cushion = plant(piece);
    piece.group.add(cushion.mesh);
    return [piece, cushion];
  }),
);

let share = 1;
onQuality(({ life }) => (share = life));
/** Shoots were planted in random order, so drawing fewer thins the moss evenly. */
onPieceMoved((piece, distance) => {
  const { mesh, fine, simple, total } = cushions.get(piece)!;
  mesh.geometry = distance > SIMPLE_FROM ? simple : fine;
  mesh.count = Math.floor(total * share * lerp(1, 0.4, ramp(2, 9, distance)));
});
