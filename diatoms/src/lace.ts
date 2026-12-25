/**
 * LACE
 * The fine sculpture of the shells, baked once as relief. Each pattern is GLSL for
 * `vec2 sculpt(vec2 uv)`, giving height in world units and how open the wall is (0 solid, 1 a hole), and
 * `SPAN`, the world size that one unit of uv covers. Red and green store slope, blue height, alpha openness.
 */
import { bakeLayers } from './bake';

/** Layer numbers in `laceMap`, in the order of `PATTERNS`. */
export enum Lace {
  /** One of the large diatom's 24 sectors, from middle to edge. */
  Hero,
  /** One of a small round shell's sectors, from middle to edge. */
  Rosette,
  /** The bands that join two valves. */
  Girdle,
  /** A boat-shaped valve, then the girdle beside it. */
  Boat,
  /** Endless honeycomb. */
  Comb,
  /** Solid, faintly grooved glass for ribs, spines and struts. */
  Spun,
}
/** How the sectored patterns repeat around a shell. */
export const SECTORS = { hero: 24, rosette: 12 };
/** Where a round valve's flat face ends and its rim turns over, as fractions of its profile. */
export const PROFILE = { face: 0.75, rim: 0.82, faceRadius: 0.92 };
/** Fraction of a turn around a boat's side taken by the valve; the girdle has the rest. */
export const BOAT_VALVE = 0.62;
/** Honeycomb cells along each side of the `Comb` tile. */
export const COMB_CELLS = 8;
/** Steepest slope the maps can hold. */
export const STEEPEST = 2;

const f = (x: number) => x.toFixed(5);

const SHARED = `
/** Offset from the middle of the nearest hexagon, and 0 at the middle rising to 1 at its wall. */
vec3 hexagon(vec2 p) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec2 a = mod(p, s) - 0.5 * s, b = mod(p + 0.5 * s, s) - 0.5 * s;
  vec2 q = dot(a, a) < dot(b, b) ? a : b, k = abs(q);
  return vec3(q, 2.0 * max(k.x, dot(k, vec2(0.5, 0.8660254))));
}
/** A chamber with raised walls, floored by a sieve of fine pores. */
vec2 chamber(vec2 p) {
  vec3 cell = hexagon(p);
  float wall = smoothstep(0.66, 0.9, cell.z), floorArea = 1.0 - smoothstep(0.6, 0.72, cell.z);
  float sieve = 1.0 - smoothstep(0.4, 0.8, hexagon(cell.xy * 7.0).z);
  return vec2(0.24 * wall + 0.05 * (1.0 - cell.z) - 0.035 * sieve * floorArea, floorArea * (0.4 + 0.6 * sieve));
}
float hole(vec2 p, float r) { return 1.0 - smoothstep(r * 0.75, r * 1.25, length(p)); }
/** Covers part of a sculpted wall with solid glass at a height. */
vec2 solid(vec2 wall, float amount, float height) { return mix(wall, vec2(height, 0.0), amount); }
`;

/** Slits and pores running down the turned-over edge of a round valve; \`m\` is 0 at the rim and 1 at its foot. */
const MANTLE = `
vec2 mantle(float x, float m, float scale) {
  vec2 p = vec2(fract(x) - 0.5, fract(m * 6.0) - 0.5);
  float pores = hole(p, 0.27) * step(0.06, m) * step(m, 0.9);
  float ridge = smoothstep(0.3, 0.5, abs(p.x));
  return vec2(scale * (0.22 * ridge + 0.3 * smoothstep(0.92, 0.97, m)), pores);
}
`;

const PATTERNS: Record<Lace, string> = {
  [Lace.Hero]: `
    const vec2 SPAN = vec2(0.35, 2.1);
    ${MANTLE}
    vec2 sculpt(vec2 uv) {
      if (uv.y > ${f(PROFILE.rim)}) return mantle(uv.x * 10.0, (uv.y - ${f(PROFILE.rim)}) / ${f(1 - PROFILE.rim)}, 0.03);
      float r = uv.y / ${f(PROFILE.face)} * 1.564;
      float a = (fract(uv.x) - 0.5) * TAU / 24.0;
      const float SIZE = 0.056;
      vec2 wall = chamber(r * vec2(sin(a), cos(a)) / SIZE) * vec2(SIZE, 1.0);
      // The ribs stand on solid strips between sectors, which thicken towards the middle.
      float beside = r * (TAU / 48.0 - abs(a));
      wall = solid(wall, 1.0 - smoothstep(0.012, 0.026, beside), 0.016);
      wall = solid(wall, 1.0 - smoothstep(0.2, 0.23, r), 0.012 + 0.004 * sin(r * 160.0));
      // A thick ring near the edge, with one row of slits.
      float ring = smoothstep(1.43, 1.445, r);
      vec2 slit = vec2((fract(uv.x * 8.0) - 0.5) * 0.05, r - 1.505);
      wall = solid(wall, ring, 0.02 - 0.012 * hole(slit * vec2(1.0, 0.5), 0.012));
      wall.y = max(wall.y, 0.8 * ring * hole(slit * vec2(1.0, 0.5), 0.011));
      return wall;
    }`,
  [Lace.Rosette]: `
    const vec2 SPAN = vec2(0.42, 1.23);
    ${MANTLE}
    vec2 sculpt(vec2 uv) {
      if (uv.y > ${f(PROFILE.rim)}) return mantle(uv.x * 8.0, (uv.y - ${f(PROFILE.rim)}) / ${f(1 - PROFILE.rim)}, 0.03);
      float r = uv.y / ${f(PROFILE.face)} * 0.92;
      // Rings of chambers, as many in each as fit, so they line up around the shell.
      const float STEP = 0.068;
      float ring = floor(r / STEP);
      float count = max(1.0, floor(TAU * (ring + 0.5) / 12.0 + 0.5));
      vec2 p = vec2(fract(uv.x * count + 0.5 * mod(ring, 2.0)) - 0.5, fract(r / STEP) - 0.5);
      float d = length(p) * 2.0, open = 1.0 - smoothstep(0.6, 0.74, d);
      float sieve = 1.0 - smoothstep(0.4, 0.8, hexagon(p * 6.0).z);
      vec2 wall = vec2(STEP * (0.24 * smoothstep(0.62, 0.9, d) - 0.04 * sieve * open), open * (0.4 + 0.6 * sieve));
      // Outer zone: long chambers between spokes.
      float spoke = abs(fract(uv.x * 4.0) - 0.5) * 2.0;
      vec2 slot = vec2(0.026 * smoothstep(0.5, 0.75, spoke), 0.85 * (1.0 - smoothstep(0.45, 0.6, spoke)) * (0.55 + 0.45 * cos(r * 190.0)));
      wall = mix(wall, slot, smoothstep(0.6, 0.615, r));
      wall = solid(wall, 1.0 - smoothstep(0.012, 0.02, abs(r - 0.607)), 0.022);
      wall = solid(wall, smoothstep(0.86, 0.875, r), 0.022);
      return solid(wall, 1.0 - smoothstep(0.05, 0.07, r), 0.02);
    }`,
  [Lace.Girdle]: `
    const vec2 SPAN = vec2(0.3, 0.3);
    vec2 sculpt(vec2 uv) {
      // Two overlapping bands to a tile, each a raised lip above rows of fine pores.
      float y = fract(uv.y * 2.0);
      float lip = smoothstep(0.0, 0.035, y) * (1.0 - 0.75 * smoothstep(0.05, 0.13, y));
      vec2 p = vec2(uv.x * 26.0, y * 11.0);
      p.x += 0.5 * mod(floor(p.y), 2.0);
      float pores = hole(fract(p) - 0.5, 0.26) * smoothstep(0.2, 0.24, y) * smoothstep(0.95, 0.9, y);
      float band = 0.006 * (1.0 - y);
      return vec2(band + 0.012 * lip + 0.0015 * cos(uv.x * TAU * 26.0) - 0.002 * pores, pores);
    }`,
  [Lace.Boat]: `
    const vec2 SPAN = vec2(0.9, 0.24);
    vec2 sculpt(vec2 uv) {
      const float VALVE = ${f(BOAT_VALVE)};
      if (uv.y > VALVE) {
        float y = fract((uv.y - VALVE) / (1.0 - VALVE) * 3.0);
        float pores = hole(vec2(fract(uv.x * 110.0) - 0.5, (y - 0.6) * 1.6), 0.28);
        return vec2(0.006 * smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(0.12, 0.3, y)), pores * 0.8);
      }
      float across = uv.y / VALVE * 2.0 - 1.0, along = uv.x * 2.0 - 1.0;
      // Rows of pores that fan out from the middle.
      float row = uv.x * 58.0 + 1.6 * across * across * sign(along) * (1.0 - abs(along));
      vec2 p = vec2(fract(row) - 0.5, fract(abs(across) * 9.0) - 0.5);
      float pores = hole(p * vec2(1.0, 0.9), 0.3);
      vec2 wall = vec2(0.0045 * smoothstep(0.22, 0.5, abs(p.x)), pores);
      // A solid spine along the middle, split by the slit the cell glides on.
      float middle = abs(across + 0.02 * sin(along * 6.0));
      float nodule = length(vec2(along * 5.5, across * 1.5));
      float slit = (1.0 - smoothstep(0.018, 0.04, middle)) * smoothstep(0.1, 0.13, abs(along)) * (1.0 - smoothstep(0.86, 0.88, abs(along)));
      wall = solid(wall, max(1.0 - smoothstep(0.13, 0.18, middle), 1.0 - smoothstep(0.42, 0.55, nodule)), 0.0075);
      wall = solid(wall, max(smoothstep(0.93, 0.96, abs(along)), smoothstep(0.93, 0.97, abs(across))), 0.007);
      return vec2(wall.x - 0.0055 * slit, max(wall.y, slit));
    }`,
  [Lace.Comb]: `
    const float SIZE = 0.062;
    const vec2 SPAN = SIZE * ${f(COMB_CELLS)} * vec2(1.0, 0.8660254);
    vec2 sculpt(vec2 uv) { return chamber(uv * SPAN / SIZE) * vec2(SIZE, 1.0); }`,
  [Lace.Spun]: `
    const vec2 SPAN = vec2(0.1, 0.4);
    vec2 sculpt(vec2 uv) {
      float grain = noise(uv * vec2(8.0, 40.0), vec2(8.0, 40.0));
      return vec2(0.0022 * cos(uv.x * TAU * 5.0) + 0.0025 * grain, 0.0);
    }`,
};

const relief = (sculpt: string) => `
  ${SHARED}
  ${sculpt}
  vec4 texel(vec2 uv) {
    vec2 e = texelSize, here = sculpt(uv);
    vec2 slope = vec2(sculpt(uv + vec2(e.x, 0.0)).x - sculpt(uv - vec2(e.x, 0.0)).x,
                      sculpt(uv + vec2(0.0, e.y)).x - sculpt(uv - vec2(0.0, e.y)).x) / (2.0 * e * SPAN);
    return vec4(slope / ${f(STEEPEST * 2)} + 0.5, clamp(here.x * 40.0, 0.0, 1.0), here.y);
  }`;

const LAYERS = [Lace.Hero, Lace.Rosette, Lace.Girdle, Lace.Boat, Lace.Comb, Lace.Spun];
export const laceMap = bakeLayers(1024, LAYERS.map((layer) => relief(PATTERNS[layer])));
