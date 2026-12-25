/** A clump of marine snow: clear mucus stuffed with whatever has stuck to it on the way down. */
import * as THREE from 'three';
import { Order, addBody, embody } from '../bodies';
import { ball, flesh, grid, merge, place, shell, sweep, taper, thread, turn } from '../geometry';
import { Lace } from '../lace';
import { gel } from '../materials';
import { TAU, V3, around, makeRng, times } from '../utils';

const rng = makeRng(9901);
const { rnd, rr, dir, pick } = rng;
export const RADIUS = 1.05;

/** Distance from the middle to the surface along a direction. */
export const surfaceAt = ({ x, y, z }: THREE.Vector3) =>
  RADIUS * (1 + 0.14 * Math.sin(x * 4 + y * 3) + 0.08 * Math.sin(z * 7 + x * 5) + 0.05 * Math.sin(y * 11));

export const snowball = addBody();

/* ---------- mucus ---------- */

const skin = ball(V3(1, 1, 1), { rings: 64, sides: 96 }, surfaceAt);
[true, false].forEach((inner) => {
  const mesh = new THREE.Mesh(skin, gel({ colour: new THREE.Color(0.5, 0.68, 0.6), middle: 0.1, edge: 0.5, grain: 0.42, inner }));
  mesh.renderOrder = inner ? Order.farWall : Order.nearWall;
  snowball.add(mesh);
});

/* ---------- what is stuck in it ---------- */

const tone = (h: number, s: number, l: number) => new THREE.Color().setHSL(h, s, l).convertSRGBToLinear();
const earthy = () => tone(rr(0.05, 0.14), rr(0.2, 0.5), rr(0.25, 0.6));
/** Somewhere inside, at a fraction of the way to the surface. */
const inside = (from: number, to: number) => {
  const d = dir();
  return d.multiplyScalar(surfaceAt(d) * rr(from, to));
};
const anyTurn = () => turn(rr(0, 3), rr(0, 6), rr(0, 3));
const lumpy = (amount: number, phase: number) => (n: THREE.Vector3) =>
  1 + amount * (Math.sin(n.x * 5 + phase) * Math.sin(n.y * 6 - phase) + 0.6 * Math.sin(n.z * 9 + phase * 2));

const crumb = () => {
  const lump = ball(V3(1, rr(0.5, 1), rr(0.6, 1.3)), { rings: 7, sides: 10 }, lumpy(0.2, rnd() * TAU));
  return flesh(lump, earthy()).applyMatrix4(place(inside(0.25, 0.95), anyTurn(), rr(0.015, 0.05)));
};
/** Droppings of tiny animals: neat, dark rods. */
const pellet = () => {
  const rod = ball(V3(0.045, 0.14, 0.045), { rings: 10, sides: 10 }, lumpy(0.06, rnd() * TAU));
  return flesh(rod, tone(rr(0.06, 0.1), 0.45, rr(0.16, 0.26))).applyMatrix4(place(inside(0.3, 0.85), anyTurn(), rr(0.7, 1.2)));
};
/** Thin, curled scrap of skin or leaf. */
const flake = () => {
  const [curl, w, h] = [rr(1, 3), rr(0.06, 0.16), rr(0.05, 0.12)];
  const sheet = grid(6, 5, (u, v) => V3((u - 0.5) * w, 0.03 * Math.sin((u + v) * curl * 2), (v - 0.5) * h * (1 - 0.5 * (2 * u - 1) ** 2)));
  // Drawn from both sides by adding the reverse.
  const reverse = sheet.clone();
  reverse.setIndex(Array.from(sheet.index!.array).reverse());
  reverse.computeVertexNormals();
  const colour = pick([earthy(), tone(rr(0.2, 0.3), 0.4, 0.4), tone(0.12, 0.25, 0.55)]);
  return flesh(merge([sheet, reverse]), colour).applyMatrix4(place(inside(0.4, 0.98), anyTurn()));
};
const fibre = () =>
  flesh(thread(inside(0.2, 0.9), 3, 0.25, rr(0.004, 0.009), rng), pick([earthy(), tone(0.1, 0.3, 0.65), tone(0.33, 0.25, 0.5)]));
/** Coccolith: a chalk plate shaped like a cartwheel, shed by another kind of plankton. */
const cartwheel = () => {
  const r = 0.05;
  const rim = sweep(times(13, (i) => around((i / 12) * TAU, r)), () => 0.009, { rings: 20, sides: 5 });
  const spokes = times(9, (k) => {
    const angle = (k / 9) * TAU;
    return sweep([V3(), around(angle, r * 0.5, 0.006), around(angle, r)], taper(0.004, 0.006), { rings: 3, sides: 4 });
  });
  return flesh(merge([rim, ...spokes]), tone(0.13, 0.2, 0.68)).applyMatrix4(place(inside(0.55, 1), anyTurn(), rr(0.7, 1.3)));
};
/** Mucus drawn out into a trailing wisp. */
const wisp = () => {
  const d = dir();
  const start = d.clone().multiplyScalar(surfaceAt(d) * 0.97);
  const points = times(5, (i) => {
    const waver = V3(rr(-0.08, 0.08), -0.02 * i * i, rr(-0.08, 0.08)).multiplyScalar(i ? 1 : 0);
    return start.clone().addScaledVector(d, i * 0.09).add(waver);
  });
  return flesh(sweep(points, taper(0.011, 0.002), { rings: 14, sides: 5 }), tone(0.42, 0.2, 0.62));
};
/** A broken piece of shell. */
const shard = () => {
  const [w, h, bend] = [rr(0.1, 0.24), rr(0.08, 0.2), rr(0.02, 0.06)];
  const [u0, v0] = [rnd(), rnd()];
  const tile = 0.5;
  const g = grid(8, 8, (u, v) => {
    const jag = 1 + 0.16 * Math.sin(u * 19 + v0 * 9) * Math.sin(v * 23 + u0 * 9);
    return V3((u - 0.5) * w * jag, bend * (1 - (2 * u - 1) ** 2), (v - 0.5) * h * jag);
  }, { uv: (u, v) => [u0 + (u * w) / tile, v0 + (v * h) / (tile * 0.866)] });
  return shell(g, Lace.Comb, { hue: rnd(), solid: 0.25 }).applyMatrix4(place(inside(0.5, 0.97), anyTurn()));
};

embody(
  {
    shell: merge(times(46, shard)),
    flesh: merge([
      ...times(330, crumb),
      ...times(26, pellet),
      ...times(90, flake),
      ...times(130, fibre),
      ...times(44, cartwheel),
      ...times(40, wisp),
    ]),
  },
  snowball,
);

/* ---------- movement ---------- */

const HOME = V3(-5.6, -1.6, 3.2);
const SPIN = { x: 0.05, y: 0.08, z: 0.03 };

export function updateSnowball(dt: number, t: number) {
  snowball.position.set(0.4 * Math.sin(t * 0.07), 0.3 * Math.sin(t * 0.11), 0.4 * Math.cos(t * 0.06)).add(HOME);
  snowball.rotation.x += SPIN.x * dt;
  snowball.rotation.y += SPIN.y * dt;
  snowball.rotation.z += SPIN.z * dt;
}
