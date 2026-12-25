/**
 * PATTERN TEXTURES  (dark bands vs bright bands = two contrasting film hues)
 */
import * as THREE from 'three';
import { rr, rnd } from './utils';
import { makeCanvas, D, dataTex } from './helpers';

// gaster tergite: dark front, bright rear band, dark median notch and paired dots
const tergC = makeCanvas(256, 128, (g, W, H) => {
  g.fillStyle = D(0.2, 0.0, 1);
  g.fillRect(0, 0, W, H);
  g.fillStyle = D(0.88, 0.42, 1);
  g.fillRect(0, H * 0.42, W, H * 0.58);
  g.fillStyle = D(0.2, 0.0, 1);
  g.beginPath();
  g.moveTo(W * 0.43, H * 0.42);
  g.lineTo(W * 0.57, H * 0.42);
  g.lineTo(W * 0.5, H * 0.8);
  g.closePath();
  g.fill();
  [0.33, 0.67].forEach((u) => {
    g.beginPath();
    g.ellipse(u * W, H * 0.66, W * 0.035, H * 0.1, 0, 0, 7);
    g.fill();
  });
  g.fillStyle = D(0.6, 0.42, 1);
  g.fillRect(0, H * 0.96, W, H * 0.04);
  g.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 2500; i++) {
    const v = Math.round(rr(195, 255));
    g.fillStyle = `rgb(${v},255,255)`;
    g.fillRect(rnd() * W, rnd() * H, 2, 2);
  }
});
export const tergT = dataTex(tergC);
const sternC = makeCanvas(128, 64, (g, W, H) => {
  g.fillStyle = D(0.3, 0.0, 1);
  g.fillRect(0, 0, W, H);
  g.fillStyle = D(0.8, 0.42, 1);
  g.fillRect(0, H * 0.55, W, H * 0.45);
});
export const sternT = dataTex(sternC);
// face: bright clypeus with a dark anchor mark
const faceC = makeCanvas(256, 256, (g, W, H) => {
  g.fillStyle = D(0.9, 0.42, 1);
  g.fillRect(0, 0, W, H);
  g.fillStyle = D(0.2, 0.0, 1);
  g.fillRect(W * 0.47, H * 0.15, W * 0.06, H * 0.5);
  g.beginPath();
  g.ellipse(W * 0.5, H * 0.42, W * 0.07, H * 0.06, 0, 0, 7);
  g.fill();
});
export const faceT = dataTex(faceC);
const eyeC = makeCanvas(256, 256, (g, W, H) => {
  g.fillStyle = D(0.18, 0.62, 1);
  g.fillRect(0, 0, W, H);
  const r = 3;
  for (let row = 0; row * r * 1.5 < H + r; row++)
    for (let col = 0; col * r * 1.75 < W + r; col++) {
      const x = col * r * 1.75 + (row % 2) * r * 0.87,
        y = row * r * 1.5;
      g.fillStyle = D(0.42, 0.66, 1);
      g.beginPath();
      g.arc(x, y, r * 0.6, 0, 7);
      g.fill();
    }
});
export const eyeT = dataTex(eyeC),
  eyeB = new THREE.CanvasTexture(eyeC);
// wings: smoky amber membrane, dark veins, thin-film sheen
const foreC = makeCanvas(512, 160, (g, W, H) => {
  g.clearRect(0, 0, W, H);
  let gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, D(0.6, 0.08, 1, 0.55));
  gr.addColorStop(0.35, D(0.7, 0.12, 1, 0.3));
  gr.addColorStop(1, D(0.75, 0.2, 1, 0.22));
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = D(0.8, rr(0.05, 0.25), 1, 0.2);
    g.fillRect(rnd() * W, rnd() * H, 1.2, 1.2);
  }
  const X = (u: number) => u * W,
    Y = (v: number) => (1 - v) * H,
    vein = (pts: [number, number][], w: number) => {
      g.strokeStyle = D(0.12, 0.05, 0.4, 1);
      g.lineWidth = w;
      g.lineJoin = g.lineCap = 'round';
      g.beginPath();
      pts.forEach(([u, v], i) => (i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v))));
      g.stroke();
    };
  vein(
    [
      [0, 0.66],
      [0.3, 0.92],
      [0.6, 0.95],
    ],
    7,
  );
  g.fillStyle = D(0.12, 0.05, 0.4, 1);
  g.beginPath();
  g.ellipse(X(0.6), Y(0.92), 20, 7, -0.05, 0, 7);
  g.fill();
  vein(
    [
      [0, 0.58],
      [0.35, 0.8],
      [0.6, 0.86],
      [0.88, 0.78],
    ],
    3.5,
  );
  vein(
    [
      [0.6, 0.86],
      [0.88, 0.78],
      [0.75, 0.7],
      [0.6, 0.74],
    ],
    3,
  );
  vein(
    [
      [0.42, 0.74],
      [0.6, 0.74],
    ],
    3,
  );
  [
    [0.42, 0.74, 0.42, 0.52],
    [0.52, 0.74, 0.5, 0.52],
    [0.6, 0.74, 0.6, 0.5],
    [0.7, 0.72, 0.7, 0.48],
  ].forEach(([a, b, c, d]) =>
    vein(
      [
        [a, b],
        [c, d],
      ],
      3,
    ),
  );
  vein(
    [
      [0, 0.5],
      [0.22, 0.54],
      [0.42, 0.52],
      [0.7, 0.48],
    ],
    3.5,
  );
  vein(
    [
      [0, 0.4],
      [0.3, 0.3],
      [0.5, 0.28],
      [0.62, 0.22],
    ],
    3.5,
  );
  vein(
    [
      [0.3, 0.3],
      [0.42, 0.52],
    ],
    3,
  );
  vein(
    [
      [0, 0.26],
      [0.4, 0.08],
    ],
    3,
  );
});
const hindC = makeCanvas(256, 96, (g, W, H) => {
  g.clearRect(0, 0, W, H);
  g.fillStyle = D(0.72, 0.15, 1, 0.22);
  g.fillRect(0, 0, W, H);
  const vein = (pts: [number, number][], w: number) => {
    g.strokeStyle = D(0.12, 0.05, 0.4, 1);
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    pts.forEach(([u, v], i) => (i ? g.lineTo(u * W, (1 - v) * H) : g.moveTo(u * W, (1 - v) * H)));
    g.stroke();
  };
  vein(
    [
      [0, 0.62],
      [0.6, 0.92],
    ],
    4,
  );
  vein(
    [
      [0, 0.45],
      [0.35, 0.5],
      [0.6, 0.42],
    ],
    2.5,
  );
  vein(
    [
      [0, 0.3],
      [0.42, 0.2],
    ],
    2.5,
  );
  vein(
    [
      [0.35, 0.5],
      [0.42, 0.2],
    ],
    2,
  );
});
export const foreT = dataTex(foreC),
  hindT = dataTex(hindC);
