# Diatoms

Glass-shelled diatoms drifting in the sunlit upper ocean around a large centric diatom that divides. Built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

![A large round glass diatom with golden contents, surrounded by chains, stars and smaller diatoms in blue water](docs/screenshots/opening.jpg)

| | |
| --- | --- |
| ![Close-up of the large diatom: a honeycomb glass lid with radiating ribs over golden plates](docs/screenshots/large-diatom.jpg)<br>Honeycomb glass, ribs and rim slits | ![Inside the large diatom: lobed golden chloroplasts, sap strands and a pale nucleus](docs/screenshots/inside.jpg)<br>Chloroplasts, sap strands and nucleus |
| ![A chain of small green and red drum-shaped cells joined by thin struts](docs/screenshots/chain.jpg)<br>Cells joined by struts | ![A purple three-cornered diatom with a honeycomb wall](docs/screenshots/triangle.jpg)<br>A three-cornered shell |
| ![A chain of oval cells with long, curving bristles](docs/screenshots/bristles.jpg)<br>Bristles that sway in the current | ![Clear mucus packed with fibres, crumbs, leaf scraps and wheel-shaped plates](docs/screenshots/marine-snow.jpg)<br>Marine snow up close |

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

- The central cell goes through a repeating division cycle
- Other species, single and in chains, drift around it
- Raphid diatoms glide over a clump of marine snow, leaving mucilage trails

| | |
| --- | --- |
| ![Two daughter cells of the large diatom, just parted](docs/screenshots/dividing.jpg)<br>Dividing | ![The rippling surface of the sea seen from below, with diatoms in silhouette](docs/screenshots/surface.jpg)<br>Looking up at the surface |

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera orbits slowly when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself and the central cell does not divide.

## Graphics quality

The scene picks a starting quality, then lowers it if frames run late and raises it again, up to `high`, when there is room. To fix the level, add `?quality=` to the address, for example http://localhost:5173/?quality=low.

| Level    | Pixels drawn, at most | Particles drawn | Glow |
| -------- | --------------------- | --------------- | ---- |
| `lowest` | 0.5 million           | 25%             | No   |
| `low`    | 0.9 million           | 40%             | No   |
| `medium` | 1.5 million           | 65%             | Yes  |
| `high`   | 2.0 million           | 100%            | Yes  |
| `ultra`  | 3.2 million           | 100%            | Yes  |

Most computers start at `high`. Touch devices, and computers with 4 GB of memory or less or 4 processor cores or fewer, start at `medium`. `ultra` is only used if you ask for it.

It runs at 60 frames a second in Chrome on an Apple M1 with 8 GB of memory. Other graphics chips and browsers have not been tested. [GRAPHICS_PLAN.md](GRAPHICS_PLAN.md) has the approach, budgets, measurements and a before-and-after comparison.

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` runs the frame loop. `docs/screenshots/` holds the pictures on this page and in the graphics plan, and is not part of the app.

| Module in `src/` | Purpose                                                                             |
| ---------------- | ----------------------------------------------------------------------------------- |
| `utils.ts`       | Maths helpers and seeded random streams                                             |
| `quality.ts`     | Quality levels, and stepping between them as the frame rate changes                 |
| `scene.ts`       | Renderer, scene, camera and the values every shader shares                          |
| `view.ts`        | Antialiased drawing, glow and vignette                                              |
| `bake.ts`        | Draws textures on the graphics chip at load                                         |
| `sea.ts`         | How light behaves underwater, shared by every shader                                |
| `lace.ts`        | The fine sculpture of the shells, baked as relief                                   |
| `materials.ts`   | The three finishes: glass, living tissue and gel                                    |
| `geometry.ts`    | Shape builders                                                                      |
| `valves.ts`      | Round shells and the banded girdle between them                                     |
| `plastids.ts`    | Chloroplasts                                                                        |
| `bodies.ts`      | Floating bodies: drawing order, and many copies of one cell                         |
| `current.ts`     | The water that carries drifting bodies                                              |
| `ocean.ts`       | Water, surface, light shafts and suspended particles                                |
| `bubbles.ts`     | Oxygen bubbles                                                                      |
| `hero/`          | The large diatom: shapes (`anatomy.ts`), one daughter cell, the division cycle      |
| `colonies/`      | The other species (`species.ts`), chains, and single cells and colonies that tumble |
| `aggregate/`     | The clump of marine snow and the diatoms gliding over it                            |
| `controls.ts`    | Drag, zoom and resize handling                                                      |

## Things to know before editing

- **Each module has its own random stream**, so changing one part of the scene does not reshuffle another. The seeds in `colonies/` were chosen for a clear opening view.
- **Glass has to be drawn from far to near.** `bodies.ts` sorts whole bodies, then draws the far walls of each before the near ones. Build a body from plain `Object3D`s: a nested `Group` would leave the queue.
- **All glass shares one material.** Pick a layer of `lace.ts` for each piece when calling `shell`, and the pieces can then be merged and drawn together.
- **Finished shapes leave main memory** once they reach the graphics chip (`handOver` in `geometry.ts`), so they cannot be read or edited afterwards.
- **Three.js is pinned to 0.128.0**, the version the scene was designed with. Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
