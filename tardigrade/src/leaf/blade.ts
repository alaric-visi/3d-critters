/** THE MOSS LEAF: pillowed, see-through cells with chloroplasts floating inside, and more leaves out of focus below. */
import * as THREE from 'three';
import { LAYER, scene } from '../scene';
import { surface } from '../surface';
import { V3, glsl } from '../utils';
import { FEET, uFeet, uScroll, uShade, uWet } from '../world';
import { CELLS_GLSL, cellUniforms } from './cells';
import { HALF_WIDTH, MIDRIB, PERIOD, REACH, SHAPE_GLSL } from './shape';

const STEP = 0.0625;
const TOOTH = STEP * 6;
/** Cells stand up in relief this far from the animal; beyond it a coarser mesh is enough. */
const FINE = { x: 3.25, z: 5 };
const COARSE = 5;

/** Positions from -reach to reach, closer together in the middle. */
function rows(fine: number, reach: number) {
  const middle = Math.round((2 * fine) / STEP);
  const outer = Math.ceil((reach - fine) / (STEP * COARSE));
  const beyond = Array.from({ length: outer }, (_, i) => fine + ((reach - fine) * (i + 1)) / outer);
  return [...beyond.map((v) => -v).reverse(), ...Array.from({ length: middle + 1 }, (_, i) => i * STEP - fine), ...beyond];
}
function bladeGeometry() {
  const [xs, zs] = [rows(FINE.x, HALF_WIDTH), rows(FINE.z, REACH)];
  const g = new THREE.PlaneGeometry(1, 1, xs.length - 1, zs.length - 1);
  zs.forEach((z, j) => xs.forEach((x, i) => g.attributes.position.setXYZ(j * xs.length + i, x, 0, z)));
  return g;
}

/** Vertices stay put on the leaf and jump back a row as it scrolls, or the relief would shimmer. */
const LAY = `
vec2 leafPlace(vec3 p) {
  float s = p.z - mod(uScroll, ${STEP}) + uScroll;
  float tooth = fract(s / ${TOOTH});
  float edge = abs(p.x) / ${glsl(HALF_WIDTH)};
  return vec2(p.x * (1.0 + 0.045 * edge * edge * edge * tooth), s);
}
float pillow(vec2 at, vec2 xz) {
  float near = smoothstep(1.0, 0.8, max(abs(xz.x) / ${FINE.x}, abs(xz.y) / ${glsl(FINE.z)}));
  return near > 0.0 ? near * 0.028 * smoothstep(0.0, 0.11, leafCell(at).border) : 0.0;
}
`;

const CHLOROPLASTS = `
vec4 hash4(vec2 p) {
  vec4 q = fract(p.xyxy * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}
/** Discs drifting in the cell sap. Returns distance from the middle of the nearest (1 at its rim), the way to it, and a random number. */
vec4 chloroplasts(vec2 at) {
  vec2 g = vec2(at.x, mod(at.y, ${glsl(PERIOD)})) / 0.082;
  vec2 home = floor(g);
  vec4 best = vec4(9.0, 0.0, 0.0, 0.0);
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    vec2 id = home + vec2(i, j);
    vec4 r = hash4(id + 40.0);
    if (r.x > 0.72) continue;
    vec2 drift = 0.1 * sin(uTime * (0.25 + 0.2 * r.y) + r.xy * 40.0);
    vec2 d = id + 0.5 + (r.zw - 0.5) * 0.5 + drift - g;
    float turn = r.y * 6.3;
    vec2 along = vec2(cos(turn), sin(turn));
    float size = length(vec2(dot(d, along), 1.4 * dot(d, vec2(-along.y, along.x)))) / (0.31 + 0.15 * r.y);
    if (size < best.x) best = vec4(size, d, r.y);
  }
  return best;
}
`;

const PAINT = `
float blur = length(fwidth(vPlace));
/** 1 close up, 0 where the cells are too small to see. */
float detail = smoothstep(0.16, 0.03, blur);
Cell cell = Cell(0.1, vec2(0.0, 1.0), vec2(1.0), 0.5, 1.0);
if (detail > 0.0) cell = leafCell(vPlace);
float wall = smoothstep(0.021 + blur, 0.012 - 0.4 * blur, cell.border);
float shoulder = smoothstep(0.0, 0.11, cell.border);
vec4 grain = texture2D(uRelief, vPlace * vec2(1.3, 0.9));

// Slope of the pillow, steepest beside the wall.
float rise = 6.0 * shoulder * (1.0 - shoulder) * detail;
vec3 up = normalize(vUp);
vec3 bent = normalize(up - 0.2 * rise * vec3(cell.inward.x, 0.0, cell.inward.y) - 0.22 * vec3(grain.x - 0.5, 0.0, grain.y - 0.5));
normal = toView(bent) * faceDirection;

// Chloroplasts lie under the surface, so they shift against the walls as the view moves.
vec3 way = normalize(cameraPosition - vWorld);
vec2 depth = way.xz / max(way.y, 0.35);
// Too small to see, or behind a wall: skip the search.
vec4 disc = detail > 0.01 && cell.border > 0.012 ? chloroplasts(vPlace - 0.045 * depth) : vec4(9.0, 0.0, 0.0, 0.0);
float clear = smoothstep(0.02, 0.05, cell.border);
float full = cell.contents;
float soft = blur * 11.0;
float body = smoothstep(1.0 + soft, 0.86 - soft, disc.x) * clear * smoothstep(0.0, 0.35, full - 0.5 * disc.w);
float shade = smoothstep(1.7, 0.9, disc.x) * clear * full;
float dome = sqrt(max(0.0, 1.0 - disc.x * disc.x));

vec3 sap = mix(vec3(0.13, 0.15, 0.06), mix(vec3(0.009, 0.045, 0.018), vec3(0.02, 0.066, 0.017), cell.random), full);
sap *= 0.75 + 0.5 * grain.a;
sap *= 1.0 - 0.45 * shade * detail;
vec3 grana = mix(vec3(0.012, 0.085, 0.012), vec3(0.05, 0.165, 0.02), disc.w) * (0.3 + 0.95 * dome);
own = mix(sap, grana, body * detail);
own = mix(own, vec3(0.045, 0.15, 0.03), (1.0 - detail) * full * 0.6);
vec3 rim = mix(vec3(0.045, 0.14, 0.045), vec3(0.09, 0.19, 0.06), cell.random);
own = mix(own, rim, wall * mix(0.4, 0.9, detail));

// Lit from below: the chloroplasts and walls carry the light.
glow = own * (0.08 + 0.35 * body * detail * dome + 0.22 * wall) * mix(0.35, 1.0, uWet);
glow += own * vec3(1.1, 1.5, 1.2) * caustic(vPlace) * 0.7 * uWet;
// Puncture left by the stylets.
float hole = length(cell.toMiddle) - 0.016 * (1.0 - full);
float scar = smoothstep(0.012, 0.0, hole) * step(full, 0.98);
own = mix(own * (1.0 - 0.5 * smoothstep(0.05, 0.0, hole) * step(full, 0.98)), vec3(0.02, 0.012, 0.005), scar);
glow *= 1.0 - scar;

open = mix(1.0, 0.45 + 0.55 * shoulder, detail * 0.8);
rough = mix(0.62, 0.3, uWet) + 0.25 * (0.5 - grain.b);
through = 0.35;
dazzle = 0.2;

// The animal stands between the leaf and the light.
float under = length(vWorld.xz / uShade.xy);
float shaded = uShade.z * smoothstep(1.25, 0.2, under);
for (int i = 0; i < ${FEET}; i++) {
  vec2 apart = vWorld.xz - uFeet[i].xy;
  shaded = max(shaded, 0.8 * exp(-dot(apart, apart) * 42.0 / (1.0 + 30.0 * uFeet[i].z)) / (1.0 + 9.0 * uFeet[i].z));
}
own *= 1.0 - shaded;
glow *= 1.0 - shaded;`;

const blade = new THREE.Mesh(
  bladeGeometry(),
  surface(
    {
      varyings: 'varying vec2 vPlace; varying vec3 vUp, vWorld;',
      vertexHead: `${SHAPE_GLSL}${CELLS_GLSL}${LAY}`,
      normal: 'vPlace = leafPlace(position); vUp = objectNormal = leafNormal(vPlace);',
      shape: 'transformed = vWorld = vec3(vPlace.x, leafHeight(vPlace) + pillow(vPlace, position.xz), vPlace.y - uScroll);',
      head: `${CELLS_GLSL}${CHLOROPLASTS} uniform float uWet; uniform vec3 uFeet[${FEET}], uShade;`,
      paint: PAINT,
      uniforms: { uScroll, uWet, uFeet, uShade, ...cellUniforms },
    },
    { side: THREE.DoubleSide },
  ),
);
blade.receiveShadow = true;
blade.frustumCulled = false;
blade.renderOrder = LAYER.leaf;
scene.add(blade);

/* ---------- leaves below ---------- */

/** Too far out of focus to show more than a hint of cells. */
const blurred = (brightness: number) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { uScroll, uBrightness: { value: brightness } },
    vertexShader: `${SHAPE_GLSL}
      varying vec2 vAt; varying float vFar;
      void main() {
        vec3 p = position;
        vAt = p.xz;
        p.y = 2.4 * leafHeight(vec2(p.x, p.z * 0.6));
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        vFar = -view.z;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float uBrightness;
      varying vec2 vAt; varying float vFar;
      void main() {
        vec2 edge = smoothstep(vec2(1.0), vec2(0.45, 0.4), abs(vAt) / vec2(${glsl(HALF_WIDTH)}, ${glsl(REACH)}));
        float cells = 0.85 + 0.15 * sin(vAt.x * 18.0 + 2.0 * sin(vAt.y * 4.0)) * sin(vAt.y * 8.0);
        float rib = exp(-pow((vAt.x - (${glsl(MIDRIB.at)})) / 0.5, 2.0));
        vec3 c = vec3(0.1, 0.27, 0.09) * uBrightness * cells * (1.0 + 0.7 * rib);
        gl_FragColor = vec4(c, edge.x * edge.y * exp(-0.0016 * vFar * vFar));
      }`,
  });
const BELOW = [
  { at: V3(-6, -3.2, -4), turn: new THREE.Euler(0.12, 0.5, 0.22), brightness: 0.8 },
  { at: V3(7, -4, 2), turn: new THREE.Euler(-0.15, -0.4, -0.2), brightness: 0.65 },
  { at: V3(0, -5.5, -9), turn: new THREE.Euler(0.05, 0.1, 0.1), brightness: 0.5 },
];
const coarse = new THREE.PlaneGeometry(HALF_WIDTH * 2, REACH * 2, 24, 40).rotateX(-Math.PI / 2);
BELOW.forEach(({ at, turn, brightness }) => {
  const leaf = new THREE.Mesh(coarse, blurred(brightness));
  leaf.position.copy(at);
  leaf.rotation.copy(turn);
  leaf.renderOrder = LAYER.leavesBelow;
  scene.add(leaf);
});
