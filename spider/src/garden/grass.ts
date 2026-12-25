/** Tall grass below the web, bending in the breeze. */
import * as THREE from 'three';
import { plain } from '../finish';
import { Part, grid, repeat } from '../geometry';
import { scene } from '../scene';
import { surface } from '../surface';
import { V3, lerp, makeRng, ramp } from '../utils';

const { rnd, rr } = makeRng(6123);

/** A folded blade one unit tall that leans over towards its tip. */
function blade() {
  const [low, high] = [plain(0x16301a), plain(0x4f7a36)];
  const part = new Part({ rough: 0.55, coat: 0.25, relief: 0 });
  part.add(
    grid(12, 4, (u, v) => {
      const across = 2 * v - 1;
      return V3(across * 0.036 * (1 - u ** 2.2) + 0.0005, u - 0.1 * u ** 3, 0.24 * u ** 2.4 + 0.012 * Math.abs(across) * (1 - u));
    }),
    (_p, _n, { x: u, y: v }) => ({ ...low, hue: lerp(low.hue, high.hue, u), light: lerp(low.light, high.light, u) * (1 - 0.3 * ramp(0.12, 0, Math.abs(v - 0.5))), open: ramp(-0.1, 0.5, u) }),
  );
  return part.geometry();
}

const COUNT = 340;
const places = Array.from({ length: COUNT }, () => {
  const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-0.1, 0.1), rr(0, 6.3), rr(-0.1, 0.1)));
  const tall = rr(6.7, 9.5);
  const wide = rr(0.7, 1.5);
  return new THREE.Matrix4().compose(V3(rr(-9, 9), -12, rr(-6, 2.2)), lean, V3(wide, tall, rr(2.5, 6)));
});
const tones = places.map(() => new THREE.Color().setHSL(rr(0.2, 0.32), 0.35, 0.5).lerp(new THREE.Color(1, 1, 1), 0.35 + 0.3 * rnd()));
repeat(
  blade(),
  surface({
    side: THREE.DoubleSide,
    // Gusts cross the grass from one side to the other.
    move: 'transformed.xz += position.y * position.y * 0.045 * sin(uTime * vec2(1.3, 1.7) + instanceMatrix[3].x * 0.6 + instanceMatrix[3].z);',
  }),
  places,
  scene,
  tones,
).castShadow = false;
