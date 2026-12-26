/** The fence: a weathered rail between two posts, a lower rail, and rusty nails. */
import * as THREE from 'three';
import { ball, merge } from '../geometry';
import { LAYER, scene } from '../scene';
import { surface } from '../surface';
import { FIBRES } from '../textures';
import { V3, glsl, glslVec, lerp, light, smooth } from '../utils';
import { uNose, uTail } from '../world';
import { SCRAPE_GLSL, SCRAPE_MAP } from './scrapes';
import { COVER_MAP, HALF_ROUND, NAILS, RAIL, SHAPE_MAP, STEEPEST, mapped, onRail, outline, reliefAt } from './shape';

/** Columns gather on the top, where the wasp works. */
const across = (columns: number, crowd: number) =>
  Array.from({ length: columns + 1 }, (_, i) => {
    const t = (2 * i) / columns - 1;
    return HALF_ROUND * Math.sign(t) * lerp(Math.abs(t), Math.abs(t) ** 2.2, crowd);
  });

interface Beam {
  columns: number[];
  rows: number;
  from: number;
  to: number;
  /** Where a place on the beam stands in the world, and the directions out of it and along it. */
  put: (across: number, along: number) => { at: THREE.Vector3; out: THREE.Vector3; way: THREE.Vector3 };
  /** Moves to another part of the maps, so that beams differ. */
  shift?: number;
}
function beam({ columns, rows, from, to, put, shift = 0 }: Beam) {
  const [position, normal, along, place]: number[][] = [[], [], [], []];
  const index: number[] = [];
  const wide = columns.length;
  for (let j = 0; j <= rows; j++)
    columns.forEach((p, k) => {
      const s = lerp(from, to, j / rows);
      const { at, out, way } = put(p, s);
      position.push(...at.toArray());
      normal.push(...out.toArray());
      along.push(...way.toArray());
      place.push(...mapped(p, s + shift));
      if (j === rows || k === wide - 1) return;
      const a = j * wide + k;
      index.push(a, a + wide, a + 1, a + 1, a + wide, a + wide + 1);
    });
  const g = new THREE.BufferGeometry();
  Object.entries({ position, normal, aAlong: along }).forEach(([name, data]) => g.setAttribute(name, new THREE.Float32BufferAttribute(data, 3)));
  g.setAttribute('aPlace', new THREE.Float32BufferAttribute(place, 2));
  return g.setIndex(index);
}

const Z = V3(0, 0, 1);
const outOf = (p: number) => {
  const { nx, ny } = outline(p);
  return V3(nx, ny, 0);
};
const rail = beam({ columns: across(170, 0.55), rows: 380, from: -RAIL.long / 2, to: RAIL.long / 2, put: (p, s) => ({ at: onRail(p, s), out: outOf(p), way: Z }) });
/** The lower rail hangs this far below, and is cut from another part of the maps. */
const LOWER = { drop: 3.1, shift: 3.7 };
const lower = beam({ columns: across(44, 0.2), rows: 110, from: -RAIL.long / 2, to: RAIL.long / 2, shift: LOWER.shift, put: (p, s) => ({ at: onRail(p, s + LOWER.shift).sub(V3(0, LOWER.drop, LOWER.shift)), out: outOf(p), way: Z }) });

const POST = { top: 1.15, bottom: -7, size: 0.8, z: RAIL.long / 2 + 0.42 };
/** Stands upright, with its cut top sloping to a blunt point. The beam's flat top becomes the face towards the rail. */
const post = (end: number) =>
  beam({
    columns: across(76, 0.1),
    rows: 150,
    from: 0,
    to: POST.top - POST.bottom + 0.8,
    shift: 2.2 * end,
    put: (p, s) => {
      const { x, y, nx, ny } = outline(p);
      const h = 0.9 * reliefAt(p, s + 2.2 * end);
      // The last stretch runs over the top, towards the middle.
      const over = Math.max(0, s - (POST.top - POST.bottom)) / 0.8;
      const closed = 1 - over;
      const [flat, deep] = [(x + nx * h) * closed * POST.size, (y + RAIL.deep / 2 + ny * h) * closed * 1.15];
      const height = POST.bottom + Math.min(s, POST.top - POST.bottom) + 0.3 * smooth(Math.min(1, over * 1.3)) + 0.5 * h * Math.min(1, over * 4);
      const slope = Math.min(1, over * 14);
      const out = V3(-nx * end, 0, -ny * end).lerp(V3(0, 1, 0), 0.8 * slope).normalize();
      return { at: V3(-flat * end, height, end * POST.z - deep * end), out, way: V3(0, 1, 0).lerp(V3(nx * end, 0, ny * end), slope).normalize() };
    },
  });

const material = surface({
  varyings: 'varying vec2 vPlace; varying vec3 vWorld, vAlong, vOut;',
  vertexHead: 'attribute vec2 aPlace; attribute vec3 aAlong;',
  vertex: 'vPlace = aPlace; vAlong = aAlong; vOut = normal; vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
  head: `
    uniform sampler2D uShape, uCover, uFibres, uScrapes;
    uniform vec3 uNose, uTail;
    ${SCRAPE_GLSL}`,
  uniforms: { uShape: { value: SHAPE_MAP }, uCover: { value: COVER_MAP }, uFibres: { value: FIBRES }, uScrapes: { value: SCRAPE_MAP }, uNose, uTail },
  paint: `
    vec4 form = texture2D(uShape, vPlace), covered = texture2D(uCover, vPlace);
    vec4 coarse = texture2D(uFibres, vPlace * vec2(6.0, 9.0)), fine = texture2D(uFibres, vPlace * vec2(19.0, 31.0) + 0.3);
    vec4 crumbs = texture2D(uRelief, vPlace * vec2(19.0, 32.0) + 0.17);
    float grit = 0.5 * coarse.b + 0.5 * fine.b, tone = 0.6 * coarse.a + 0.4 * fine.a;
    bool onTop = vOut.y > 0.6 && vWorld.y > -0.4 && abs(vWorld.z) < ${glsl(RAIL.long / 2)};
    float fresh = onTop ? texture2D(uScrapes, scrapeSpot(vWorld.xz)).r : 0.0;
    fresh = smoothstep(0.06, 0.75, fresh + 0.35 * fresh * (grit - 0.5));

    // Silver where the sun has bleached the ridges, brown in the hollows between them.
    vec3 weathered = mix(vec3(0.03, 0.021, 0.015), vec3(0.2, 0.178, 0.154), smoothstep(0.22, 0.85, 0.6 * grit + 0.45 * form.b - 0.05));
    weathered *= 0.62 + 0.75 * tone;
    weathered = mix(weathered, weathered * vec3(1.25, 0.95, 0.68), smoothstep(0.45, 0.7, coarse.a));
    // A green film of algae in damp places and low on the posts.
    float algae = smoothstep(0.52, 0.72, tone + 0.18 * (1.0 - form.b)) * smoothstep(0.9, -0.2, vOut.y) + 0.6 * smoothstep(-0.8, -3.5, vWorld.y);
    weathered = mix(weathered, vec3(0.05, 0.066, 0.026) * (0.5 + grit), 0.5 * saturate(algae));
    own = mix(weathered, vec3(0.06, 0.033, 0.018) * (0.5 + 1.1 * grit), 0.8 * covered.b);
    own = mix(own, vec3(0.13, 0.036, 0.01) * (0.4 + tone), 0.85 * covered.a);
    own *= 1.0 - 0.85 * form.a;

    // Lichen: grey-green leaves, and orange crusts with darker cups.
    float grey = smoothstep(0.25, 0.5, covered.r), gold = smoothstep(0.25, 0.5, covered.g), lichen = max(grey, gold);
    own = mix(own, mix(vec3(0.06, 0.082, 0.055), vec3(0.2, 0.25, 0.175), smoothstep(0.2, 0.8, 0.5 * crumbs.b + 0.5 * form.b)), grey);
    own = mix(own, mix(vec3(0.13, 0.036, 0.004), vec3(0.4, 0.165, 0.014), smoothstep(0.15, 0.8, 0.5 * crumbs.b + 0.5 * form.b)) * (0.7 + 0.5 * tone), gold);

    // Freshly scraped wood is pale, clean and striped along the fibres.
    own = mix(own, mix(vec3(0.33, 0.2, 0.095), vec3(0.62, 0.45, 0.26), smoothstep(0.25, 0.75, fine.b)), 0.92 * fresh);

    vec2 slope = (form.rg * 2.0 - 1.0) * ${glsl(STEEPEST)} * (1.0 - 0.45 * fresh);
    slope += (1.0 - 0.6 * lichen) * (0.42 * (coarse.rg * 2.0 - 1.0) + 0.38 * (fine.rg * 2.0 - 1.0)) + 0.6 * lichen * (crumbs.rg * 2.0 - 1.0);
    open = (0.12 + 0.88 * form.b) * (0.6 + 0.4 * smoothstep(0.1, 0.55, grit)) * (1.0 - 0.6 * form.a);
    open = mix(open, max(open, 0.75), fresh);
    rough = mix(0.86, 0.95, lichen);
    film = 0.1 * (1.0 - lichen) * smoothstep(0.75, 0.3, form.b);
    dazzle = 0.35;

    // The wasp's body keeps the sky's light off the wood below her.
    if (onTop) {
      vec3 span = uTail - uNose;
      float t = saturate(dot(vWorld.xz - uNose.xz, span.xz) / max(1e-4, dot(span.xz, span.xz)));
      vec3 nearest = uNose + span * t;
      float high = max(0.02, nearest.y - vWorld.y - 0.16);
      float hidden = 1.0 / (1.0 + pow(length(nearest.xz - vWorld.xz) / (0.24 + 0.7 * high), 2.0)) / (1.0 + 5.0 * high * high);
      open *= 1.0 - 0.72 * hidden;
    }

    vec3 outward = normalize(vOut), grain = normalize(vAlong - outward * dot(vAlong, outward)), sideways = cross(outward, grain);
    // Runs the same way as the map does across the beam.
    normal = toView(outward + slope.x * sideways * -1.0 - slope.y * grain);`,
});

const wood = new THREE.Mesh(merge([rail, lower, post(1), post(-1)]), material);
wood.receiveShadow = true;
wood.renderOrder = LAYER.fence;
scene.add(wood);

/* ---------- nails ---------- */

const heads = NAILS.map(({ p, s }) => {
  const at = onRail(p, s, 0.012);
  return ball(V3(0.062, 0.026, 0.062), 12, 22, (n) => 1 + 0.05 * Math.sin(Math.atan2(n.z, n.x) * 5 + s)).translate(at.x, at.y, at.z);
});
const nails = new THREE.Mesh(
  merge(heads),
  surface({
    varyings: 'varying vec3 vSpot;',
    vertex: 'vSpot = position;',
    paint: `
      vec4 pits = texture2D(uRelief, vSpot.xz * 2.1);
      own = mix(${glslVec(light(0x4a2414))}, vec3(0.2, 0.075, 0.022), pits.a) * (0.5 + 0.8 * pits.b);
      normal = normalize(normal + 0.5 * vec3(pits.rg * 2.0 - 1.0, 0.0));
      open = 0.4 + 0.6 * pits.b;
      rough = 0.7;
      dazzle = 0.4;`,
  }),
);
nails.receiveShadow = true;
nails.renderOrder = LAYER.fence;
scene.add(nails);
