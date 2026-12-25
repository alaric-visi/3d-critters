/**
 * TARDIGRADE PATTERNS
 */
import { rnd, rr } from './utils';
import { makeCanvas, D, dataTex, bumpOf } from './helpers';

// body (u = tail→head along canvas x, v = around along canvas y; v=.25 is dorsal)
const bodyC = makeCanvas(512, 256, (g, W, H) => {
  g.fillStyle = D(0.5, 0.0, 1, 0.5);
  g.fillRect(0, 0, W, H);
  // dorsal sheen
  let gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, D(0.55, 0.02, 1, 0.5));
  gr.addColorStop(0.25, D(0.62, 0.05, 1, 0.58));
  gr.addColorStop(0.5, D(0.5, 0, 1, 0.48));
  gr.addColorStop(0.75, D(0.42, 0.0, 0.9, 0.42));
  gr.addColorStop(1, D(0.55, 0.02, 1, 0.5));
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  // segmental folds and fine transverse wrinkles
  [0.2, 0.38, 0.56, 0.74, 0.86].forEach((u) => {
    g.fillStyle = D(0.3, 0.08, 1, 0.85);
    g.fillRect(u * W - 3, 0, 6, H);
    g.fillStyle = D(0.75, 0.12, 1, 0.75);
    g.fillRect(u * W + 3, 0, 2, H);
  });
  for (let i = 0; i < 160; i++) {
    const x = rnd() * W;
    g.strokeStyle = D(0.38, 0.04, 1, 0.5);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y <= H; y += 16) g.lineTo(x + Math.sin(y * 0.05 + i) * 3, y);
    g.stroke();
  }
  // cuticular papillae
  for (let i = 0; i < 1800; i++) {
    g.fillStyle = D(0.8, 0.1, 1, 0.75);
    g.beginPath();
    g.arc(rnd() * W, rnd() * H, rr(0.8, 1.8), 0, 7);
    g.fill();
  }
});
export const bodyT = dataTex(bodyC),
  bodyB = bumpOf(bodyC);
const legC = makeCanvas(128, 64, (g, W, H) => {
  g.fillStyle = D(0.52, 0.05, 1, 0.55);
  g.fillRect(0, 0, W, H);
  [0.22, 0.45, 0.68].forEach((u) => {
    g.fillStyle = D(0.3, 0.1, 1, 0.85);
    g.fillRect(u * W - 2, 0, 4, H);
    g.fillStyle = D(0.78, 0.14, 1, 0.75);
    g.fillRect(u * W + 2, 0, 2, H);
  });
  for (let i = 0; i < 300; i++) {
    g.fillStyle = D(0.8, 0.1, 1, 0.7);
    g.fillRect(rnd() * W, rnd() * H, 1.5, 1.5);
  }
});
export const legT = dataTex(legC);
