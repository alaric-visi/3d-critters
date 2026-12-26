/** Glowing Mycena with gills and see-through caps, and banded bracket fungi on the flanks of the log. */
import * as THREE from 'three';
import { merge, paint, sweep, wrapped } from '../geometry';
import { fbm } from '../noise';
import { surface } from '../surface';
import { TAU, UP, V3, bell, lerp, makeRng, ramp } from '../utils';
import { onPieceMoved, pieceAt } from './pieces';
import { onLog, outwards } from './shape';
import { BRACKETS, MYCENA, type Site } from './sites';

const { rnd, rr } = makeRng(7411);

/** Which part of the mushroom each point is on, how far along it, and a number of the mushroom's own. */
const label = (g: THREE.BufferGeometry, value: (p: THREE.Vector3) => readonly [part: number, t: number, own: number]) => paint(g, 'aPart', 3, value);

/* ---------- Mycena ---------- */

const RIBS = 22;
/** A bell-shaped cap: over the top, round the rim, and back up inside, where it is folded into gills. */
function cap(r: number, tall: number) {
  return wrapped(RIBS * 4, 18, (u, v) => {
    const a = u * TAU;
    const above = v < 0.6;
    const t = above ? v / 0.6 : (1 - v) / 0.4;
    const out = Math.sin(t * Math.PI * 0.5) ** 0.85 * (1 + 0.07 * ramp(0.85, 1, t));
    const rib = Math.cos(a * RIBS);
    const nipple = 0.12 * bell(t, 0.16);
    const y = tall * (Math.cos(t * Math.PI * 0.5) + nipple) + (above ? 0.012 * rib * r * t : -0.05 * r - r * 0.22 * t * (1 - t) * (1 + rib));
    const wide = r * out * (above ? 1 + 0.018 * rib * t : 0.96);
    return V3(-Math.cos(a) * wide, y, Math.sin(a) * wide);
  });
}

function mushroom(size: number) {
  const tall = rr(0.24, 0.62) * size;
  const r = rr(0.05, 0.088) * size * lerp(0.75, 1.1, tall / size);
  const lean = V3(rr(-0.2, 0.2), 0, rr(-0.2, 0.2)).multiplyScalar(tall);
  const [foot, middle, top] = [V3(0, -0.03, 0), lean.clone().multiplyScalar(0.85).setY(tall * 0.5), lean.clone().setY(tall)];
  const own = rnd();
  const stem = sweep([foot, middle, top], (t) => size * (0.0085 + 0.005 * (1 - t) ** 3), 14, 8);
  const tilt = new THREE.Quaternion().setFromUnitVectors(UP, top.clone().sub(middle).normalize());
  const hat = cap(r, r * rr(0.85, 1.25));
  label(hat, (p) => [p.y < r * 0.02 ? 2 : 1, Math.min(1, Math.hypot(p.x, p.z) / r), own]);
  hat.applyMatrix4(new THREE.Matrix4().compose(top, tilt, V3(1, 1, 1)));
  return merge([label(stem, (p) => [0, Math.max(0, p.y / tall), own]), hat]);
}

function troop({ size }: Site) {
  const count = 5 + Math.floor(rnd() * 5);
  return merge(
    Array.from({ length: count }, (_, i) => {
      const [a, d] = [i * 2.4 + rr(-0.4, 0.4), 0.075 * size * Math.sqrt(i + 0.3)];
      return mushroom(size).translate(Math.cos(a) * d, 0, Math.sin(a) * d);
    }),
  );
}

const PART = { varyings: 'varying vec3 vPart, vAt;', vertexHead: 'attribute vec3 aPart;', vertex: 'vPart = aPart; vAt = position;' };
const mycena = surface({
  ...PART,
  paint: `
    float beat = 0.88 + 0.12 * sin(uTime * (0.7 + 0.5 * vPart.z) + vPart.z * 40.0);
    if (vPart.x < 0.5) {
      own = mix(vec3(0.02, 0.03, 0.014), vec3(0.05, 0.1, 0.045), vPart.y);
      glow = vec3(0.004, 0.1, 0.024) * (0.2 + 0.8 * vPart.y * vPart.y) * beat;
      through = 0.5;
    } else {
      // Gills show through the cap as fine lines, and glow brightest near its rim.
      float under = step(1.5, vPart.x), rim = vPart.y;
      own = mix(vec3(0.05, 0.085, 0.03), vec3(0.07, 0.14, 0.06), rim);
      glow = vec3(0.012, 0.42, 0.1) * (0.12 + 0.75 * rim * rim + 0.5 * under) * beat * (0.65 + 0.5 * pow(1.0 - facing, 1.5));
      through = 0.6;
    }
    film = 0.7;
    rough = 0.42;`,
});

/* ---------- brackets ---------- */

const ripple = fbm(7, 5, 3, 83);
/** A fan-shaped shelf: a wavy, ringed top that thins to a pale lip, over a flat pored underside. */
function shelf(r: number, own: number) {
  const g = wrapped(46, 32, (loop, over) => {
    const above = loop < 0.6;
    const t = above ? loop / 0.6 : (1 - loop) / 0.4;
    const a = lerp(Math.PI * 0.52, -Math.PI * 0.52, over);
    const wave = 1 + 0.13 * (ripple(over * 0.8 + own, 0.3) - 0.5) * 2;
    const reach = r * t * wave * (0.72 + 0.28 * Math.cos(a));
    const thick = r * 0.15 * Math.sqrt(Math.max(0, 1 - t ** 3)) * Math.min(1, 4 * over * (1 - over) + 0.15);
    const rings = 0.016 * r * Math.sin(t * 26 + 3 * ripple(over, own)) * t;
    const y = above ? thick + rings - 0.12 * r * t * t : -thick * 0.7 - 0.12 * r * t * t;
    return V3(Math.sin(a) * reach, y + 0.05 * r * Math.sin(over * 9 + own * 20) * t, Math.cos(a) * reach);
  });
  return label(g, (p) => [p.y > -0.12 * r * (Math.hypot(p.x, p.z) / r) ** 2 ? 1 : 0, Math.hypot(p.x, p.z) / r, own]);
}
/** Three or four shelves, one above another. */
const tier = ({ size }: Site) =>
  merge(
    Array.from({ length: 3 + Math.floor(rnd() * 2) }, (_, k) =>
      shelf(rr(0.24, 0.42) * size, rnd())
        .rotateX(0.1)
        .rotateY(rr(-0.25, 0.25))
        .translate(rr(-0.18, 0.18) * size, -k * rr(0.15, 0.2) * size, -0.03),
    ),
  );
const bracket = surface({
  ...PART,
  paint: `
    vec4 grain = texture2D(uRelief, vAt.xz * 1.6 + vPart.z);
    float bands = 0.5 + 0.5 * sin(vPart.y * 34.0 + 5.0 * grain.a + 9.0 * vPart.z), lip = smoothstep(0.8, 0.95, vPart.y + 0.1 * (grain.a - 0.5));
    vec3 top = mix(vec3(0.075, 0.028, 0.012), vec3(0.27, 0.12, 0.04), bands) * (0.6 + 0.8 * grain.a);
    top = mix(top, vec3(0.1, 0.12, 0.05), 0.5 * smoothstep(0.5, 0.0, vPart.y));
    own = mix(vec3(0.2, 0.14, 0.085) * (0.6 + 0.5 * grain.b), mix(top, vec3(0.55, 0.42, 0.26), lip), vPart.x);
    open = 0.45 + 0.55 * vPart.x * smoothstep(0.0, 0.35, vPart.y);
    rough = 0.8 - 0.3 * bands;
    film = 0.2;
    through = 0.25 * lip;`,
});

/* ---------- placing ---------- */

/** Shadows only fall near the beetle. */
const SHADOWS_WITHIN = 1.5;
const ahead = V3(0, 0, 1);
const facing = new THREE.Matrix4();
function grow(site: Site, geometry: THREE.BufferGeometry, material: THREE.Material, basis: THREE.Matrix4, lift: number) {
  const piece = pieceAt(site.s);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.quaternion.setFromRotationMatrix(basis);
  mesh.position.copy(onLog(site.turn, site.s, lift, piece.start));
  mesh.receiveShadow = true;
  piece.group.add(mesh);
  onPieceMoved((moved, distance) => {
    if (moved === piece) mesh.castShadow = distance < SHADOWS_WITHIN;
  });
}
for (const site of MYCENA) {
  // Mushrooms grow up more than out.
  const up = outwards(site.turn).lerp(UP, 0.65).normalize();
  const side = up.clone().cross(ahead);
  grow(site, troop(site), mycena, facing.makeBasis(side.normalize(), up, side.clone().cross(up)), -0.01);
}
for (const site of BRACKETS) {
  const out = V3(Math.sign(site.turn), 0, 0);
  grow(site, tier(site), bracket, facing.makeBasis(UP.clone().cross(out), UP, out), -0.02);
}
