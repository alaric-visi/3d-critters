/** The leaves: one that gets rolled, the cradle cut from it, and their neighbours. All of them are one draw call. */
import * as THREE from 'three';
import { LIGHTS } from '../environment';
import { ball, grid, group, mesh } from '../geometry';
import { addHair, type Hair } from '../hair';
import { cells, fbm } from '../noise';
import { onQuality } from '../quality';
import { scene } from '../scene';
import { cuticleRelief, heightField, paintTexture, reliefTexture } from '../textures';
import { SIDES, V3, bell, clamp, lerp, makeRng, mix, ramp, smooth } from '../utils';
import { BLADE_GLSL, LEAF, LeafShape } from './blade';

const rng = makeRng(2718);
const { rnd, rr } = rng;

/* ---------- texture ---------- */

/** Runs from stalk to tip in u and edge to edge in v. Alpha of the colour is where the veins are. */
function leafTextures() {
  const w = 1536;
  const h = 640;
  const VEINS = [0, 0.38, 0.74];
  const wander = fbm(9, 5, 2, 31);
  const net = cells(130, 46, 4);
  const blotches = fbm(9, 5, 4, 23);
  const grain = fbm(160, 70, 2, 7);
  const spots = cells(13, 5, 77);
  /** Arching main veins, like a melastome's, joined by rungs. */
  const veinAt = (u: number, v: number) => {
    const side = v * 2 - 1;
    const across = Math.abs(side) + 0.02 * (wander(u, v) - 0.5);
    const pull = 1 - 0.3 * bell(u, 0.12) - 0.2 * bell(1 - u, 0.12);
    const main = VEINS.reduce((most, at, k) => Math.max(most, bell(across - at * pull, k ? 0.013 : 0.024) * (k ? 0.85 : 1)), 0);
    const strip = across < VEINS[1] * pull ? 0 : across < VEINS[2] * pull ? 1 : 2;
    const inStrip = (across / pull - VEINS[strip]) / ((VEINS[strip + 1] ?? 1) - VEINS[strip]);
    const q = (u + 0.012 * inStrip * (1 - inStrip) * 4 + 0.03 * (wander(u * 3, v * 3) - 0.5)) * 46 + strip * 0.37 + (side > 0 ? 0.5 : 0);
    return { main, rung: bell(q - Math.round(q), 0.06) * ramp(1, 0.9, across), pillow: Math.abs(q - Math.round(q)) * 2 };
  };
  const vein = new Float32Array(w * h);
  const height = heightField(w, h, (u, v, i) => {
    const { main, rung, pillow } = veinAt(u, v);
    const fine = 1 - smooth(net.border(u, v) / 0.2);
    vein[i] = Math.max(main, 0.42 * rung, 0.2 * fine);
    return 0.45 * smooth(pillow * 1.6) - 1.5 * main - 0.4 * rung - 0.16 * fine + 0.1 * grain(u, v);
  });
  const colour = paintTexture(w, h, (u, v, i) => {
    const edge = Math.abs(v * 2 - 1);
    const blotch = blotches(u, v);
    let c = mix([0.1, 0.25, 0.06], [0.3, 0.5, 0.12], clamp(blotch * 1.5 - 0.25, 0, 1));
    c = mix(c, [0.06, 0.17, 0.05], 0.35 * clamp(0.5 - height[i], 0, 1));
    c = mix(c, [0.62, 0.76, 0.36], vein[i] * 0.8);
    const spot = spots.near(u, v) + 0.06 * (grain(u, v) - 0.5);
    const blemish = ramp(0.6, 0.68, blotch);
    c = mix(c, [0.55, 0.5, 0.16], ramp(0.3, 0.14, spot) * blemish * 0.8);
    c = mix(c, [0.26, 0.13, 0.05], ramp(0.17, 0.1, spot) * blemish * 0.9);
    c = mix(c, [0.4, 0.2, 0.09], ramp(0.955, 1, edge + 0.03 * (grain(u, v) - 0.5)) * 0.8);
    return [...c, vein[i]];
  });
  colour.encoding = THREE.sRGBEncoding;
  const relief = reliefTexture(height, w, h, 0.9, (i) => clamp(0.8 + 0.25 * height[i], 0, 1), grain);
  [colour, relief].forEach((t) => (t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping));
  return { colour, relief };
}

/* ---------- material ---------- */

/** Where the animal stands, for the soft shade beneath it. */
export const shade = {
  uBody: { value: V3(0, -9, 0) },
  uFeet: { value: Array.from({ length: 6 }, () => V3(0, -9, 0)) },
};

/** Places each vertex on the blade: x runs 0..1 along the leaf, y runs -1..1 across it. */
const LEAF_HEAD = `
attribute vec4 aLeaf;
attribute vec2 aState; // how solid it is, how fresh its new growth is
${BLADE_GLSL}`;
const LEAF_AT = 'vec2 at = vec2(mix(aLeaf.x, aLeaf.y, position.x), position.y);';

function leafMaterial() {
  const { colour, relief } = leafTextures();
  const m = new THREE.MeshStandardMaterial({
    map: colour,
    normalMap: relief,
    roughness: 0.42,
    envMapIntensity: 0.42,
    side: THREE.DoubleSide,
    alphaToCoverage: true,
  });
  m.normalScale.set(0.8, 0.8);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shade, { uSkin: { value: cuticleRelief }, uToKey: { value: LIGHTS[0].from.clone().normalize() } });
    shader.vertexShader =
      `varying vec4 vLeaf; // turn, freshness, solidity, across
      varying vec3 vPlace;
      uniform vec3 uToKey;
      ${LEAF_HEAD}` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `${LEAF_AT}
          vec3 across, objectNormal, along;
          leafFrame(aLeaf, at, across, objectNormal, along);`,
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = leafPoint(aLeaf, at);
          vUv = vec2(at.x / ${LEAF.L.toFixed(1)}, 0.5 + 0.5 * at.y);
          vLeaf = vec4(leafTurn(aLeaf, at.x), aState.y * smoothstep(-0.05, 0.25, at.x - aLeaf.w), aState.x, at.y);
          vPlace = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`,
        )
        .replace(
          '#include <shadowmap_vertex>',
          `// Shadows are looked up slightly off the surface, on whichever side faces the key light.
          transformedNormal *= dot(inverseTransformDirection(transformedNormal, viewMatrix), uToKey) < 0.0 ? -1.0 : 1.0;
          #include <shadowmap_vertex>`,
        );
    shader.fragmentShader =
      `varying vec4 vLeaf;
      varying vec3 vPlace;
      uniform sampler2D uSkin;
      uniform vec3 uBody;
      uniform vec3 uFeet[6];
      ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `vec4 blade = mapTexelToLinear(texture2D(map, vUv));
          float vein = texture2D(map, vUv).a;
          // Young growth is bronze; the underside is pale with ruddy veins.
          blade.rgb = mix(blade.rgb, mix(vec3(0.24, 0.13, 0.025), vec3(0.4, 0.32, 0.08), vein), vLeaf.y * 0.75);
          if (!gl_FrontFacing) blade.rgb = mix(mix(blade.rgb, vec3(0.1, 0.21, 0.055), 0.7), vec3(0.27, 0.32, 0.12), vein * 0.75);
          diffuseColor.rgb = blade.rgb;
          float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
          diffuseColor.a = clamp(vLeaf.z * 1.25 - 0.25 * grain * step(vLeaf.z, 0.999), 0.0, 1.0);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `vec4 bumps = texture2D(normalMap, vUv);
          vec4 skin = texture2D(uSkin, vUv * vec2(30.0, 9.0));
          vec2 slope = (bumps.xy * 2.0 - 1.0) * normalScale + (skin.xy * 2.0 - 1.0) * (gl_FrontFacing ? 0.16 : 0.07);
          normal = perturbNormal2Arb(-vViewPosition, normal, vec3(slope, 1.0), faceDirection);
          roughnessFactor = clamp(roughnessFactor + 0.2 * (skin.a - 0.5) + (gl_FrontFacing ? 0.0 : 0.25), 0.1, 1.0);`,
        )
        .replace(
          '#include <aomap_fragment>',
          `// Inside the roll it is dark: the upper side faces the middle, and the lower side is soon wound over.
          float ends = pow(abs(vLeaf.w), 6.0);
          float inside = gl_FrontFacing ? smoothstep(0.2, 2.6, vLeaf.x) : smoothstep(5.9, 6.7, vLeaf.x);
          float open = bumps.b * (1.0 - 0.8 * inside * (1.0 - 0.55 * ends));
          vec3 off = (vPlace - uBody) * vec3(2.4, 2.0, 1.5);
          float contact = 0.72 * exp(-dot(off, off));
          for (int i = 0; i < 6; i++) {
            vec3 d = vPlace - uFeet[i];
            contact = max(contact, 0.7 * exp(-dot(d, d) * 700.0));
          }
          open *= 1.0 - contact;
          // Skylight reaches the blade through more leaves, so it arrives green.
          reflectedLight.indirectDiffuse *= open * vec3(1.1, 1.0, 0.62);
          reflectedLight.indirectSpecular *= open * vec3(0.8, 0.75, 0.55);
          reflectedLight.directDiffuse *= 0.35 + 0.65 * open;
          reflectedLight.directSpecular *= open;
          // Light from behind shows through, except where veins or another layer block it.
          vec3 sun = directionalLights[0].direction;
          float behind = max(0.0, -dot(geometryNormal, sun));
          float towards = pow(saturate(-dot(geometry.viewDir, sun)), 3.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.15, 1.25, 0.35) * directionalLights[0].color
            * behind * (0.34 + 0.5 * towards) * (1.0 - 0.6 * vein) * (1.0 - 0.8 * inside);`,
        );
  };
  return m;
}

const depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
depthMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = LEAF_HEAD + shader.vertexShader.replace('#include <begin_vertex>', `${LEAF_AT}\nvec3 transformed = leafPoint(aLeaf, at);`);
};

/* ---------- leaves ---------- */

/** One leaf, with whatever clings to it. */
interface Leaf {
  shape: LeafShape;
  /** 1 is solid, 0 has faded away. */
  solid: number;
  /** 1 is newly grown, 0 has hardened. */
  fresh: number;
  /** Where it hangs. */
  frame: THREE.Group;
}
function addLeaf(shape: LeafShape, position = V3(), yaw = 0, pitch = 0): Leaf {
  const frame = group(scene, position);
  frame.rotation.set(pitch, yaw, 0, 'YXZ');
  return { shape, solid: 1, fresh: 0, frame };
}

export const workLeaf = addLeaf(new LeafShape(LEAF.L));
export const cradle = addLeaf(new LeafShape(LEAF.L));
cradle.frame.visible = false;

export const neighbours = (
  [
    [-2.4, -0.42, -0.38, 2.3, -0.5, 0],
    [2.3, -0.38, -0.3, -2.2, -0.4, 1.8],
    [-4.6, -0.6, -0.45, 2.7, -0.65, 0],
    [4.8, -0.75, -0.4, -2.6, -0.7, 2.4],
    [-1, -0.33, -0.37, Math.PI + 0.4, -0.35, 0],
  ] as const
).map(([x, y, z, yaw, pitch, rolled]) => addLeaf(new LeafShape(LEAF.L * rr(0.75, 0.95), rolled), V3(x, y, z), yaw, pitch));

const leaves = [workLeaf, cradle, ...neighbours];
const moving = [workLeaf, cradle];

const RINGS = 300;
const COLUMNS = 32;
/** Each vertex says only where on the blade it is; the shader does the rest. */
const bladeGrid = grid(RINGS, COLUMNS, (u, v) => V3(u, v * 2 - 1, 0));
const fineFaces = bladeGrid.index!;
/** The same vertices, skipping every other one each way. */
const coarseFaces = (() => {
  const { index } = grid(RINGS / 2, COLUMNS / 2, () => V3());
  const vertex = (i: number) => {
    const row = Math.floor(i / (COLUMNS / 2 + 1));
    return 2 * (row * (COLUMNS + 1) + (i - row * (COLUMNS / 2 + 1)));
  };
  return new THREE.Uint16BufferAttribute(Array.from(index!.array, vertex), 1);
})();
onQuality((q) => bladeGrid.setIndex(q.fineLeaves ? fineFaces : coarseFaces));
const shapes = new THREE.InstancedBufferAttribute(new Float32Array(leaves.length * 4), 4);
const states = new THREE.InstancedBufferAttribute(new Float32Array(leaves.length * 2), 2);
bladeGrid.setAttribute('aLeaf', shapes);
bladeGrid.setAttribute('aState', states);

const blades = new THREE.InstancedMesh(bladeGrid, leafMaterial(), leaves.length);
blades.customDepthMaterial = depthMaterial;
blades.castShadow = blades.receiveShadow = true;
blades.frustumCulled = false;
scene.add(blades);

const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);
function place(leaf: Leaf) {
  const i = leaves.indexOf(leaf);
  leaf.frame.updateMatrixWorld();
  blades.setMatrixAt(i, leaf.frame.visible ? leaf.frame.matrixWorld : NOWHERE);
  leaf.shape.toArray(shapes.array as Float32Array, i * 4);
  states.setXY(i, leaf.solid, leaf.fresh);
}
/** Sends the leaves that move to the graphics chip. Call once a frame. */
export function drawLeaves() {
  moving.forEach(place);
  blades.instanceMatrix.needsUpdate = shapes.needsUpdate = states.needsUpdate = true;
}
neighbours.forEach(place);

/* ---------- bristles and dew ---------- */

/** Big enough for a leaf in any state, flat or rolled. */
const bounds = new THREE.Sphere(V3(0, 0.2, LEAF.L / 2), LEAF.L / 2 + 0.4);

/** Roots hold a place on the blade, and directions its own axes, until the shader bends them into place. */
function growBristles(): Hair[] {
  const bristle = (across: number, dir: THREE.Vector3, length: number): Hair => ({
    root: V3(rr(0.25, 0.985) * LEAF.L, across, 0),
    dir,
    length,
    radius: 0.0011,
  });
  const fringe = Array.from({ length: 700 }, () => {
    const s = rng.pick(SIDES);
    return bristle(s * 0.995, V3(s, rr(-0.3, 0.5), rr(0.4, 1.4)), rr(0.012, 0.035));
  });
  const nap = Array.from({ length: 500 }, () => bristle(rr(-0.95, 0.95), V3(rr(-0.4, 0.4), rng.pick(SIDES), rr(0, 0.8)), rr(0.012, 0.03)));
  return [...fringe, ...nap];
}
const rideOn = (shape: LeafShape) => ({
  glsl: `uniform vec4 uLeaf;
  ${BLADE_GLSL}
  void ride(inout vec3 root, inout vec3 dir, inout vec3 curl) {
    vec3 across, up, along;
    leafFrame(uLeaf, root.xy, across, up, along);
    mat3 frame = mat3(across, up, along) * step(uLeaf.x, root.x) * step(root.x, uLeaf.y);
    vec3 place = leafPoint(uLeaf, root.xy);
    // Pressed flat where the blade is wound on itself, except along its edges.
    frame *= 1.0 - smoothstep(0.4, 1.6, leafTurn(uLeaf, root.x)) * step(abs(root.y), 0.96);
    dir = frame * dir + vec3(0.0, 1e-5, 0.0);
    curl = frame * curl;
    root = place;
  }`,
  uniforms: { uLeaf: { value: shape } },
  bounds,
});

const beadShape = ball(1, 1, 1, 7, 14);
function dewMaterial(shape: LeafShape) {
  const m = new THREE.MeshStandardMaterial({ color: 0x9fc49a, roughness: 0.03, transparent: true, depthWrite: false, envMapIntensity: 1.4 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uLeaf = { value: shape };
    shader.vertexShader =
      `attribute vec3 aSpot; // along, across, size
      uniform vec4 uLeaf;
      ${BLADE_GLSL}` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `vec3 across, up, along;
          leafFrame(uLeaf, aSpot.xy, across, up, along);
          mat3 frame = mat3(across, up, along);
          vec3 objectNormal = frame * normal;`,
        )
        .replace(
          '#include <begin_vertex>',
          `float size = aSpot.z * exp(-leafTurn(uLeaf, aSpot.x)) * step(uLeaf.x, aSpot.x) * clamp((uLeaf.y - aSpot.x) / 0.15, 0.0, 1.0);
          vec3 transformed = leafPoint(uLeaf, aSpot.xy) + frame * (position * vec3(1.0, 0.7, 1.0) + vec3(0.0, 0.25, 0.0)) * size;`,
        );
    // Clear in the middle, mirror-bright at the rim, with light gathered on the side away from the key.
    shader.fragmentShader = shader.fragmentShader.replace(
      'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
      `float edge = 1.0 - saturate(dot(normal, geometry.viewDir));
      vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
      float gathered = pow(saturate(-dot(normal, directionalLights[0].direction) + 0.25), 2.0);
      vec3 water = diffuseColor.rgb * (0.05 + 0.9 * gathered) + shine * 1.6;
      gl_FragColor = vec4(water, saturate(0.12 + 0.55 * edge * edge + 0.5 * gathered + max(shine.r, max(shine.g, shine.b))));`,
    );
  };
  return m;
}
/** Beads gather towards the edges and the stalk, clear of the animal's path. */
function layDew(count: number) {
  const spots = Array.from({ length: count }, () => {
    const b = rr(0.06, 0.94) * LEAF.L;
    return [b, rng.pick(SIDES) * lerp(b < 0.9 ? 0.1 : 0.62, 0.94, rnd()), 0.007 + 0.026 * rnd() ** 3];
  });
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(beadShape.index);
  g.setAttribute('position', beadShape.attributes.position);
  g.setAttribute('normal', beadShape.attributes.normal);
  g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(new Float32Array(spots.flat()), 3));
  g.instanceCount = count;
  g.boundingSphere = bounds;
  return g;
}

// The cradle is cut from the working leaf, so it carries off the same bristles and dew.
[moving, ...neighbours.map((leaf) => [leaf])].forEach((alike) => {
  const bristles = growBristles();
  const dew = layDew(80);
  alike.forEach(({ shape, frame }) => {
    addHair(frame, bristles, { hue: 0.2, sat: 0.4, light: 0.5, iri: 0, drift: false, ride: rideOn(shape) });
    mesh(dew, dewMaterial(shape), frame).castShadow = false;
  });
});
