/** The feeding tube: pushed out through the middle of the sole, it opens into a frilled sheet over the prey. */
import * as THREE from 'three';
import { grid, mesh } from '../geometry';
import { scene } from '../scene';
import { SLIMY } from '../textures';
import { TAU, UP, V3, lerp, ramp } from '../utils';
import { wet } from '../wet';

const FRILLS = 9;
const tube = grid(40, 90, (t, v) => {
  const a = -v * TAU;
  const mouth = ramp(0.6, 1, t);
  const frill = mouth * Math.sin(a * FRILLS + Math.sin(a * 2) * 1.2);
  const r = lerp(0.034 - 0.01 * t + 0.003 * Math.sin(t * 40), 0.105, mouth ** 1.6) * (1 + 0.14 * frill);
  return V3(Math.cos(a) * r, Math.min(t, 0.96) + 0.14 * frill * mouth, Math.sin(a) * r);
});
const pharynx = mesh(
  tube,
  wet(
    {
      name: 'pharynx',
      place: 'position.xz * 4.0 + uv * vec2(1.0, 0.0)',
      head: 'uniform sampler2D uRelief;',
      relief: 'vec4 bump = texture2D(uRelief, vPlace); slope = slopeOf(bump) * 0.5; open = 0.7 + 0.3 * bump.b;',
      paint: 'own = mix(vec3(0.62, 0.36, 0.34), vec3(0.85, 0.72, 0.64), bump.a); through = 0.9; rough = 0.3; film = 1.6;',
      uniforms: { uRelief: { value: SLIMY } },
    },
    { side: THREE.DoubleSide },
  ),
  scene,
);
pharynx.visible = false;

const reach = V3();
/** Reaches from the sole at `from` to the prey at `to`. `out` runs from 0, hidden, to 1. */
export function showPharynx(from: THREE.Vector3, to: THREE.Vector3, out: number, time: number) {
  pharynx.visible = out > 0.02;
  if (!pharynx.visible) return;
  reach.subVectors(to, from);
  const length = reach.length() * out;
  const pump = (0.4 + 0.6 * out) * (1 + 0.09 * Math.sin(time * 5.2));
  pharynx.position.copy(from);
  pharynx.quaternion.setFromUnitVectors(UP, reach.normalize());
  pharynx.scale.set(pump, Math.max(0.01, length), pump * (1 + 0.06 * Math.sin(time * 3.1)));
}
