/** Shape builders for rock. */
import * as THREE from 'three';
import { TAU, V3 } from '../utils';

/** Surface from a function of two values running 0..1. If the ends of `v` meet, shading runs across the join. */
export function gridGeometry(nu: number, nv: number, at: (u: number, v: number) => readonly [number, number, number]) {
  const position = new Float32Array((nu + 1) * (nv + 1) * 3);
  const index: number[] = [];
  for (let i = 0, k = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++, k += 3) {
      position.set(at(i / nu, j / nv), k);
      if (i === nu || j === nv) continue;
      const a = i * (nv + 1) + j;
      const b = a + nv + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  shadeAcrossJoin(g, nu, nv);
  return g;
}
function shadeAcrossJoin(g: THREE.BufferGeometry, nu: number, nv: number) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const [a, b] = [V3(), V3()];
  for (let i = 0; i <= nu; i++) {
    const first = i * (nv + 1);
    const last = first + nv;
    if (a.fromBufferAttribute(p, first).distanceToSquared(b.fromBufferAttribute(p, last)) > 1e-8) continue;
    a.fromBufferAttribute(n, first).add(b.fromBufferAttribute(n, last)).normalize();
    n.setXYZ(first, a.x, a.y, a.z);
    n.setXYZ(last, a.x, a.y, a.z);
  }
}

/** A unit stone: a ball with random flat faces broken off. */
export function stoneGeometry(rnd: () => number, around: number, rings: number) {
  const faces = Array.from({ length: 13 }, () => {
    const y = rnd() * 2 - 1;
    const a = rnd() * TAU;
    const w = Math.sqrt(1 - y * y);
    return { n: V3(Math.cos(a) * w, y, Math.sin(a) * w), d: 0.66 + 0.24 * rnd() };
  });
  const p = V3();
  const g = gridGeometry(rings, around, (u, v) => {
    const polar = u * Math.PI;
    const a = v * TAU;
    p.set(Math.sin(polar) * Math.cos(a), Math.cos(polar), Math.sin(polar) * Math.sin(a));
    for (const f of faces) {
      const over = p.dot(f.n) - f.d;
      if (over > 0) p.addScaledVector(f.n, -over * 0.92);
    }
    return [p.x, p.y, p.z];
  });
  g.setAttribute('aOpen', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
  return g;
}
