/** Soil, pebbles, twigs and dead leaves. */
import * as THREE from 'three';
import { Part, ball, capped, grid, mesh, paint, repeat, reshape, rodX } from '../geometry';
import { surface } from '../surface';
import { leafTextures, shellRelief, soilTextures } from '../textures';
import { TAU, V3, bell, clamp, lerp, makeRng, mix, ramp, rgb, type Rgb } from '../utils';
import { BANK, nest, soilY } from './rig';

const { rnd, rr, pick, dir } = makeRng(2222);

/* ---------- soil ---------- */

const REACH = 46;
const TILE = 2.7;
const soil = soilTextures();
/** Rings crowd towards the middle, where the camera is. */
const land = grid(96, 168, (u, v) => {
  const r = REACH * u ** 2.2;
  const a = v * TAU;
  const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
  return V3(x, soilY(x, z), z);
});
{
  const { position, uv } = land.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / TILE, position.getZ(i) / TILE);
}
// The rings run outwards then around, which leaves the surface facing down.
land.index!.array = (land.index!.array as Uint32Array).slice().reverse();
land.computeVertexNormals();
const DAMP: Rgb = [0.62, 0.62, 0.6];
const MOSSY: Rgb = [0.62, 0.86, 0.42];
paint(land, ({ x, z }) => {
  const r = Math.hypot(x, z);
  const patch = 0.5 + 0.5 * Math.sin(x * 1.3 + Math.sin(z * 1.7) * 1.4) * Math.cos(z * 1.1 + x * 0.4);
  return {
    colour: mix([1, 1, 1], mix(DAMP, MOSSY, patch), clamp(bell(r - BANK, 1.6) + ramp(7, 11, r) * 0.95, 0, 1)),
    // The brood clump shades the ground around it.
    open: lerp(0.35, 1, ramp(1.05, 1.9, r)),
    rough: 0.95,
    coat: 0.12,
  };
});
const floor = mesh(land, surface({ map: soil.colour, mapRelief: soil.relief, matte: true }), nest);
floor.castShadow = false;
// After everything standing on it, so covered soil is never shaded.
floor.renderOrder = 50;

/* ---------- things lying on it ---------- */

/** Lays something flat on the soil, turned at random. */
function lay(r: number, a: number, lift: number, scale: number, tilt = 0.25) {
  const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-tilt, tilt), rnd() * TAU, rr(-tilt, tilt), 'XYZ'));
  return new THREE.Matrix4().compose(V3(x, soilY(x, z) + lift, z), turn, V3(scale, scale * rr(0.8, 1.1), scale * rr(0.8, 1.2)));
}
const relief = { texture: shellRelief(), scale: 1.1, strength: 0.5 };
const rough = surface({ relief, matte: true });

const pebble = reshape(ball(1, 0.62, 0.8, 7, 10), (p) =>
  p.multiplyScalar(1 + 0.12 * Math.sin(p.x * 3.1 + 1) + 0.08 * Math.sin(p.z * 5)),
);
paint(pebble, { colour: 0xffffff, rough: 0.75, coat: 0.25 });
const pebbles = repeat(
  pebble,
  // Its own material: Three.js drops instance colours when a material is shared with uncoloured things.
  surface({ relief, matte: true }),
  Array.from({ length: 210 }, () => lay(rr(1.7, 9), rnd() * TAU, 0.01, 0.025 + 0.11 * rnd() ** 3)),
  nest,
);
for (let i = 0; i < pebbles.count; i++) pebbles.setColorAt(i, new THREE.Color(pick([0x4a4238, 0x5c4c3a, 0x38332c, 0x6e6250])).convertSRGBToLinear());

const twigs = new Part({ colour: 0x4a3524, coat: 0.2, rough: 0.85 });
for (let i = 0; i < 16; i++) {
  const length = rr(0.8, 2.6);
  const thick = rr(0.018, 0.045);
  const bend = dir().multiplyScalar(0.1 * length);
  const twig = rodX(length, capped((t) => thick * (1 - 0.45 * t) * (1 + 0.3 * bell(((t * 4) % 1) - 0.5, 0.07)), 0.01), { rings: 24, sides: 7 });
  reshape(twig, (p) => {
    const t = p.x / length;
    p.y += bend.y * Math.sin(t * 5);
    p.z += bend.z * Math.sin(t * 7 + 1);
  });
  const tone = rgb(pick([0x4a3524, 0x5e4630, 0x3a2a1e]));
  twigs.add(twig, { colour: tone }, lay(rr(2.8, 8), rnd() * TAU, thick + 0.02, 1, 0.12));
}
twigs.build(nest, rough);

/* ---------- tree trunks, half lost in the mist ---------- */

const trunk = grid(
  12,
  24,
  (t, v) => {
    const a = -v * TAU;
    const flare = 1 + 1.3 * Math.exp(-t * 16) * (1 + 0.45 * Math.sin(a * 5));
    const r = (1 - 0.25 * t) * flare * (1 + 0.05 * Math.sin(a * 13 + 5 * Math.sin(t * 9)));
    return V3(Math.cos(a) * r, t * 24 - 0.6, Math.sin(a) * r);
  },
  { closed: true },
);
paint(trunk, ({ y }) => ({ colour: mix(rgb(0x4a5a26), rgb(0x3a2e22), ramp(0, 5, y)), rough: 1, coat: 0 }));
const TRUNKS = 17;
/** Beyond the furthest the camera can go. */
const CLEARING = 25;
const trunks = repeat(
  trunk,
  rough,
  Array.from({ length: TRUNKS }, (_, i) => {
    const a = ((i + rr(0.1, 0.9)) / TRUNKS) * TAU;
    const r = rr(CLEARING, CLEARING + 13);
    const girth = rr(0.7, 1.7);
    return new THREE.Matrix4().compose(
      V3(Math.cos(a) * r, soilY(Math.cos(a) * r, Math.sin(a) * r), Math.sin(a) * r),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-0.06, 0.06), rnd() * TAU, rr(-0.06, 0.06))),
      V3(girth, 1, girth),
    );
  }),
  nest,
);
trunks.castShadow = trunks.receiveShadow = false;

/* ---------- dead leaves ---------- */

const leaf = leafTextures();
const leafMaterial = surface({ map: leaf.colour, mapRelief: leaf.relief, side: THREE.DoubleSide, matte: true });
leafMaterial.alphaTest = 0.5;
const leafShadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leaf.colour, alphaTest: 0.5 });
/** Dry leaves curl along the midrib and lift at the tip. */
const curled = (curl: number, lift: number) =>
  paint(
    grid(9, 6, (u, v) => {
      const across = (v - 0.5) * 0.52;
      return V3(u - 0.5, curl * across * across * 4 + lift * (u - 0.4) ** 2 + 0.015 * Math.sin(u * 9 + v * 6), across);
    }),
    { colour: 0xffffff, rough: 0.7, coat: 0.35, glow: 0.35 },
  );
[curled(0.55, 0.3), curled(-0.4, 0.5), curled(0.9, -0.2)].forEach((shape) => {
  const leaves = repeat(
    shape,
    leafMaterial,
    Array.from({ length: 60 }, () => lay(2.9 + 13 * rnd() ** 1.4, rnd() * TAU, 0.07, rr(0.5, 1), 0.35)),
    nest,
  );
  for (let i = 0; i < leaves.count; i++) leaves.setColorAt(i, new THREE.Color().setHSL(rr(0.04, 0.1), 0.25, rr(0.5, 0.9)));
  leaves.customDepthMaterial = leafShadow;
});
