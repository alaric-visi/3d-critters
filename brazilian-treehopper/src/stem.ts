/** The plant: a stem that scrolls beneath the insect, with leaves, thorns, fuzz and dew. */
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LIGHTS } from './environment';
import { aim, ball, grid, group, scatter, sweep } from './geometry';
import { addHair, type Hair } from './hair';
import { cells, fbm } from './noise';
import { scene } from './scene';
import { heightField, paintTexture, reliefTexture } from './textures';
import { TAU, V3, bell, clamp, lerp, makeRng, ramp, smooth } from './utils';

export const STEM_R = 0.42;
/** Height of the stem's surface at a sideways offset, measured from its top. */
export const stemY = (x: number) => {
  const inside = clamp(x, -STEM_R * 0.98, STEM_R * 0.98);
  return Math.sqrt(STEM_R * STEM_R - inside * inside) - STEM_R;
};

/** The pattern repeats every span: two nodes, one with its leaf on each side. */
export const SPAN = 8;
const SPANS = 8;
/** Spans that pass close to the camera get full detail. */
const NEAR = [3, 4, 5];
const NODES = [
  { z: 0, side: -1 },
  { z: 4, side: 1 },
] as const;
const START = -2;

const rng = makeRng(2718);
const { rnd, rr } = rng;
export const stem = group(scene);
const spanPlace = (k: number) => new THREE.Matrix4().makeTranslation(0, 0, (k - SPANS / 2) * SPAN);

function repeat(g: THREE.BufferGeometry, material: THREE.Material, places: THREE.Matrix4[], parent: THREE.Object3D = stem) {
  const m = new THREE.InstancedMesh(g, material, places.length);
  places.forEach((place, i) => m.setMatrixAt(i, place));
  m.castShadow = m.receiveShadow = true;
  // Bounds only cover the first copy, so let every copy draw.
  m.frustumCulled = false;
  parent.add(m);
  return m;
}
const merge = (pieces: THREE.BufferGeometry[]) => BufferGeometryUtils.mergeBufferGeometries(pieces);

const everySpan = Array.from({ length: SPANS }, (_, k) => spanPlace(k));
const nearSpans = everySpan.filter((_, k) => NEAR.includes(k));
const farSpans = everySpan.filter((_, k) => !NEAR.includes(k));

/** Full detail and shadows close by; a simpler copy in the distance. */
function repeatByDistance(near: THREE.BufferGeometry, far: THREE.BufferGeometry, material: THREE.Material) {
  repeat(far, material, farSpans).castShadow = false;
  return repeat(near, material, nearSpans);
}

type Rgb = readonly [number, number, number];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/* ---------- bark ---------- */

/** Texture runs along the stem in u and around it in v. */
function barkTextures() {
  const w = 1024;
  const h = 1024;
  const fibre = fbm(3, 44, 4, 1);
  const streak = fbm(8, 170, 2, 71);
  const warp = fbm(7, 9, 3, 3);
  const region = fbm(5, 7, 4, 14);
  const pore = cells(7, 24, 6);
  const poreMask = fbm(11, 17, 2, 52);
  const skin = cells(16, 96, 8);
  const lobes = cells(34, 44, 19);
  const crumbs = fbm(120, 160, 2, 64);

  const fibres = heightField(w, h, (u, v) => 0.7 * fibre(u, v) + 0.3 * streak(u, v));
  const patch = heightField(w, h, (u, v) => {
    const bend = warp(u, v) * 0.16;
    return region(u + bend, v + bend);
  });
  const pores = heightField(w, h, (u, v) => {
    const mask = ramp(0.35, 0.6, poreMask(u, v));
    return mask && mask * ramp(0.16, 0.07, pore.near(u, v));
  });
  /** Lichen: rounded lobes that break up towards the edge of each patch. Most bark is out of its reach. */
  const lobe = heightField(w, h, (u, v, i) => (patch[i] > 0.53 ? lobes.near(u, v) : 1));
  const lichen = lobe.map((d, i) => ramp(0.57, 0.64, patch[i] + 0.09 * (0.4 - d)));
  const crumb = heightField(w, h, (u, v, i) => lichen[i] && crumbs(u, v));
  const height = heightField(w, h, (u, v, i) => {
    const crusted = 0.75 + 0.35 * crumb[i] - 0.25 * lobe[i];
    if (lichen[i] === 1) return crusted;
    const bare = 0.85 * fibres[i] + 0.1 * smooth(skin.border(u, v) / 0.3) + 0.4 * pores[i] - 0.3 * bell(pores[i] - 0.95, 0.12);
    return lerp(bare, crusted, lichen[i]);
  });
  const colour = paintTexture(w, h, (_u, _v, i) => {
    let c = mix([0.17, 0.21, 0.08], [0.5, 0.54, 0.24], clamp((fibres[i] - 0.28) * 2.3, 0, 1));
    c = mix(c, [0.4, 0.3, 0.17], ramp(0.5, 0.34, patch[i]) * 0.6);
    c = mix(c, [0.58, 0.5, 0.33], pores[i] * 0.8);
    c = mix(c, mix([0.3, 0.42, 0.33], [0.62, 0.72, 0.56], crumb[i]), lichen[i] * 0.9);
    return [...c, 1];
  });
  colour.encoding = THREE.sRGBEncoding;
  return { colour, relief: reliefTexture(height, w, h, 3) };
}

const lumps = fbm(10, 5, 2, 40);
/** Distance from the axis. Never rises under the feet, so toes stay on the surface. */
const stemRadius = (z: number, angle: number) => {
  const u = (z - START) / SPAN;
  const v = angle / TAU;
  const node = NODES.reduce((sum, n) => sum + bell(z - n.z, 0.07) - 0.45 * bell(z - n.z - 0.1, 0.03), 0);
  return STEM_R - 0.02 * lumps(u, v) - 0.007 * (0.5 + 0.5 * Math.cos(angle * 14)) + 0.034 * node;
};
const onStem = (z: number, angle: number, lift = 0) => {
  const r = stemRadius(z, angle) + lift;
  return V3(-Math.sin(angle) * r, -Math.cos(angle) * r - STEM_R, z);
};
/** Outward direction at an angle; 0 is the underside, where the texture seam hides. */
const outward = (angle: number) => V3(-Math.sin(angle), -Math.cos(angle), 0);
const BARK_REPEATS = 4;

function stemSpan(rings: number, sides: number) {
  const g = grid(rings, sides, (u, v) => onStem(START + u * SPAN, v * TAU));
  const { normal, uv } = g.attributes;
  // One full twist per span: a natural spiral grain that also turns each repeat to a new angle.
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * BARK_REPEATS, uv.getY(i) + uv.getX(i));
  // Spans meet end to end, so both ends must agree on their normals.
  const end = rings * (sides + 1);
  for (let j = 0; j <= sides; j++) {
    const n = V3().fromBufferAttribute(normal, j).add(V3().fromBufferAttribute(normal, end + j)).normalize();
    [j, end + j].forEach((i) => normal.setXYZ(i, n.x, n.y, n.z));
  }
  return g;
}

/** The insect always stands at the origin, so its soft shade on the stem can be a fixed shape. */
function shadeUnderInsect(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vPlace;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vPlace = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;',
      );
    shader.fragmentShader =
      'varying vec3 vPlace;\n' +
      shader.fragmentShader.replace(
        '#include <aomap_fragment>',
        `float shade = exp(-vPlace.x * vPlace.x * 7.0 - pow(vPlace.z - 0.1, 2.0) * 2.2) * smoothstep(-0.5, -0.05, vPlace.y);
        reflectedLight.indirectDiffuse *= 1.0 - 0.75 * shade;
        reflectedLight.indirectSpecular *= 1.0 - 0.75 * shade;`,
      );
  };
  return m;
}

const bark = barkTextures();
const barkMaterial = shadeUnderInsect(
  new THREE.MeshStandardMaterial({ map: bark.colour, normalMap: bark.relief, roughness: 0.8, envMapIntensity: 0.6 }),
);
barkMaterial.normalScale.set(1.1, 1.1);
repeatByDistance(stemSpan(200, 52), stemSpan(48, 52), barkMaterial).castShadow = false;

/* ---------- leaves and thorns ---------- */

/** Leaf texture runs from stalk to tip in u and edge to edge in v. */
function leafTextures() {
  const w = 1024;
  const h = 512;
  const rib = (across: number) => bell(across, 0.022);
  const sideVein = (u: number, across: number) => {
    const q = (u - 0.2 * Math.abs(across) ** 1.15) * 13;
    return bell(q - Math.round(q), 0.05) * ramp(1, 0.75, Math.abs(across));
  };
  const mesh = cells(70, 36, 4);
  const blotches = fbm(7, 5, 4, 23);
  const quilting = fbm(30, 16, 2, 7);
  const spots = cells(9, 5, 77);
  const net = heightField(w, h, (u, v) => 1 - smooth(mesh.border(u, v) / 0.22));
  const height = heightField(w, h, (u, v, i) => {
    const across = v * 2 - 1;
    return -1.2 * rib(across) - 0.8 * sideVein(u, across) - 0.22 * net[i] + 0.2 * quilting(u, v);
  });
  const colour = paintTexture(w, h, (u, v, i) => {
    const across = v * 2 - 1;
    const veins = Math.max(rib(across), 0.75 * sideVein(u, across), 0.3 * net[i]);
    const blotch = blotches(u, v);
    let c = mix([0.13, 0.27, 0.09], [0.32, 0.5, 0.15], clamp(blotch * 1.4 - 0.2, 0, 1));
    c = mix(c, [0.66, 0.78, 0.4], veins * 0.8);
    const spot = spots.near(u, v);
    const bite = ramp(0.2, 0.12, spot) * ramp(0.5, 0.58, blotch) * ramp(0.12, 0.2, Math.abs(across));
    const dry = Math.max(ramp(0.3, 0.17, spot) * ramp(0.46, 0.56, blotch), ramp(0.9, 1, Math.abs(across)) * 0.7, ramp(0.93, 1, u));
    c = mix(c, [0.42, 0.27, 0.12], dry * 0.85);
    return [...c, 1 - bite];
  });
  colour.encoding = THREE.sRGBEncoding;
  return { colour, relief: reliefTexture(height, w, h, 1.6) };
}

const leaf = leafTextures();
const leafMaterial = new THREE.MeshStandardMaterial({
  map: leaf.colour,
  normalMap: leaf.relief,
  roughness: 0.42,
  envMapIntensity: 0.6,
  side: THREE.DoubleSide,
  alphaTest: 0.5,
});
/** Light from behind shows through the blade. */
leafMaterial.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <aomap_fragment>',
    `for (int i = 0; i < ${LIGHTS.length}; i++) {
      float behind = max(0.0, -dot(geometryNormal, directionalLights[i].direction));
      reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.95, 1.15, 0.35) * directionalLights[i].color * behind * 0.5;
    }`,
  );
};

const bladeShape = (rings: number, sides: number) =>
  grid(rings, sides, (u, v) => {
    const across = v * 2 - 1;
    const edge = Math.abs(across);
    const teeth = 1 + 0.055 * (1 - ((u * 34) % 1)) * ramp(0.05, 0.15, u) * ramp(1, 0.9, u);
    const half = 0.55 * Math.max(0, Math.sin(Math.PI * u)) ** 0.7 * (1 - 0.25 * u) * lerp(1, teeth, edge ** 6);
    const ripple = 0.022 * Math.sin(u * 23 + across) * edge * edge;
    return V3(across * half, 0.24 * across * across * half - 0.5 * u * u + ripple - 0.012 * bell(across, 0.05), u * 1.8);
  });

/** Solid pieces that need only a colour per vertex. */
function tinted(g: THREE.BufferGeometry, colourAt: (t: number) => Rgb, place = new THREE.Matrix4()) {
  const { count } = g.attributes.position;
  const p = V3();
  const size = new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute).max.z;
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colours.set(colourAt(p.fromBufferAttribute(g.attributes.position, i).z / size), i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return g.applyMatrix4(place);
}

const TOP = Math.PI;
const LEAF_ANGLE = 1.25;
/** Leaf stalk frame for each node: on the stem's surface, leaning out to one side. */
const leafBases = NODES.map(({ z, side }) => {
  const turn = side * LEAF_ANGLE;
  return new THREE.Matrix4()
    .makeTranslation(Math.sin(turn) * STEM_R, -STEM_R + Math.cos(turn) * STEM_R, z)
    .multiply(new THREE.Matrix4().makeRotationZ(-turn));
});
const blades = (rings: number, sides: number) =>
  NODES.map(({ side }, i) => {
    const pose = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.6, 0, side * 0.5)).setPosition(0, 0.35, 0.45);
    return bladeShape(rings, sides).applyMatrix4(leafBases[i].clone().multiply(pose));
  });

const leafStalk = (base: THREE.Matrix4, rings: number) => {
  const path = new THREE.CatmullRomCurve3([V3(0, -0.03, 0), V3(0, 0.25, 0.15), V3(0, 0.35, 0.45)]);
  const { geo } = sweep(path, (t) => 0.026 + 0.03 * Math.exp(-t * 14) + 0.004 * t, rings, 14);
  return tinted(geo, (t) => mix([0.07, 0.1, 0.03], [0.13, 0.2, 0.05], t), base);
};
const thorn = (z: number, lean: number, rings: number) => {
  const path = new THREE.CatmullRomCurve3([V3(0, 0, -0.02), V3(0, 0, 0.08), V3(0, -0.035, 0.2)]);
  const { geo } = sweep(path, (t) => 0.036 * (1 - t) ** 1.2 + 0.03 * Math.exp(-t * 16), rings, 14);
  const place = aim(onStem(z, TOP + lean), outward(TOP + lean).add(V3(0, 0, -0.5)));
  return tinted(geo, (t) => mix([0.075, 0.09, 0.025], [0.17, 0.02, 0.015], smooth(t)), place);
};
const twigs = (rings: number) =>
  merge(
    NODES.flatMap(({ z, side }, i) => [
      leafStalk(leafBases[i], rings),
      thorn(z + 1.4, side * 0.6, rings),
      thorn(z + 2.6, side * -0.6, rings),
    ]),
  );

const nearBlades = blades(96, 24);
repeatByDistance(merge(nearBlades), merge(blades(36, 10)), leafMaterial);
repeatByDistance(twigs(28), twigs(8), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.7 }));

/* ---------- fuzz, moss and dew: near spans only ---------- */

const fuzz: Hair[] = Array.from({ length: 1500 }, () => {
  const angle = rnd() * TAU;
  const out = outward(angle);
  return { root: onStem(START + rnd() * SPAN, angle), dir: out.add(V3(rr(-0.3, 0.3), 0, rr(-0.8, 0.3))), length: rr(0.02, 0.055), radius: 0.0012 };
});
/** Cushions of moss, kept off the path the feet take. */
const moss: Hair[] = Array.from({ length: 15 }, () => ({ z: START + rnd() * SPAN, angle: TOP + rr(1.35, 2.6) * (rnd() < 0.5 ? -1 : 1), size: rr(0.06, 0.16) })).flatMap(
  ({ z, angle, size }) =>
    Array.from({ length: 170 }, () => {
      const r = Math.sqrt(rnd()) * size;
      const a = rnd() * TAU;
      const spot = angle + (Math.cos(a) * r) / STEM_R;
      return {
        root: onStem(z + Math.sin(a) * r * 1.6, spot),
        dir: outward(spot).add(rng.dir().multiplyScalar(0.55)),
        length: 0.055 * (1 - 0.6 * (r / size) ** 2) * rr(0.7, 1.2),
        radius: 0.0036,
      };
    }),
);

function dewMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x9fc49a, roughness: 0.03, transparent: true, depthWrite: false, envMapIntensity: 1.5 });
  // Clear in the middle, mirror-bright at the rim, with light gathered on the side away from the key.
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
      `float edge = 1.0 - saturate(dot(normal, geometry.viewDir));
      vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
      float gathered = pow(saturate(-dot(normal, directionalLights[0].direction) + 0.25), 2.0);
      vec3 water = diffuseColor.rgb * (0.05 + 0.9 * gathered) + shine * 1.6;
      float cover = saturate(0.12 + 0.55 * edge * edge + 0.5 * gathered + max(shine.r, max(shine.g, shine.b)));
      gl_FragColor = vec4(water, cover);`,
    );
  };
  return m;
}
const bead = (at: THREE.Vector3, out: THREE.Vector3, size: number) => aim(at, out).scale(V3(size, size, size * 0.72));
const dewOnStem = Array.from({ length: 90 }, () => {
  const angle = TOP + rr(-2, 2);
  return bead(onStem(START + rnd() * SPAN, angle, -0.002), outward(angle), 0.006 + 0.026 * rnd() ** 3);
});
const dewOnLeaves = nearBlades.flatMap((blade) =>
  scatter(blade, 34, rng, (_, n) => n.y > 0.3).map(({ point, normal }) => bead(point, normal, 0.008 + 0.034 * rnd() ** 3)),
);
const beadShape = ball(1, 1, 1, 6, 12);
const dew = dewMaterial();

NEAR.forEach((k) => {
  const near = group(stem, V3().setFromMatrixPosition(spanPlace(k)));
  addHair(near, fuzz, { hue: 0.22, sat: 0.3, light: 0.6, iri: 0, drift: false, sway: 0.1 });
  addHair(near, moss, { hue: 0.24, sat: 0.6, light: 0.4, iri: 0, drift: false, sway: 0.05, curl: 0.3 });
  repeat(beadShape, dew, [...dewOnStem, ...dewOnLeaves], near).castShadow = false;
});
