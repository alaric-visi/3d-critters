/**
 * WING PATTERN
 * Paints a wing as data rather than colour: red is brightness, green is hue offset and blue is the strength of
 * structural colour. Wing space runs x outwards from the hinge and y forwards.
 */
import * as THREE from 'three';
import { fbm } from '../noise';
import { canvas2d, heightField, paintTexture, reliefTexture } from '../textures';
import { TAU, clamp, lerp, ramp, type Rng } from '../utils';

export type Point = readonly [x: number, y: number];
export interface Vein {
  path: readonly Point[];
  /** Width at the root and at the tip. */
  width: readonly [number, number];
}
/** Brightness, hue offset, strength of structural colour. */
export type Ink = readonly [bright: number, hue: number, iri: number];

export interface WingPlan {
  shape: THREE.Shape;
  /** Which of the outline's curves form the outer margin. */
  margin: number[];
  veins: Vein[];
  paint(brush: Brush): void;
}

const PAD = 0.03;
/** Pixels per unit of wing space. The scales supply everything finer. */
const DENSITY = 420;

const css = ([r, g, b]: Ink, alpha = 1) => `rgba(${[r, g, b].map((c) => Math.round(clamp(c, 0, 1) * 255)).join()},${alpha})`;

interface MarginPoint {
  at: THREE.Vector2;
  /** Unit vector pointing out of the wing. */
  out: THREE.Vector2;
}

/** Points along the outer margin, evenly spaced. */
function traceMargin({ shape, margin }: WingPlan, step: number): MarginPoint[] {
  const points = margin.flatMap((i, k) => {
    const curve = shape.curves[i];
    return curve.getSpacedPoints(Math.max(2, Math.round(curve.getLength() / step))).slice(k ? 1 : 0);
  });
  // The outline runs clockwise, so outside is to the left of travel.
  return points.map((at, i) => {
    const along = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(i - 1, 0)]).normalize();
    return { at, out: new THREE.Vector2(-along.y, along.x) };
  });
}

/** Paints in wing space, whatever the size of the canvas. */
export class Brush {
  readonly margin: MarginPoint[];
  constructor(
    private readonly g: CanvasRenderingContext2D,
    private readonly plan: WingPlan,
    private readonly rng: Rng,
  ) {
    this.margin = traceMargin(plan, 0.02);
  }

  fill(ink: Ink) {
    this.g.fillStyle = css(ink);
    this.g.fillRect(-10, -10, 20, 20);
  }
  /** Fades from solid at the centre to nothing at `r`. */
  glow([x, y]: Point, r: number, ink: Ink, strength = 1) {
    const fill = this.g.createRadialGradient(x, y, 0, x, y, r);
    fill.addColorStop(0, css(ink, strength));
    fill.addColorStop(0.5, css(ink, strength * 0.6));
    fill.addColorStop(1, css(ink, 0));
    this.g.fillStyle = fill;
    this.g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  oval([x, y]: Point, rx: number, ry: number, turn: number, ink: Ink) {
    this.g.fillStyle = css(ink);
    this.g.beginPath();
    this.g.ellipse(x, y, rx, ry, turn, 0, TAU);
    this.g.fill();
  }
  dot(at: Point, r: number, ink: Ink) {
    this.oval(at, r, r, 0, ink);
  }
  line(path: readonly Point[], width: number, ink: Ink, strength = 1) {
    const { g } = this;
    g.strokeStyle = css(ink, strength);
    g.lineWidth = width;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    new THREE.SplineCurve(path.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(path.length * 8).forEach(({ x, y }) => g.lineTo(x, y));
    g.stroke();
  }
  /** Several strokes, each narrower, for a line with soft edges. */
  softLine(path: readonly Point[], width: number, ink: Ink, strength = 1) {
    const layers = 7;
    for (let k = 1; k <= layers; k++) this.line(path, (width * k) / layers, ink, (strength * 1.6) / layers);
  }
  /** Follows every vein, so the pattern grows out of the skeleton. */
  besideVeins(width: number, ink: Ink, strength: number) {
    this.plan.veins.forEach(({ path }) => this.softLine(path, width, ink, strength));
  }
  /** A band along the outer margin. */
  border(width: number, ink: Ink) {
    this.line(this.margin.filter((_, i) => i % 6 === 0).map(({ at }): Point => [at.x, at.y]), width * 2, ink);
  }
  /** Loose scales dusted between two distances from the margin, densest in the middle. */
  dust(from: number, to: number, count: number, ink: Ink, keep: (p: Point) => boolean = () => true) {
    const { rnd, rr, pick } = this.rng;
    this.g.fillStyle = css(ink);
    for (let i = 0; i < count; i++) {
      const { at, out } = pick(this.margin);
      const inward = lerp(from, to, (rnd() + rnd()) / 2);
      const p: Point = [at.x - out.x * inward, at.y - out.y * inward];
      if (keep(p)) this.g.fillRect(p[0], p[1], rr(0.018, 0.03), rr(0.012, 0.018));
    }
  }
  /** One mark in each space between veins where they meet the margin. */
  betweenVeins(inward: number, mark: (at: Point, turn: number, i: number) => void) {
    const { margin } = this;
    const nearest = ({ path }: Vein) => {
      const tip = new THREE.Vector2(...path[path.length - 1]);
      let best = 0;
      margin.forEach(({ at }, i) => {
        if (at.distanceToSquared(tip) < margin[best].at.distanceToSquared(tip)) best = i;
      });
      return margin[best].at.distanceTo(tip) < 0.25 ? [best] : [];
    };
    const ends = [...new Set([0, ...this.plan.veins.flatMap(nearest), margin.length - 1])].sort((a, b) => a - b);
    ends.slice(1).forEach((end, i) => {
      const start = ends[i];
      if (end - start < 5) return;
      const { at, out } = margin[(start + end) >> 1];
      mark([at.x - out.x * inward, at.y - out.y * inward], Math.atan2(out.y, out.x) + Math.PI / 2, i);
    });
  }
}

/** Veins as coverage 0..1. `soft` widens and fades them. */
function drawVeins(place: (g: CanvasRenderingContext2D, scale: number) => void, veins: Vein[], w: number, h: number, soft: number) {
  // Drawing small and scaling back up is a blur every browser supports.
  const small = canvas2d(Math.ceil(w / soft), Math.ceil(h / soft));
  place(small, 1 / soft);
  small.fillStyle = '#fff';
  veins.forEach(({ path, width }) => {
    const curve = new THREE.SplineCurve(path.map(([x, y]) => new THREE.Vector2(x, y)));
    const steps = Math.ceil((curve.getLength() * DENSITY) / soft / 1.2) + 2;
    for (let k = 0; k <= steps; k++) {
      const { x, y } = curve.getPoint(k / steps);
      small.beginPath();
      small.arc(x, y, (lerp(width[0], width[1], k / steps) / 2) * Math.sqrt(soft), 0, TAU);
      small.fill();
    }
  });
  const full = canvas2d(w, h);
  full.imageSmoothingQuality = 'high';
  full.drawImage(small.canvas, 0, 0, w, h);
  const { data } = full.getImageData(0, 0, w, h);
  return Float32Array.from({ length: w * h }, (_, i) => data[i * 4 + 3] / 255);
}

export function bakeWing(plan: WingPlan, rng: Rng) {
  const outline = plan.shape.getPoints(60);
  const box = new THREE.Box2().setFromPoints(outline).expandByScalar(PAD);
  const size = box.getSize(new THREE.Vector2());
  const w = Math.round(size.x * DENSITY);
  const h = Math.round(size.y * DENSITY);
  /** Maps wing space onto a canvas, with the first row at the lowest y as textures expect. */
  const place = (g: CanvasRenderingContext2D, scale: number) =>
    g.setTransform(DENSITY * scale, 0, 0, DENSITY * scale, -box.min.x * DENSITY * scale, -box.min.y * DENSITY * scale);

  const inks = canvas2d(w, h);
  place(inks, 1);
  plan.paint(new Brush(inks, plan, rng));
  const ink = inks.getImageData(0, 0, w, h).data;

  const mask = canvas2d(w, h);
  place(mask, 1);
  mask.beginPath();
  outline.forEach(({ x, y }) => mask.lineTo(x, y));
  mask.fill();
  const inside = mask.getImageData(0, 0, w, h).data;

  // Kept apart from the ink, so colour carries on past the edge and the outline never picks up a dark halo.
  const pattern = paintTexture(w, h, (_u, _v, i) => [ink[i * 4] / 255, ink[i * 4 + 1] / 255, ink[i * 4 + 2] / 255, inside[i * 4 + 3] / 255]);

  const sharp = drawVeins(place, plan.veins, w, h, 1);
  const soft = drawVeins(place, plan.veins, w, h, 12);
  const ripple = fbm(14, 12, 3, 6);
  const field = heightField(w, h, (u, v, i) => 1.1 * sharp[i] + 1.6 * soft[i] + 0.5 * ripple(u, v));
  const relief = reliefTexture(
    field,
    w,
    h,
    0.9,
    (i) => ramp(0.35, 0.9, sharp[i]),
    (u, v) => soft[Math.floor(v * h) * w + Math.floor(u * w)],
  );
  [pattern, relief].forEach((t) => (t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping));
  return { pattern, relief, box, size };
}

/** Where hairs of the fringe grow: along the margin, pointing outwards. */
export const fringeRoots = (plan: WingPlan) => traceMargin(plan, 0.0045);
