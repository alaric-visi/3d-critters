/** Small cushions of moss in the corners where the rail meets its posts, and along its shady edge. */
import * as THREE from 'three';
import { merge } from '../geometry';
import { fbm } from '../noise';
import { onQuality } from '../quality';
import { LAYER, scene } from '../scene';
import { surface } from '../surface';
import { TAU, UP, V3, bell, lerp, light, makeRng, ramp } from '../utils';
import { crowded, onRail, outline } from './shape';

const { rnd, rr, pick } = makeRng(5150);

/** One shoot, a unit tall: a spiral of narrow leaves that curl outwards, longest in the middle. */
function shoot(leaves: number, width: number) {
  return merge(
    Array.from({ length: leaves }, (_, i) => {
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
    }),
  );
}

const TONES = [light(0x2c4012), light(0x3f5518), light(0x6a7426), light(0x31461a)];
const patchy = fbm(9, 11, 3, 61);
const TRIES = 9000;

const places: THREE.Matrix4[] = [];
const tones: number[] = [];
const lean = new THREE.Quaternion();
const spin = new THREE.Quaternion();
for (let i = 0; i < TRIES; i++) {
  const [p, s] = [rr(-2.1, 2.1), rr(-5.5, 5.5)];
  const corner = ramp(4.7, 5.4, Math.abs(s) + 0.35 * Math.abs(p));
  const edge = 0.8 * bell(p + 1.2, 0.2) + 0.5 * bell(p - 1.3, 0.16);
  const thick = Math.max(corner, edge) * ramp(0.42, 0.62, patchy(p / 4.2 + 0.5, s / 11 + 0.5));
  if (rnd() > thick || crowded(p, s) > 0.2) continue;
  const { nx, ny } = outline(p);
  const way = V3(nx, ny, 0).add(V3(rr(-0.4, 0.4), 0.4, rr(-0.4, 0.4))).normalize();
  lean.setFromUnitVectors(UP, way).multiply(spin.setFromAxisAngle(UP, rnd() * TAU));
  const size = rr(0.75, 1.15) * lerp(0.6, 1.1, thick);
  places.push(new THREE.Matrix4().compose(onRail(p, s, -0.01), lean, V3(0.095, rr(0.06, 0.12), 0.095).multiplyScalar(size)));
  tones.push(...pick(TONES).map((c) => c * rr(0.75, 1.3)));
}

const shape = shoot(9, 0.07);
shape.setAttribute('aShoot', new THREE.InstancedBufferAttribute(new Float32Array(tones), 3));
const moss = new THREE.InstancedMesh(
  shape,
  surface(
    {
      varyings: 'varying float vUp; varying vec3 vShoot;',
      vertexHead: 'attribute vec3 aShoot;',
      vertex: 'vUp = position.y; vShoot = aShoot;',
      paint: `
        if (!gl_FrontFacing) normal = -normal;
        own = vShoot * mix(0.35, 1.6, smoothstep(0.1, 1.0, vUp));
        open = mix(0.15, 1.0, smoothstep(0.0, 0.75, vUp));
        through = 0.7;
        rough = 0.75;
        dazzle = 0.25;`,
      within: true,
    },
    { side: THREE.DoubleSide },
  ),
  places.length,
);
places.forEach((matrix, i) => moss.setMatrixAt(i, matrix));
moss.frustumCulled = false;
moss.receiveShadow = true;
moss.renderOrder = LAYER.fence;
scene.add(moss);
/** Shoots were planted in random order, so drawing fewer thins the moss evenly. */
onQuality(({ life }) => (moss.count = Math.floor(places.length * life)));
