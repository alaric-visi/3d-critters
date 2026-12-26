/** The bark itself: furrowed plates, bare wood where they have fallen off, lichen, and a green stain under the moss. */
import * as THREE from 'three';
import { LAYER } from '../scene';
import { surface } from '../surface';
import { FIBRES } from '../textures';
import { TAU, glsl, lerp } from '../utils';
import { TRACK, uPress, uTrack } from '../world';
import { PIECE_LENGTH, onPieceMoved, pieces } from './pieces';
import { COVER_MAP, SHAPE_MAP, STEEPEST, onLog, outwards } from './shape';
import { PERIOD, RADIUS } from './sites';

const ROWS = 112;
/** Fine columns across the top, wide ones down the sides. Both counts are even, so that every second one can be skipped. */
const TOP = { turn: 1.05, columns: 188 };
const SIDE = { turn: 2.75, columns: 40 };
const TURNS = [
  ...Array.from({ length: SIDE.columns }, (_, i) => lerp(-SIDE.turn, -TOP.turn, i / SIDE.columns)),
  ...Array.from({ length: TOP.columns }, (_, i) => lerp(-TOP.turn, TOP.turn, i / TOP.columns)),
  ...Array.from({ length: SIDE.columns + 1 }, (_, i) => lerp(TOP.turn, SIDE.turn, i / SIDE.columns)),
];
/** Beyond this distance every second row and column is left out. */
const SIMPLE_FROM = 1.8;

function grid(step: number) {
  const index: number[] = [];
  for (let j = 0; j < ROWS; j += step)
    for (let i = 0; i + step < TURNS.length; i += step) {
      const a = j * TURNS.length + i;
      const [b, c, d] = [a + step, a + step * TURNS.length, a + step * (TURNS.length + 1)];
      index.push(a, c, b, b, c, d);
    }
  return new THREE.BufferAttribute(new Uint16Array(index), 1);
}
const FINE = grid(1);
const SIMPLE = grid(2);

function shapes(start: number) {
  const count = TURNS.length * (ROWS + 1);
  const position = new Float32Array(count * 3);
  const normal = new Int8Array(count * 4);
  const place = new Float32Array(count * 2);
  const out = TURNS.map(outwards);
  for (let j = 0, i = 0; j <= ROWS; j++)
    for (let k = 0; k < TURNS.length; k++, i++) {
      const s = start + (j / ROWS) * PIECE_LENGTH;
      onLog(TURNS[k], s, 0, start).toArray(position, i * 3);
      normal.set([out[k].x * 127, out[k].y * 127, 0, 0], i * 4);
      place.set([TURNS[k] / TAU, s / PERIOD], i * 2);
    }
  const attributes = {
    position: new THREE.BufferAttribute(position, 3),
    normal: new THREE.BufferAttribute(normal, 4, true),
    aPlace: new THREE.BufferAttribute(place, 2),
  };
  return [FINE, SIMPLE].map((index) => {
    const g = new THREE.BufferGeometry();
    Object.entries(attributes).forEach(([name, data]) => g.setAttribute(name, data));
    return g.setIndex(index);
  });
}

const material = surface({
  varyings: 'varying vec2 vPlace; varying vec3 vWorld;',
  vertexHead: 'attribute vec2 aPlace;',
  vertex: 'vPlace = aPlace; vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
  head: `
    uniform sampler2D uShape, uCover, uFibres;
    uniform vec3 uTrack[${TRACK}];
    uniform float uPress;`,
  uniforms: { uShape: { value: SHAPE_MAP }, uCover: { value: COVER_MAP }, uFibres: { value: FIBRES }, uTrack, uPress },
  paint: `
    vec4 form = texture2D(uShape, vPlace), covered = texture2D(uCover, vPlace);
    // Both repeat a whole number of times around and along the log.
    vec4 coarse = texture2D(uFibres, vPlace * vec2(14.0, 20.0)), fine = texture2D(uFibres, vPlace * vec2(43.0, 61.0) + 0.3);
    // Crumbs of crust on the bark; the bare wood is smooth.
    vec4 crumbs = texture2D(uRelief, vPlace * vec2(17.0, 27.0) + 0.17);
    float bare = form.a, tone = 0.6 * coarse.a + 0.4 * fine.a, grit = 0.45 * coarse.b + 0.35 * fine.b + 0.2 * mix(crumbs.b, 0.6, bare);
    vec2 slope = (form.rg * 2.0 - 1.0) * ${glsl(STEEPEST)} + mix(0.85, 0.5, bare) * (coarse.rg * 2.0 - 1.0) + mix(0.6, 0.35, bare) * (fine.rg * 2.0 - 1.0) + 0.4 * (1.0 - bare) * (crumbs.rg * 2.0 - 1.0);

    vec3 crust = mix(vec3(0.013, 0.009, 0.007), vec3(0.085, 0.06, 0.044), smoothstep(0.2, 0.85, grit)) * (0.6 + 0.8 * tone);
    crust = mix(crust, vec3(0.075, 0.032, 0.016), 0.55 * smoothstep(0.55, 0.75, coarse.a) * (1.0 - smoothstep(0.4, 0.8, form.b)));
    vec3 wood = mix(vec3(0.07, 0.024, 0.009), vec3(0.2, 0.095, 0.04), smoothstep(0.1, 0.7, grit)) * (0.55 + 0.9 * tone);
    own = mix(crust, wood, bare);
    open = (0.25 + 0.75 * form.b) * (0.5 + 0.5 * smoothstep(0.05, 0.5, grit));

    // Lichen grows in scalloped rosettes on the plates, never in the furrows.
    float lichen = smoothstep(0.69, 0.74, covered.g + 0.3 * (coarse.a - 0.5) + 0.3 * (fine.a - 0.5)) * (1.0 - bare) * smoothstep(0.45, 0.75, form.b);
    own = mix(own, mix(vec3(0.05, 0.066, 0.045), vec3(0.17, 0.2, 0.13), grit), 0.8 * lichen);

    float moss = smoothstep(0.12, 0.6, covered.r + 0.5 * (tone - 0.5));
    own = mix(own, mix(vec3(0.004, 0.008, 0.002), vec3(0.022, 0.036, 0.008), grit), moss);
    open *= 1.0 - 0.45 * moss;
    glow = covered.b * vec3(0.05, 0.75, 0.22) * (own + 0.012) * open;

    // Water lingers in the low places.
    float damp = smoothstep(0.75, 0.3, form.b) * (1.0 - moss) + 0.5 * bare;
    own *= 1.0 - 0.35 * damp;
    film = 0.55 * damp * (0.4 + 0.6 * tone);
    rough = mix(0.92, 0.6, damp);
    dazzle = 0.5;

    // The beetle's body keeps the sky's light off the bark below it.
    if (abs(vWorld.z) < 2.6 && vWorld.y > -1.2) {
      float hidden = 0.0;
      for (int i = 0; i < ${TRACK}; i++) hidden = max(hidden, smoothstep(1.35, 0.55, length((vWorld.xz - uTrack[i].xy) / vec2(1.0, 0.85)) / uTrack[i].z));
      open *= 1.0 - (0.5 + 0.35 * uPress) * hidden;
    }

    vec3 out3 = normalize(vec3(vWorld.x, vWorld.y + ${glsl(RADIUS)}, 0.0));
    normal = toView(out3 - slope.x * vec3(out3.y, -out3.x, 0.0) - vec3(0.0, 0.0, slope.y));`,
});

const meshes = new Map(
  pieces.map((piece) => {
    const [fine, simple] = shapes(piece.start);
    const mesh = new THREE.Mesh(fine, material);
    mesh.receiveShadow = true;
    mesh.renderOrder = LAYER.log;
    piece.group.add(mesh);
    return [piece, { mesh, fine, simple }];
  }),
);
onPieceMoved((piece, distance) => {
  const { mesh, fine, simple } = meshes.get(piece)!;
  mesh.geometry = distance > SIMPLE_FROM ? simple : fine;
});
