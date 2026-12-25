# Locust

A locust crossing sandy ground, with jumping hind legs and fan-folded hindwings. Built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

![The original on the left and the new version on the right](docs/screenshots/before-after.jpg)

## Getting started

Requires Node.js 18, 20 or 22+.

```bash
npm install
npm run dev
```

Then open the address Vite prints, usually http://localhost:5173.

| Command             | What it does                                  |
| ------------------- | --------------------------------------------- |
| `npm run dev`       | Start the development server with live reload |
| `npm run build`     | Type-check, then build to `dist/`             |
| `npm run preview`   | Serve the built `dist/` locally               |
| `npm run typecheck` | Type-check only                               |

`dist/` can be hosted as static files from any folder. It has to be served over HTTP; opening `dist/index.html` directly from disk will not work.

## What you'll see

- Walks with three feet down at a time, pauses, and looks about
- Sways to judge the distance, shuffles its hind feet forward and crouches
- Kicks off as its hind legs straighten, throwing up sand
- Opens its spotted forewings and pleated hindwings, and beats them
- Reaches for the ground, lands on all six feet and folds its wings away
- Leaves footprints, and parts the grass as it passes

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera orbits slowly when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself and the animal does not jump.

## Options

Add these to the address, for example `http://localhost:5173/?finish=natural&quality=high`.

| Option    | Values                                      | Default                            |
| --------- | ------------------------------------------- | ---------------------------------- |
| `finish`  | `iridescent`, `natural`                     | `iridescent`                       |
| `quality` | `lowest`, `low`, `medium`, `high`, `ultra`  | Chosen for you, and adjusts itself |

Left alone, quality starts at `high`, or `medium` on phones and modest computers. It drops when frames run late and recovers when there is room. It runs smoothly on an 8 GB Apple M1; measurements are in [GRAPHICS_PLAN.md](GRAPHICS_PLAN.md). `ultra` is only used if you ask for it.

![Natural finish](docs/screenshots/natural.jpg)

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` runs the frame loop.

| In `src/`                          | Purpose                                                          |
| ---------------------------------- | ---------------------------------------------------------------- |
| `locust/`                          | The insect, one file per body part. `rig.ts` holds its skeleton and colours |
| `behaviour/`                       | `motion.ts` decides what it does, `gait.ts` places the feet, `pose.ts` moves every joint |
| `ground/`                          | Sand, stones, grass, footprints and kicked-up sand                |
| `environment.ts`                   | Sky, sun, reflections and dust                                    |
| `scene.ts`, `view.ts`              | Renderer and camera; drawing, glow and vignette                   |
| `quality.ts`                       | Quality levels and automatic adjustment                           |
| `finish.ts`, `iridescence.ts`      | The two looks, and colours that drift                             |
| `surface.ts`, `hair.ts`            | Materials for shell and bristles                                  |
| `geometry.ts`, `textures.ts`, `noise.ts` | Tools that generate shapes and textures                     |
| `controls.ts`                      | Drag, zoom and the slow orbit                                     |
| `utils.ts`                         | Maths helpers and seeded random numbers                           |

## Things to know before editing

- **Each module has its own random stream**, so changing one part never reshuffles another, and import order does not matter.
- **Colour and finish are stored in vertices.** Pieces added to a `Part` merge into one mesh, so extra detail on a body part does not add draw calls.
- **Three.js is pinned to 0.128.0.** The shaders patch its internals, and later releases changed colour management and lighting, so upgrading will change the look and may break them.
