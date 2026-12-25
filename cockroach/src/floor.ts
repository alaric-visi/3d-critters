/** Floor: worn glazed tiles, and the crumbs, lint and drips on them. It slides beneath the cockroach like a treadmill. */
import * as THREE from 'three';
import { BACKDROP_GLSL, backdropUniforms, moveRoom } from './environment';
import { ball, blend, ellipsoid, group, mold, paint, repeat, reshape } from './geometry';
import { addHair, type Hair } from './hair';
import { scene } from './scene';
import { surface } from './surface';
import { glazeDetail, shellRelief, tileTextures } from './textures';
import { TAU, V3, bell, makeRng, tint } from './utils';

const { rnd, rr, pick, dir } = makeRng(9753);

/** Width of a tile, and how many differ before the floor repeats. */
const TILE = 5;
const TILES = 4;
const PATCH = TILE * TILES;
const floorPivot = group(scene);

/* ---------- tiles ---------- */

const VERTEX_HEAD = `
varying vec2 vFloor;
varying vec3 vPlace;
`;
const FRAGMENT_HEAD = `
${BACKDROP_GLSL}
uniform mat3 normalMatrix;
uniform sampler2D uTileColour, uTileRelief, uDetail;
varying vec2 vFloor;
varying vec3 vPlace;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;

/** Every tile is the same picture, turned, toned and tilted by its own amount. */
const FRAGMENT_TILE = `
  vec2 tileAt = vFloor / ${TILE}.0;
  vec2 which = mod(floor(tileAt), ${TILES}.0);
  float turn = floor(hash(which) * 4.0) * 1.5707963;
  mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  vec2 tileUv = spin * (fract(tileAt) - 0.5) + 0.5;
  // Slopes come from the unbroken coordinates, so there is no seam where one tile meets the next.
  vec2 acrossX = spin * dFdx(tileAt), acrossY = spin * dFdy(tileAt);
  vec4 glaze = texture2DGradEXT(uTileColour, tileUv, acrossX, acrossY);
  vec4 shape = texture2DGradEXT(uTileRelief, tileUv, acrossX, acrossY);
  vec4 detail = texture2D(uDetail, vFloor * 0.83);
  float isTile = shape.a;
  float dusty = detail.b * isTile;
  diffuseColor.rgb = pow(glaze.rgb, vec3(2.2));
  diffuseColor.rgb *= mix(vec3(1.0), 0.8 + 0.4 * hash(which + 7.0) + 0.1 * (hash(which + 8.0) - 0.5) * vec3(1.0, 0.0, -1.2), isTile);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.18, 0.16), 0.3 * dusty);`;

const FRAGMENT_NORMAL = `
  vec2 tilt = (shape.xy * 2.0 - 1.0) * spin * 1.1;
  tilt += (detail.xy * 2.0 - 1.0) * 0.16;
  tilt += isTile * (vec2(hash(which + 3.0), hash(which + 5.0)) - 0.5) * 0.014;
  normal = normalize(normalMatrix * vec3(tilt.x, 1.0, tilt.y));
  float roughnessFactor = clamp(glaze.a + 0.3 * dusty + 0.12 * (hash(which + 9.0) - 0.5), 0.1, 1.0);
  // Close under the body there is little open sky.
  vec2 under = vPlace.xz / vec2(0.85, 1.75);
  float open = shape.b * (1.0 - 0.62 * exp(-2.2 * dot(under, under)));`;

/** The glaze mirrors the kitchen, blurred by its roughness, with the body standing in the way. */
const FRAGMENT_MIRROR = `
  reflectedLight.directSpecular *= 0.3;
  iblIrradiance += PI * vec3(0.17, 0.15, 0.15) * open;
  {
    vec3 bounce = inverseTransformDirection(reflect(-geometry.viewDir, normal), viewMatrix);
    bounce.y = abs(bounce.y);
    vec3 mirrored = 2.2 * backdropAt(bounce, 1.0 + 7.0 * sqrt(roughnessFactor));
    // How nearly the ray passes through an egg the size of the body.
    vec3 size = vec3(0.6, 0.2, 1.5);
    vec3 from = (vPlace - vec3(0.0, 0.46, -0.3)) / size;
    vec3 along = bounce / size;
    float nearest = max(0.0, -dot(from, along) / dot(along, along));
    float miss = length(from + along * nearest);
    float blocked = 1.0 - smoothstep(0.75 - 0.5 * roughnessFactor, 1.15 + 0.9 * roughnessFactor, miss);
    radiance += mirrored * (1.0 - 0.85 * blocked) * open;
  }`;

function tileMaterial() {
  const { colour, relief } = tileTextures();
  const m = new THREE.MeshStandardMaterial({ metalness: 0 });
  const uniforms = { ...backdropUniforms, uTileColour: { value: colour }, uTileRelief: { value: relief }, uDetail: { value: glazeDetail() } };
  // Built into WebGL 2; older browsers have to ask. The typings only know this setting on `ShaderMaterial`.
  Object.assign(m, { extensions: { derivatives: true, shaderTextureLOD: true } });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      VERTEX_HEAD + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFloor = position.xz;\n  vPlace = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', FRAGMENT_HEAD + 'void main() {')
      .replace('#include <map_fragment>', FRAGMENT_TILE)
      .replace('#include <roughnessmap_fragment>', '')
      .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL)
      .replace('#include <lights_fragment_maps>', FRAGMENT_MIRROR);
  };
  m.customProgramCacheKey = () => 'tiles';
  return m;
}
const tiles = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), tileMaterial());
tiles.receiveShadow = true;
// After everything standing on it, so covered floor is never shaded.
tiles.renderOrder = 50;
floorPivot.add(tiles);

/* ---------- things lying on it ---------- */

/** How far beyond the repeating patch there is anything to see. */
const SIGHT = 11;
/** Copies of a point in the patch, near enough to be seen from somewhere inside it. */
function echoes(x: number, z: number) {
  const outside = (p: number) => Math.max(0, -p, p - PATCH);
  return [-PATCH, 0, PATCH]
    .flatMap((dx) => [-PATCH, 0, PATCH].map((dz) => ({ x: x + dx, z: z + dz })))
    .filter((p) => Math.hypot(outside(p.x), outside(p.z)) < SIGHT);
}
/** Litter gathers in drifts rather than spreading evenly. */
const DRIFTS = Array.from({ length: 16 }, () => ({ x: rnd() * PATCH, z: rnd() * PATCH, spread: rr(0.5, 2.2) }));
function litterSpot() {
  if (rnd() < 0.3) return { x: rnd() * PATCH, z: rnd() * PATCH };
  const { x, z, spread } = pick(DRIFTS);
  return { x: (x + spread * dir().x + PATCH) % PATCH, z: (z + spread * dir().z + PATCH) % PATCH };
}

interface Litter {
  count: number;
  /** Smallest and largest; most are small. */
  size: readonly [number, number];
  /** Height of its middle, as a fraction of its size. */
  rests: number;
  tones: readonly number[];
  shape: THREE.BufferGeometry;
  relief: number;
}
const LITTER: Litter[] = [
  // Breadcrumbs: lumpy and porous.
  {
    count: 90,
    size: [0.016, 0.085],
    rests: 0.62,
    tones: [0xb07a3c, 0xd2a262, 0x8a5626, 0xe0bd84],
    relief: 1,
    shape: reshape(
      mold((p) => blend(0.3, ellipsoid(0, 0, 0, 0.8, 0.6, 0.65)(p), ellipsoid(0.45, 0.2, 0.2, 0.45, 0.4, 0.5)(p), ellipsoid(-0.4, 0.1, -0.35, 0.4, 0.45, 0.4)(p)), { centre: V3(), reach: 1.4, rings: 10, sides: 15 }),
      (p) => p.multiplyScalar(1 + 0.09 * Math.sin(p.x * 11 + p.y * 7) + 0.08 * Math.sin(p.z * 13 - p.y * 9)),
    ),
  },
  // Sugar and salt: small cubes with worn corners.
  {
    count: 170,
    size: [0.008, 0.017],
    rests: 0.75,
    tones: [0xf2ece2, 0xe4dccf, 0xffffff],
    relief: 0.2,
    shape: new THREE.BoxGeometry(1.7, 1.5, 1.7),
  },
  // Oat flakes, creased down the middle.
  {
    count: 12,
    size: [0.09, 0.15],
    rests: 0.16,
    tones: [0xc8a878, 0xb8935c, 0xd8bd92],
    relief: 0.6,
    shape: reshape(ball(0.8, 0.14, 0.58, 14, 26), (p) => (p.y -= 0.1 * bell(p.z, 0.08) * Math.sign(p.y) - 0.12 * p.x * p.x)),
  },
];
LITTER.forEach(({ count, size: [least, most], rests, tones, shape, relief }) => {
  shape.deleteAttribute('uv');
  paint(shape, ({ y }) => ({ light: 1, sat: 0, rough: 0.75, coat: 0.15, open: 0.55 + 0.45 * Math.min(1, Math.max(0, y + 0.6)), relief }));
  const places: THREE.Matrix4[] = [];
  const colours: THREE.Color[] = [];
  for (let i = 0; i < count; i++) {
    const { x, z } = litterSpot();
    const size = least + (most - least) * rnd() ** 2.5;
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-0.2, 0.2), rnd() * TAU, rr(-0.2, 0.2)));
    const scale = V3(size, size * rr(0.8, 1.1), size * rr(0.8, 1.2));
    const colour = new THREE.Color(pick(tones)).convertSRGBToLinear().multiplyScalar(rr(0.75, 1.05));
    echoes(x, z).forEach((spot) => {
      places.push(new THREE.Matrix4().compose(V3(spot.x, size * rests, spot.z), turn, scale));
      colours.push(colour);
    });
  }
  // Its own material: Three.js drops instance colours when a material is shared with uncoloured things.
  repeat(shape, surface({ relief: { texture: shellRelief(), scale: 0.45, strength: 0.9 } }), places, floorPivot, colours);
});

/** Lint and stray hairs, curled along the floor. */
const lint = Array.from({ length: 34 }).flatMap((): Hair[] => {
  const { x, z } = litterSpot();
  const heading = rnd() * TAU;
  const colour = tint(pick([0x8a8078, 0x3a2c22, 0x5a6a8a, 0xb0a498, 0x7a3a34]));
  const [length, radius] = [rr(0.25, 0.9), rr(0.0014, 0.003)];
  return echoes(x, z).map((spot) => ({
    root: V3(spot.x, 0.008, spot.z),
    dir: V3(Math.cos(heading), 0.02, Math.sin(heading)),
    out: V3(0, 1, 0),
    length,
    radius,
    colour,
  }));
});
addHair(floorPivot, lint, { curl: 0.5, sway: 0.004, taper: 0.4, segments: 14, coat: 0.6, rootShade: 1, receiveShadow: true, thinFrom: 60 });

/* ---------- drips ---------- */

const water = new THREE.MeshStandardMaterial({ color: 0xb8c4cc, roughness: 0.03, transparent: true, depthWrite: false, envMapIntensity: 0.9 });
// Clear in the middle, mirror-bright at the rim, with light gathered on the side away from the lamp.
water.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
    `float edge = 1.0 - saturate(dot(normal, geometry.viewDir));
    vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
    float gathered = pow(saturate(0.55 - dot(normal, directionalLights[0].direction)), 2.0);
    vec3 body = diffuseColor.rgb * (0.03 + 0.5 * gathered) + shine;
    float cover = saturate(0.16 + 0.45 * edge * edge + 0.4 * gathered + max(shine.r, max(shine.g, shine.b)));
    gl_FragColor = vec4(body, cover);`,
  );
};
const splashes = Array.from({ length: 7 }, () => ({ x: rnd() * PATCH, z: rnd() * PATCH }));
const drips = Array.from({ length: 95 }).flatMap(() => {
  const centre = pick(splashes);
  const away = 0.15 + 1.3 * rnd() ** 1.5;
  const angle = rnd() * TAU;
  const size = 0.02 + 0.13 * rnd() ** 3;
  const scale = V3(size, size * 0.42, size * rr(0.85, 1.15));
  const turn = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), rnd() * TAU);
  return echoes(centre.x + away * Math.cos(angle), centre.z + away * Math.sin(angle)).map((spot) => new THREE.Matrix4().compose(V3(spot.x, 0, spot.z), turn, scale));
});
/** Domes, because the lower half would be under the floor. */
const dome = new THREE.SphereGeometry(1, 20, 6, 0, TAU, 0, Math.PI / 2);
const drops = repeat(dome, water, drips, floorPivot);
drops.castShadow = false;
drops.renderOrder = 60;

/* ---------- treadmill ---------- */

const wrap = (x: number) => ((x % PATCH) + PATCH) % PATCH;

/** Slides the floor so that `x`, `z` is under the cockroach, facing `heading`. */
export function moveFloor(x: number, z: number, heading: number) {
  const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
  const [px, pz] = [wrap(x), wrap(z)];
  floorPivot.rotation.y = -heading;
  floorPivot.position.set(pz * sin - px * cos, 0, -px * sin - pz * cos);
  moveRoom(x, z, heading);
}
