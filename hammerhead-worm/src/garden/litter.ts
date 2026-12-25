/** Small things on the soil: clods, pebbles, twigs, moss, sprouts and toadstools. */
import * as THREE from 'three';
import { colour, grid, lump, merge, mesh, repeat, sweep, tint } from '../geometry';
import { onQuality } from '../quality';
import { scene } from '../scene';
import { BARK, GRIT } from '../textures';
import { TAU, UP, V3, bell, lerp, makeRng, mix, ramp, type Rgb } from '../utils';
import { wet } from '../wet';
import { addCover, avoid, onSoil, soilHeight } from './ground';

const { rnd, rr, pick } = makeRng(3307);
/** So that drawing only the first part of a list thins it evenly. */
const shuffle = <T>(items: T[]) =>
  items
    .map((item) => ({ item, order: rnd() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);

/** The animals stay inside this. */
const ARENA = 6.8;
const around = (x: number, z: number, angle: number, far: number) => [x + Math.cos(angle) * far, z + Math.sin(angle) * far] as const;
/** A place anywhere from the middle out to `far`, evenly spread by distance. */
const somewhere = (near: number, far: number) => {
  const reach = rr(near, far);
  return around(0, 0, rnd() * TAU, reach);
};
const tumble = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * TAU, rnd() * TAU, rnd() * TAU));

const gritty = (name: string, scale: number, film: number) =>
  wet({
    name,
    place: `uv * vec2(${(scale * 2).toFixed(1)}, ${scale.toFixed(1)})`,
    head: 'uniform sampler2D uRelief;',
    relief: 'vec4 bump = texture2D(uRelief, vPlace * 0.5); slope = slopeOf(bump); open = 0.35 + 0.65 * smoothstep(0.2, 0.6, bump.b);',
    paint: `own *= 0.55 + 0.9 * bump.a; rough = 0.62; film = ${film.toFixed(2)};`,
    uniforms: { uRelief: { value: GRIT } },
  });

/* ---------- clods and pebbles ---------- */

const clodShapes = [1, 5, 9].map((seed) => lump(6, 0.2, seed));
const clods = clodShapes.map((shape) =>
  repeat(
    shape,
    gritty('clod', 1, 0.5),
    Array.from({ length: 900 }, () => {
      const [x, z] = somewhere(0.1, 15);
      const size = 0.009 + 0.04 * rnd() ** 4;
      return {
        at: new THREE.Matrix4().compose(onSoil(x, z, size * 0.2), tumble(), V3(size, size * rr(0.6, 0.9), size)),
        colour: colour(rr(0.055, 0.085), rr(0.28, 0.4), rr(0.12, 0.25)),
      };
    }),
    scene,
  ),
);
// Too small to be missed.
clods.forEach((m) => (m.castShadow = false));

/** Half buried, so the worms can climb over them. */
const pebbles = Array.from({ length: 95 }, (_, i) => {
  const [x, z] = somewhere(0.9, i < 60 ? ARENA : 13);
  const size = 0.035 + 0.1 * rnd() ** 3;
  return { x, z, size, height: size * 0.42 };
});
pebbles.forEach(({ x, z, size, height }) =>
  addCover(x, z, size, (px, pz) => {
    const d = Math.hypot(px - x, pz - z) / size;
    return d < 1 ? height * Math.sqrt(1 - d * d) : 0;
  }),
);
const STONES = [
  [0.08, 0.14, 0.36],
  [0.6, 0.06, 0.34],
  [0.04, 0.22, 0.28],
  [0.1, 0.1, 0.5],
  [0.0, 0.0, 0.2],
] as const;
repeat(
  lump(10, 0.05, 3),
  gritty('pebble', 1.6, 1.3),
  pebbles.map(({ x, z, size, height }) => {
    const [h, s, l] = pick(STONES);
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, rnd() * TAU);
    return {
      at: new THREE.Matrix4().compose(onSoil(x, z, height - size * 0.62), turn, V3(size * rr(0.9, 1.1), size * 0.62, size * rr(0.9, 1.1))),
      colour: colour(h, s, l * rr(0.8, 1.15)),
    };
  }),
  scene,
);

/* ---------- twigs ---------- */

const bark = wet(
  {
    name: 'bark',
    place: 'uv.yx * vec2(1.0, uv2.x)',
    vertexHead: 'attribute vec2 uv2;',
    head: 'uniform sampler2D uRelief;',
    relief: 'vec4 bump = texture2D(uRelief, vPlace); slope = slopeOf(bump) * 1.1; open = 0.2 + 0.8 * smoothstep(0.15, 0.6, bump.b);',
    paint: `
      own *= 0.5 + 0.9 * bump.a;
      // Moss on top, lichen in patches.
      float top = saturate((inverseTransformDirection(normal, viewMatrix).y - 0.25) * 1.6);
      own = mix(own, vec3(0.05, 0.11, 0.018) * (0.4 + bump.b), 0.85 * top * smoothstep(0.45, 0.62, bump.a));
      own = mix(own, vec3(0.2, 0.25, 0.2), 0.7 * smoothstep(0.36, 0.3, bump.a) * open);
      rough = 0.65; film = 0.7;`,
    uniforms: { uRelief: { value: BARK } },
  },
  { vertexColors: true },
);
type Twig = [points: readonly (readonly [number, number])[], thick: number, tone: Rgb];
function twig(...[points, thick, tone]: Twig) {
  const length = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0);
  const knots = Array.from({ length: 5 }, () => rnd());
  const g = sweep(
    points.map(([x, z]) => onSoil(x, z, thick * 0.6 + rr(0, 0.02))),
    (t) => thick * (1 - 0.45 * t) * (1 + knots.reduce((sum, k) => sum + 0.35 * bell(t - k, 0.018), 0)),
    Math.ceil(length * 30),
    14,
  );
  g.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(length * 1.6), 2));
  return tint(g, tone);
}
const branches: Twig[] = [
  [[[-4, -3], [-3.3, -3.3], [-2.6, -3.4], [-1.4, -3.1]], 0.055, [0.075, 0.05, 0.035]],
  [[[-2.9, -3.38], [-2.7, -3.75], [-2.2, -4]], 0.026, [0.075, 0.05, 0.035]],
  [[[3, 3.4], [3.7, 2.9], [4.2, 2.6], [5, 2.9]], 0.05, [0.1, 0.06, 0.04]],
  [[[-5, 1], [-4.8, 1.6], [-4.4, 2.2]], 0.04, [0.06, 0.045, 0.035]],
  [[[7, -1], [6.8, 0.6], [7.4, 2.2], [7, 4]], 0.11, [0.07, 0.048, 0.034]],
  [[[-6, -6.5], [-3.5, -7.4], [-0.5, -7]], 0.13, [0.08, 0.055, 0.038]],
];
const chips = Array.from({ length: 70 }, (): Twig => {
  const [x, z] = somewhere(0.8, 11);
  const [a, l] = [rnd() * TAU, rr(0.08, 0.32)];
  const bend = rr(-0.25, 0.25);
  return [
    [
      [x, z],
      [x + Math.cos(a) * l * 0.5, z + Math.sin(a) * l * 0.5],
      [x + Math.cos(a + bend) * l, z + Math.sin(a + bend) * l],
    ],
    rr(0.005, 0.012),
    mix([0.06, 0.04, 0.028], [0.16, 0.1, 0.055], rnd()),
  ];
});
mesh(merge([...branches, ...chips].map((b) => twig(...b))), bark, scene);
// The worms climb over the branches, one short length at a time.
branches.forEach(([points, thick]) => {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => V3(x, 0, z)));
  curve.getSpacedPoints(Math.ceil(curve.getLength() / (thick * 0.5))).forEach((p, i, { length }) => {
    const r = thick * (1 - 0.45 * (i / length));
    addCover(p.x, p.z, r, (x, z) => {
      const d = Math.hypot(x - p.x, z - p.z) / r;
      return d < 1 ? r * (0.6 + Math.sqrt(1 - d * d)) : 0;
    });
  });
});

/* ---------- moss and sprouts ---------- */

/** Curved, tapering blades. */
const blades = () =>
  wet(
    {
      name: 'blade',
      vertexHead: 'varying float vTip;',
      vertex: 'vTip = uv.x;',
      head: 'varying float vTip;',
      paint: 'own *= 0.25 + 1.1 * vTip; open = 0.25 + 0.75 * vTip; rough = 0.55; film = 0.5; through = 0.9;',
    },
    { side: THREE.DoubleSide, envMapIntensity: 0.9 },
  );
const blade = (bow: number, width: number, rows: number) =>
  grid(rows, 2, (t, v) => V3((v - 0.5) * width * (1 - t ** 2.2), Math.sin(t * bow) / bow, (1 - Math.cos(t * bow)) / bow - 0.12 * width * Math.abs(v - 0.5)));

/** Height of a cushion of moss, as a fraction of its radius. */
const CUSHION = 0.16;
const mossTufts = Array.from({ length: 60 }, (_, i) => {
  const [x, z] = somewhere(i < 24 ? 1.6 : 5.5, 12);
  return { x, z, r: rr(0.1, 0.36) };
});
const moss = repeat(
  blade(1.1, 0.34, 3),
  blades(),
  shuffle(mossTufts.flatMap(({ x, z, r }) =>
    Array.from({ length: Math.round(9000 * r * r) }, () => {
      const [d, a] = [Math.sqrt(rnd()) * r * rr(0.9, 1.12), rnd() * TAU];
      const [px, pz] = around(x, z, a, d);
      const size = rr(0.038, 0.074) * (1 - 0.45 * (d / r) ** 2);
      // A cushion: raised in the middle.
      const lift = CUSHION * r * Math.max(0, 1 - (d / r) ** 2);
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-0.3, 0.7), rnd() * TAU, rr(-0.3, 0.3), 'YXZ'));
      return { at: new THREE.Matrix4().compose(onSoil(px, pz, lift - 0.004), turn, V3(size, size, size)), colour: colour(rr(0.2, 0.27), rr(0.5, 0.75), rr(0.16, 0.36)) };
    }),
  )),
  scene,
);
moss.castShadow = false;
/** The cushion under the shoots, so no soil shows between them. */
mesh(
  merge(
    mossTufts.map(({ x, z, r }) =>
      tint(
        grid(6, 20, (u, v) => {
          const [d, a] = [u * r * 1.02, -v * TAU];
          const [px, pz] = around(x, z, a, d);
          return V3(px, soilHeight(px, pz) + CUSHION * r * (1 - u * u) - 0.006 * u, pz);
        }),
        [0.022, 0.04, 0.01],
      ),
    ),
  ),
  wet({ name: 'cushion', paint: 'film = 0.3; rough = 0.9;' }, { vertexColors: true }),
  scene,
);

const sproutClumps = [...([[-2.6, 0.4], [2.9, -2.4], [0.9, -3.7], [-0.6, 2.4], [3.9, 1.9], [-4.4, -1.9]] as const), ...Array.from({ length: 44 }, () => somewhere(6.9, 14))];
sproutClumps.forEach(([x, z]) => avoid(x, z, 0.22));
const sprouts = repeat(
  blade(0.8, 0.07, 9),
  blades(),
  shuffle(sproutClumps.flatMap(([x, z]) =>
    Array.from({ length: 9 }, () => {
      const [px, pz] = [x + rr(-0.16, 0.16), z + rr(-0.16, 0.16)];
      const size = rr(0.25, 0.85);
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-0.1, 0.45), rnd() * TAU, 0, 'YXZ'));
      return { at: new THREE.Matrix4().compose(onSoil(px, pz, -0.01), turn, V3(size * 0.8, size, size)), colour: colour(rr(0.22, 0.29), rr(0.45, 0.65), rr(0.22, 0.36)) };
    }),
  )),
  scene,
);

/* ---------- toadstools ---------- */

function toadstool(x: number, z: number, size: number) {
  avoid(x, z, size * 0.4);
  const lean = V3(rr(-0.25, 0.25), 1, rr(-0.25, 0.25)).multiplyScalar(size);
  const base = onSoil(x, z, -0.02);
  const top = base.clone().add(lean);
  const stem = tint(
    sweep([base, base.clone().addScaledVector(lean, 0.5).add(V3(0.03 * size, 0, 0)), top], (t) => size * lerp(0.085, 0.055, t), 16, 12),
    [0.42, 0.33, 0.24],
  );
  const turn = new THREE.Quaternion().setFromUnitVectors(UP, lean.clone().normalize());
  // Out over the cap, round the rim, and back underneath across the gills.
  const cap = grid(20, 72, (u, v) => {
    const a = -v * TAU;
    const under = ramp(0.62, 0.68, u);
    const r = u < 0.65 ? Math.sin((u / 0.65) * 1.5) : lerp(0.995, 0.12, (u - 0.65) / 0.35);
    const y = u < 0.65 ? 0.62 * Math.cos((u / 0.65) * 1.62) : lerp(-0.03, 0.12, (u - 0.65) / 0.35);
    const gill = under * 0.05 * Math.abs(Math.sin(a * 24));
    return V3(Math.cos(a) * r, y - gill + 0.02 * Math.sin(a * 5) * r, Math.sin(a) * r);
  });
  tint(cap, (p) => (p.y < 0.13 && Math.hypot(p.x, p.z) < 0.97 ? [0.3, 0.2, 0.13] : mix([0.42, 0.17, 0.05], [0.2, 0.06, 0.025], ramp(0.1, 0.7, p.y))));
  cap.applyMatrix4(new THREE.Matrix4().compose(top, turn, V3(size * 0.42, size * 0.42, size * 0.42)));
  return [stem, cap];
}
mesh(
  merge(
    (
      [
        [-1.75, -3.35, 0.34],
        [-1.55, -3.52, 0.24],
        [-1.95, -3.6, 0.19],
        [4.6, 3.1, 0.3],
        [4.35, 3.22, 0.2],
        [6.6, 1.4, 0.5],
        [6.45, 1.75, 0.36],
        [6.3, 1.2, 0.27],
        [-3.6, -6.9, 0.55],
        [-3.1, -6.75, 0.4],
      ] as const
    ).flatMap(([x, z, size]) => toadstool(x, z, size)),
  ),
  wet({ name: 'toadstool', paint: 'rough = 0.4; film = 1.2; through = 0.7;' }, { vertexColors: true }),
  scene,
);

onQuality(({ litter }) => [...clods, moss, sprouts].forEach((m) => (m.count = Math.floor(m.instanceMatrix.count * litter))));
