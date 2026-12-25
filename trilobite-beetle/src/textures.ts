/**
 * ARMOUR PATTERN: dark three-lobed centre, contrasting lateral lobes, pitted
 */
import { rnd, rr } from './utils';
import { makeCanvas, D, dataTex, bumpOf } from './helpers';

const plateC = makeCanvas(256, 256, (g, W, H) => {
  g.fillStyle = D(0.28, 0.0, 1);
  g.fillRect(0, 0, W, H);
  [
    [0, 0.2],
    [0.8, 1],
  ].forEach(([a, b]) => {
    const gr = g.createLinearGradient(a * W, 0, b * W, 0);
    const inner = a === 0 ? 1 : 0;
    gr.addColorStop(inner ? 1 : 0, D(0.28, 0.0, 1));
    gr.addColorStop(inner ? 0.0 : 1, D(0.82, 0.42, 1));
    g.fillStyle = gr;
    g.fillRect(a * W, 0, (b - a) * W, H);
  });
  [0.33, 0.67].forEach((u) => {
    g.fillStyle = D(0.5, 0.06, 1);
    g.fillRect(u * W - 6, 0, 12, H);
  });
  g.fillStyle = D(0.58, 0.08, 1);
  g.fillRect(W * 0.495 - 4, 0, 8, H);
  for (let i = 0; i < 1600; i++) {
    const x = rnd() * W,
      y = rnd() * H;
    g.fillStyle = D(rr(0.1, 0.2), 0.0, 0.7);
    g.beginPath();
    g.arc(x, y, rr(1, 2.6), 0, 7);
    g.fill();
  }
  g.fillStyle = D(0.14, 0.0, 0.7);
  g.fillRect(0, H * 0.92, W, H * 0.08); // dark posterior rim (canvas top = rear)
  g.fillStyle = D(0.14, 0.0, 0.7);
  g.fillRect(0, 0, W, H * 0.04);
});
export const plateT = dataTex(plateC),
  plateB = bumpOf(plateC);
