/** The helmet: a ringed stalk carrying five honeycombed, bristling globes and a long rear spine. */
import * as THREE from 'three';
import { Part, aim, ball, capped, group, mesh, rod, sweep, type Profile, type Sweep } from '../geometry';
import { addHair, type Hair } from '../hair';
import { iriMat } from '../iridescence';
import { globeRelief } from '../textures';
import { GOLD, SIDES, TAU, V3, bell, lerp, makeRng } from '../utils';
import { body, shell } from './rig';

const rng = makeRng(5519);
const { rnd, rr } = rng;
const curve = (...points: THREE.Vector3[]) => new THREE.CatmullRomCurve3(points);

export const helmet = group(body, V3(0, 0.32, 0.32));
export const hub = group(helmet, V3(0, 1.24, 0.04));
export const cluster = group(hub);
export const spineArm = group(hub);

/** Bristles standing off a tube, each on a small raised socket. */
function bristles({ surface }: Sweep, part: Part, count: number, length: [number, number], hue: number): Hair[] {
  return Array.from({ length: count }, () => {
    const { point, out, tangent } = surface(rr(0.03, 0.97), rnd() * TAU);
    const dir = out.clone().addScaledVector(tangent, rr(-0.1, 0.5)).add(V3(0, 0.15, 0));
    const long = rr(...length);
    const radius = 0.0022 + 0.012 * long;
    part.add(rod(0.011, (t) => radius * 2.6 * (1 - 0.7 * t), { rings: 2, sides: 7 }), { hue: hue - 0.05, light: 0.32, relief: 0 }, aim(point.clone().addScaledVector(out, -0.003), dir));
    return { root: point, dir, length: long, radius };
  });
}

/* ---------- stalk ---------- */
{
  const radius: Profile = (t) => lerp(0.1, 0.05, t) * (1 + 0.35 * Math.exp(-t * 12)) * (1 + 0.022 * Math.sin(t * 150) * (1 - t * 0.4));
  const stalk = sweep(curve(V3(0, 0, 0), V3(0, 0.38, 0.05), V3(0, 0.82, 0.1), V3(0, 1.22, 0.04)), radius, 190, 30);
  const part = new Part({ hue: 0.2, light: 0.46, rough: 0.34 });
  part.add(stalk.geo, (p) => ({ hue: 0.12 + 0.12 * p.y, open: 0.5 + 0.5 * Math.min(1, p.y * 6) }));
  addHair(helmet, bristles(stalk, part, 230, [0.05, 0.2], 0.2), { hue: 0.26 });
  part.build(helmet, shell);
}

/* ---------- globes ---------- */
const PIT = 0.17;
const pits = Array.from({ length: 64 }, (_, i) => {
  const y = 1 - ((i + 0.5) / 64) * 2;
  const r = Math.sqrt(1 - y * y);
  return { dir: V3(Math.cos(i * GOLD) * r, y, Math.sin(i * GOLD) * r), size: PIT * rr(0.86, 1.1) };
});
/** Long bristles stand on the ridges between pits. */
const bristleRoots = Array.from({ length: 1200 }, () => rng.dir())
  .filter((d) => pits.every((p) => p.dir.angleTo(d) > p.size * 1.02))
  .slice(0, 260);
const relief = globeRelief(pits, bristleRoots);

const globeShape = (() => {
  const g = new THREE.SphereGeometry(1, 84, 58);
  const { position, uv } = g.attributes;
  const p = V3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).multiplyScalar(1 + relief.height(uv.getX(i), uv.getY(i)));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  return g;
})();

interface Globe {
  group: THREE.Group;
  base: THREE.Vector3;
  phase: number;
  spin: number;
}
export const globes: Globe[] = [];

function addGlobe(parent: THREE.Object3D, base: THREE.Vector3, r: number, hue: number) {
  const g = group(parent, base);
  mesh(globeShape, iriMat({ ball: relief.texture, hue, light: 0.5, rough: 0.27, metal: 0.66, coat: 1.2 }), g).scale.setScalar(r);
  const long: Hair[] = bristleRoots.map((d) => ({
    root: d.clone().multiplyScalar(r * 1.005),
    dir: d.clone().addScaledVector(rng.dir(), 0.3),
    length: r * rr(0.6, 1.55),
    radius: 0.0042,
  }));
  const down: Hair[] = Array.from({ length: 620 }, () => {
    const d = rng.dir();
    return { root: d.clone().multiplyScalar(r * 0.95), dir: d.clone().addScaledVector(rng.dir(), 0.6), length: r * rr(0.12, 0.34), radius: 0.0016 };
  });
  addHair(g, [...long, ...down], { hue: hue + 0.04, light: 0.62, sat: 0.6, curl: 0.16 });
  globes.push({ group: g, base, phase: rnd() * TAU, spin: rr(-0.15, 0.15) });
}

{
  const arms = new Part({ hue: 0.2, light: 0.42 });
  [
    { at: V3(0, 0.26, 0.28), r: 0.26, hue: 0 },
    { at: V3(0, 0.3, -0.26), r: 0.28, hue: 0.12 },
    { at: V3(-0.3, 0.08, 0), r: 0.24, hue: 0.3 },
    { at: V3(0.3, 0.08, 0), r: 0.24, hue: 0.42 },
  ].forEach(({ at, r, hue }) => {
    const path = curve(V3(), at.clone().multiplyScalar(0.45).add(V3(0, 0.05, 0)), at.clone().multiplyScalar(0.7));
    arms.add(sweep(path, (t) => lerp(0.05, 0.036, t) * (1 + 0.06 * Math.sin(t * 40)), 40, 18).geo);
    addGlobe(cluster, at, r, hue);
  });
  arms.build(cluster, shell);
  new Part({ hue: 0.2, light: 0.46 }).add(ball(0.085)).build(hub, shell);
}

/* ---------- rear spine ---------- */
{
  const part = new Part({ hue: 0.62, light: 0.46, rough: 0.32 });
  const swelling = (t: number) => 0.3 * bell(t - 0.18, 0.063);
  const main = sweep(
    curve(V3(0, 0.04, -0.08), V3(0, 0.16, -0.75), V3(0, 0.06, -1.55), V3(0, -0.2, -2.4), V3(0, -0.55, -3.15)),
    capped((t) => lerp(0.065, 0.006, t ** 0.9) * (1 + swelling(t)) * (1 + 0.03 * Math.sin(t * 260) * (1 - t)), 0.01),
    320,
    22,
  );
  part.add(main.geo, (p) => ({ hue: 0.62 - 0.07 * p.z }));
  const hairs = bristles(main, part, 420, [0.06, 0.3], 0.62);
  SIDES.forEach((s) => {
    const thorn = sweep(curve(V3(0, 0.12, -0.6), V3(s * 0.18, 0.1, -0.95), V3(s * 0.32, 0, -1.25)), (t) => lerp(0.03, 0.002, t), 60, 14);
    part.add(thorn.geo, (p) => ({ hue: 0.62 - 0.07 * p.z }));
    hairs.push(...bristles(thorn, part, 60, [0.04, 0.12], 0.62));
  });
  part.build(spineArm, shell);
  addHair(spineArm, hairs, { hue: 0.3 });
  addGlobe(spineArm, V3(0, 0.16, -0.62), 0.26, 0.76);
}
