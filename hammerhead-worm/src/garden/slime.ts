/** The trail of mucus the hammerhead leaves: a glossy ribbon that slowly dries. */
import * as THREE from 'three';
import { scene } from '../scene';
import { SLIMY } from '../textures';
import { HUE_GLSL, wet } from '../wet';
import { spanAt } from './ground';

const SEGMENTS = 520;
/** Points across the ribbon, from its left edge to its right. */
const ACROSS = [-1, 0, 1];
const HALF_WIDTH = 0.15;
const DRY_AFTER = 45;
const PER_SEGMENT = ACROSS.length * 2;

const geometry = new THREE.BufferGeometry();
const dynamic = (size: number, fill = 0) => {
  const a = new THREE.BufferAttribute(new Float32Array(SEGMENTS * PER_SEGMENT * size).fill(fill), size);
  a.setUsage(THREE.DynamicDrawUsage);
  return a;
};
const position = dynamic(3);
const strip = dynamic(2);
const laidAt = dynamic(1, -999);
geometry.setAttribute('position', position);
geometry.setAttribute('uv', strip);
geometry.setAttribute('aLaid', laidAt);
{
  const normals = dynamic(3);
  for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);
  geometry.setAttribute('normal', normals);
  const index: number[] = [];
  const row = ACROSS.length;
  for (let s = 0; s < SEGMENTS; s++)
    for (let k = 0; k < row - 1; k++) {
      const a = s * PER_SEGMENT + k;
      index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  geometry.setIndex(index);
}

const ribbon = new THREE.Mesh(
  geometry,
  wet(
    {
      name: 'slime',
      vertexHead: 'attribute float aLaid; varying float vAge, vHeight;',
      vertex: `vAge = (uTime - aLaid) / ${DRY_AFTER}.0; vHeight = position.y;`,
      head: `varying float vAge, vHeight; uniform sampler2D uRelief; ${HUE_GLSL}`,
      relief: `
        vec4 bump = texture2D(uRelief, vPlace * vec2(0.9, 0.16));
        slope = slopeOf(bump) * 0.4;
        float edge = abs(vPlace.y);
        // Thickest at the edges, breaking into islands as it dries.
        float left = smoothstep(1.0, 0.82, edge) * smoothstep(1.0, 0.7, vAge) * smoothstep(vAge * 1.1 - 0.25, vAge * 1.1, bump.a);
        // Rain washes it out of the puddles.
        left *= smoothstep(-0.085, -0.045, vHeight);
        slope.y += 0.22 * sign(vPlace.y) * smoothstep(0.6, 0.95, edge);`,
      paint: `
        own = vec3(0.0);
        rough = 0.3;
        // Added to finished colours, where a little goes a long way.
        dazzle = 0.05;
        film = 0.4 * left;
        open = 0.6 * left;
        glow = hueColour(uTime * 0.05 + bump.a + edge * 0.3, 0.8, 0.5) * 0.012 * left;`,
      uniforms: { uRelief: { value: SLIMY } },
    },
    // Brightens what is beneath without ever bleaching it.
    {
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneMinusDstColorFactor,
      blendDst: THREE.OneFactor,
      side: THREE.DoubleSide,
      envMapIntensity: 1.6,
    },
  ),
);
ribbon.frustumCulled = false;
// Over the ground, under the beads of rain.
ribbon.renderOrder = 55;
scene.add(ribbon);

let next = 0;
let length = 0;
let last: { at: THREE.Vector3; side: THREE.Vector3 } | null = null;

const SPACING = 0.05;
/** Longer jumps are breaks in the trail. */
const BREAK = 0.3;

/** Carries the trail on to `at`, once it is far enough from the last place. */
export function laySlime(at: THREE.Vector3, side: THREE.Vector3, now: number) {
  const gap = last ? Math.hypot(at.x - last.at.x, at.z - last.at.z) : Infinity;
  if (gap < SPACING) return;
  const here = { at: at.clone(), side: side.clone().setY(0).normalize() };
  if (last && gap < BREAK) {
    [last, here].forEach((end, row) =>
      ACROSS.forEach((across, k) => {
        const i = next * PER_SEGMENT + row * ACROSS.length + k;
        const x = end.at.x + end.side.x * across * HALF_WIDTH;
        const z = end.at.z + end.side.z * across * HALF_WIDTH;
        position.setXYZ(i, x, spanAt(x, z) + 0.007, z);
        strip.setXY(i, length + row * gap, across);
        laidAt.setX(i, now);
      }),
    );
    position.needsUpdate = strip.needsUpdate = laidAt.needsUpdate = true;
    next = (next + 1) % SEGMENTS;
    length += gap;
  }
  last = here;
}
