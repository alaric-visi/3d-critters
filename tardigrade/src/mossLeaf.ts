/**
 * THE MOSS LEAF  (a single leaf blade seen at ~400×; it scrolls under the walking tardigrade)
 * one texture tile = 10 units across × 20 units along; the costa (midrib) runs at x = -2.2
 */
import * as THREE from 'three';
import { rr, rnd, TAU, lerp, DS } from './utils';
import { ANISO, scene } from './scene';
import { U_TIME } from './iridescence';
import { bumpOf, gridGeo } from './helpers';

export const LW = 10,
  LL = 20,
  TW = 1024,
  TH = 2048,
  PXU = TW / LW;
const COSTA = -2.2;
export function S(x: number) {
  return -0.032 * x * x + 0.13 * Math.exp(-(((x - COSTA) / 0.32) ** 2));
} // leaf surface height
const leafC = document.createElement('canvas');
leafC.width = TW;
leafC.height = TH;
const lg = leafC.getContext('2d')!;
/** One plant cell of the leaf texture, in texture pixels. */
export interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
  costa: boolean;
  /** Chloroplasts: relative u, v, radius and angle. */
  chl: [number, number, number, number][];
  /** 0 = full, 1 = emptied by feeding. */
  drain: number;
  /** Scroll position at which the cell was pierced. */
  s0: number;
}
export const cells: Cell[] = [];
(function buildCells() {
  let x = 0;
  while (x < TW) {
    const inCosta = Math.abs(x / PXU - LW / 2 - COSTA) < 0.38,
      w = inCosta ? rr(11, 14) : rr(26, 34),
      h = inCosta ? rr(130, 170) : rr(62, 84);
    let y = -rnd() * h;
    while (y < TH) {
      const hh = h * rr(0.85, 1.15);
      const c: Cell = { x, y, w, h: hh, costa: inCosta, chl: [], drain: 0, s0: 0 };
      const n = inCosta ? 4 : Math.round(rr(9, 15));
      for (let k = 0; k < n; k++) c.chl.push([rr(0.2, 0.8), rr(0.12, 0.88), rr(3.2, 5.2), rr(0, TAU)]);
      cells.push(c);
      y += hh;
    }
    x += w;
  }
})();
export function drawCell(c: Cell) {
  const g = lg,
    d = c.drain,
    x = c.x + 2,
    y = c.y + 2,
    w = c.w - 4,
    h = c.h - 4;
  g.save();
  g.beginPath();
  g.rect(c.x, c.y, c.w, c.h);
  g.clip();
  g.fillStyle = c.costa ? '#1e3410' : '#26401a';
  g.fillRect(c.x, c.y, c.w, c.h); // cell walls
  const r = Math.min(w, h) * 0.3;
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
  const gr = g.createLinearGradient(x, y, x + w, y + h);
  gr.addColorStop(0, `rgb(${lerp(92, 200, d) | 0},${lerp(162, 206, d) | 0},${lerp(70, 160, d) | 0})`);
  gr.addColorStop(1, `rgb(${lerp(62, 170, d) | 0},${lerp(122, 184, d) | 0},${lerp(44, 136, d) | 0})`);
  g.fillStyle = gr;
  g.fill();
  // chloroplasts pressed against the cell wall, fading as the cell is emptied
  for (const [u, v, rad, a] of c.chl) {
    const cx = x + u * w,
      cy = y + v * h,
      k = 1 - d;
    if (k <= 0.02) continue;
    g.fillStyle = `rgba(30,110,26,${0.9 * k})`;
    g.beginPath();
    g.ellipse(cx, cy, rad * 1.15, rad * 0.8, a, 0, TAU);
    g.fill();
    g.fillStyle = `rgba(110,210,70,${0.8 * k})`;
    g.beginPath();
    g.ellipse(cx - rad * 0.2, cy - rad * 0.15, rad * 0.6, rad * 0.4, a, 0, TAU);
    g.fill();
  }
  if (d > 0.05) {
    g.fillStyle = `rgba(40,30,20,${0.7 * Math.min(1, d * 3)})`;
    g.beginPath();
    g.arc(x + w * 0.5, y + h * 0.45, 2.5, 0, TAU);
    g.fill();
  } // the stylet puncture
  g.restore();
}
function drawLeaf() {
  lg.clearRect(0, 0, TW, TH);
  cells.forEach(drawCell);
  // serrated margins: transparent outside the teeth
  [0, 1].forEach((side) => {
    lg.save();
    lg.globalCompositeOperation = 'destination-out';
    lg.beginPath();
    const x0 = side ? TW : 0,
      dir = side ? -1 : 1;
    lg.moveTo(x0, 0);
    for (let y = 0; y <= TH; y += 26) {
      lg.lineTo(x0 + dir * (10 + rnd() * 4), y);
      lg.lineTo(x0 + dir * 2, y + 13);
    }
    lg.lineTo(x0, TH);
    lg.closePath();
    lg.fill();
    lg.restore();
  });
}
drawLeaf();
export const leafT = new THREE.CanvasTexture(leafC);
leafT.encoding = THREE.sRGBEncoding;
leafT.anisotropy = ANISO;
leafT.wrapT = THREE.RepeatWrapping;
export const leafB = bumpOf(leafC);
leafB.wrapT = THREE.RepeatWrapping;
export const U_SCROLL = { value: 0 },
  U_WET = { value: 1 };
export const leafMat = new THREE.MeshStandardMaterial({
  map: leafT,
  bumpMap: leafB,
  bumpScale: 0.025,
  roughness: 0.25,
  metalness: 0,
  emissive: 0xffffff,
  emissiveMap: leafT,
  emissiveIntensity: 0.2,
  alphaTest: 0.5,
  side: DS,
});
leafMat.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = U_TIME;
  sh.uniforms.uScroll = U_SCROLL;
  sh.uniforms.uWet = U_WET;
  sh.vertexShader =
    'varying vec3 vW;\n' +
    sh.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n vW=(modelMatrix*vec4(transformed,1.)).xyz;',
    );
  sh.fragmentShader =
    'uniform float uTime; uniform float uScroll; uniform float uWet; varying vec3 vW;\n' +
    sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
  { vec2 p=vec2(vW.x, vW.z+uScroll)*1.7; float c=0.;
    for(int i=0;i<3;i++){ float fi=float(i); vec2 q=p*(1.+fi*.6)+vec2(sin(uTime*.4+fi*2.1),cos(uTime*.33+fi*1.3))*1.5;
      c+=pow(abs(sin(q.x+sin(q.y*1.3+uTime*.7))*sin(q.y+sin(q.x*1.1-uTime*.6))),6.); }
    totalEmissiveRadiance += vec3(.55,.9,1.)*c*.16*uWet; }`,
    );
};
const leafGeo = gridGeo(120, 200, (u, v) => {
  const x = (u - 0.5) * LW,
    z = (v - 0.5) * 26;
  return [x, S(x), z];
});
{
  const uv = leafGeo.attributes.uv,
    p = leafGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + LW / 2) / LW, p.getZ(i) / LL);
}
const leaf = new THREE.Mesh(leafGeo, leafMat);
leaf.receiveShadow = true;
scene.add(leaf);
// out-of-focus leaves deeper in the moss cushion
[
  [-6, -3.2, -4, 0.5, 0.25],
  [7, -4, 2, -0.4, 0.2],
  [0, -5.5, -9, 0.1, 0.15],
].forEach(([x, y, z, ry, br]) => {
  const m = new THREE.MeshBasicMaterial({
    map: leafT,
    color: new THREE.Color(br, br * 1.3, br),
    alphaTest: 0.5,
    side: DS,
  });
  const g = gridGeo(20, 30, (u, v) => {
    const xx = (u - 0.5) * LW,
      zz = (v - 0.5) * 22;
    return [xx, S(xx), zz];
  });
  const l = new THREE.Mesh(g, m);
  l.position.set(x, y, z);
  l.rotation.set(rr(-0.2, 0.2), ry, rr(-0.3, 0.3));
  scene.add(l);
});
