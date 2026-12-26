/**
 * SLIME MOULD
 * A yellow Physarum, grown at load the way the real one grows: thousands of crumbs of slime wander about, each
 * steering towards the trail the others leave, until the trails draw together into a network of veins.
 */
import * as THREE from 'three';
import { LAYER } from '../scene';
import { surface } from '../surface';
import { tiling } from '../textures';
import { TAU, clamp, makeRng, ramp } from '../utils';
import { uScroll } from '../world';
import { pieceAt } from './pieces';
import { onLog, outwards } from './shape';
import { RADIUS, SLIME, along, type Site } from './sites';

const { rnd, rr } = makeRng(2718);

/* ---------- growing ---------- */

const SIZE = 256;
const CRUMBS = 6500;
const STEPS = 70;
/** How far ahead a crumb can smell, in texels. */
const REACH = 5;

function grow() {
  let trail = new Float32Array(SIZE * SIZE);
  let next = new Float32Array(SIZE * SIZE);
  const crumbs = Array.from({ length: CRUMBS }, () => {
    const [a, d] = [rnd() * TAU, rnd() * SIZE * 0.4];
    return { x: SIZE / 2 + Math.cos(a) * d, y: SIZE / 2 + Math.sin(a) * d, way: a };
  });
  const smell = (x: number, y: number, way: number) => {
    const [i, j] = [(x + Math.cos(way) * REACH) | 0, (y + Math.sin(way) * REACH) | 0];
    return i < 0 || j < 0 || i >= SIZE || j >= SIZE ? -1 : trail[j * SIZE + i];
  };
  for (let step = 0; step < STEPS; step++) {
    for (const c of crumbs) {
      const [left, ahead, right] = [smell(c.x, c.y, c.way - 0.6), smell(c.x, c.y, c.way), smell(c.x, c.y, c.way + 0.6)];
      if (ahead < left || ahead < right) c.way += left > right ? -0.5 : 0.5;
      c.x += Math.cos(c.way);
      c.y += Math.sin(c.way);
      if (Math.hypot(c.x - SIZE / 2, c.y - SIZE / 2) > SIZE * 0.45) c.way = Math.atan2(SIZE / 2 - c.y, SIZE / 2 - c.x) + rr(-1, 1);
      trail[(c.y | 0) * SIZE + (c.x | 0)] += 0.6;
    }
    // Trails spread a little and fade.
    for (let j = 1; j < SIZE - 1; j++)
      for (let i = 1; i < SIZE - 1; i++) {
        const k = j * SIZE + i;
        const sum = trail[k] * 4 + trail[k - 1] + trail[k + 1] + trail[k - SIZE] + trail[k + SIZE];
        next[k] = (sum / 8) * 0.9;
      }
    [trail, next] = [next, trail];
  }
  return trail;
}

/** Red and green: slope. Blue: thickness. Alpha: a blurred copy, for the thin film between the veins. */
function veins() {
  const trail = grow().map((x) => 1 - Math.exp(-0.55 * x));
  const at = (i: number, j: number) => trail[clamp(j, 0, SIZE - 1) * SIZE + clamp(i, 0, SIZE - 1)];
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let j = 0, i = 0; j < SIZE; j++)
    for (let k = 0; k < SIZE; k++, i += 4) {
      let wide = 0;
      for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [-3, 3], [3, -3], [-3, -3]]) wide += at(k + dx, j + dy) / 8;
      data.set([127.5 + 127.5 * clamp(at(k + 1, j) - at(k - 1, j), -1, 1), 127.5 + 127.5 * clamp(at(k, j + 1) - at(k, j - 1), -1, 1), 255 * at(k, j), 255 * wide], i);
    }
  return tiling(data, SIZE, SIZE);
}
const VEINS = veins();

/* ---------- patches ---------- */

const GRID = 60;
const EATEN = 48;
const MOUTHFUL = 0.13;

/** One patch, laid over the bark. It keeps a small map of what has been eaten. */
class Patch {
  private readonly eaten = new Uint8Array(EATEN * EATEN * 4);
  private readonly map = new THREE.DataTexture(this.eaten, EATEN, EATEN, THREE.RGBAFormat);
  private touched = false;

  constructor(readonly site: Site) {
    this.map.magFilter = this.map.minFilter = THREE.LinearFilter;
    const piece = pieceAt(site.s);
    const mesh = new THREE.Mesh(this.sheet(piece.start), this.material());
    mesh.renderOrder = LAYER.slime;
    mesh.receiveShadow = true;
    piece.group.add(mesh);
  }

  private sheet(start: number) {
    const { size, s, turn } = this.site;
    const g = new THREE.PlaneGeometry(1, 1, GRID, GRID);
    const { position, normal } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      const [x, y] = [position.getX(i), position.getY(i)];
      const spot = turn + (x * size) / RADIUS;
      // Laid towards the tail, so that it faces outwards.
      onLog(spot, s - y * size, 0.013, start).toArray(position.array as Float32Array, i * 3);
      outwards(spot).toArray(normal.array as Float32Array, i * 3);
    }
    return g;
  }

  private material() {
    const spin = rnd() * TAU;
    return surface(
      {
        varyings: 'varying vec2 vSpot; varying vec3 vAcross;',
        vertex: 'vSpot = uv - 0.5; vAcross = normalize(normalMatrix * vec3(normal.y, -normal.x, 0.0));',
        head: 'uniform sampler2D uVeins, uEaten; uniform vec2 uSpin;',
        uniforms: { uVeins: { value: VEINS }, uEaten: { value: this.map }, uSpin: { value: new THREE.Vector2(Math.cos(spin), Math.sin(spin)) } },
        paint: `
          vec4 vein = texture2D(uVeins, mat2(uSpin.x, uSpin.y, -uSpin.y, uSpin.x) * vSpot + 0.5);
          vec2 way = mat2(uSpin.x, -uSpin.y, uSpin.y, uSpin.x) * (vein.rg * 2.0 - 1.0);
          float eaten = texture2D(uEaten, vSpot + 0.5).r, far = length(vSpot);
          // The slime streams outwards for a while, then back, about once in twenty seconds.
          float tide = 0.5 + 0.5 * sin(far * 38.0 - 9.0 * sin(uTime * 0.31) + 3.0 * vein.a);
          float thick = vein.b * (0.85 + 0.25 * tide) * smoothstep(0.5, 0.4, far) * (1.0 - eaten);
          cover = smoothstep(0.14, 0.42, thick) + 0.3 * smoothstep(0.1, 0.5, vein.a) * smoothstep(0.48, 0.3, far) * (1.0 - eaten);
          if (cover < 0.02) discard;
          normal = normalize(normal - 2.4 * (way.x * vAcross + way.y * toView(vec3(0.0, 0.0, -1.0))));
          own = mix(vec3(0.16, 0.07, 0.004), vec3(0.42, 0.24, 0.01), smoothstep(0.15, 0.85, thick)) * (0.75 + 0.4 * tide);
          glow = own * 0.03;
          open = 0.6 + 0.4 * thick;
          through = 0.5;
          // The thin film between the veins has nothing thick enough to shine.
          float body = smoothstep(0.2, 0.7, thick);
          film = 0.3 * body;
          dazzle = 0.4 * body;
          rough = 0.3;`,
      },
      { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 },
    );
  }

  /** Fraction of the patch from its middle to a point, across and along. */
  private at(x: number, s: number) {
    const { size, turn } = this.site;
    return { u: (Math.asin(clamp(x / RADIUS, -1, 1)) - turn) * (RADIUS / size) + 0.5, v: 0.5 - along(this.site.s, s) / size };
  }

  bite(x: number, s: number, dt: number) {
    const { u, v } = this.at(x, s);
    const r = MOUTHFUL / this.site.size;
    for (let j = 0, i = 0; j < EATEN; j++)
      for (let k = 0; k < EATEN; k++, i += 4) {
        const near = ramp(r, r * 0.4, Math.hypot((k + 0.5) / EATEN - u, (j + 0.5) / EATEN - v));
        if (near > 0) this.eaten[i] = Math.min(255, this.eaten[i] + Math.ceil(near * dt * 420));
      }
    this.map.needsUpdate = this.touched = true;
  }

  /** Grows back once it is out of sight. */
  regrow() {
    if (!this.touched || Math.abs(along(uScroll.value, this.site.s)) < 12) return;
    this.eaten.fill(0);
    this.map.needsUpdate = true;
    this.touched = false;
  }
}
const patches = SLIME.map((site) => new Patch(site));

/** Slime whose near edge is just ahead of the mouth and has not been tasted yet, if any. */
let lastMeal: Patch | null = null;
export function mealAt(s: number) {
  const patch = patches.find((p) => p !== lastMeal && Math.abs(along(s, p.site.s) - 0.18 * p.site.size) < 0.08);
  if (patch) lastMeal = patch;
  return patch !== undefined;
}
export const eat = (mouth: THREE.Vector3, dt: number) => lastMeal?.bite(mouth.x, mouth.z + uScroll.value, dt);
export const regrow = () => patches.forEach((patch) => patch.regrow());
