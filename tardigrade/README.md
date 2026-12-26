# Tardigrade

A tardigrade walking over a moss leaf, styled like dark-field microscopy. Built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

![A plump, see-through tardigrade with clawed legs walking over glowing green moss cells](docs/screenshots/opening.jpg)

| | |
| --- | --- |
| ![Close-up of the side, showing a green gut, muscles and storage cells through the wrinkled skin](docs/screenshots/organs.jpg)<br>Gut, muscles and storage cells show through the skin | ![The head lowered to the leaf, with one cell emptied beneath the mouth](docs/screenshots/feeding.jpg)<br>Feeding |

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

1. Walks in a wave of steps, gripping the leaf with its claws
2. Lowers its head, pierces a leaf cell and feeds; the cell empties and its gut turns green
3. Shrivels into a tun when the water film dries
4. Swells and walks again when the water returns

| | |
| --- | --- |
| ![The animal from behind as its leaf dries to grey-green](docs/screenshots/drying.jpg)<br>The water drains | ![A dark, deeply creased barrel with its legs drawn in](docs/screenshots/tun.jpg)<br>The tun |

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera orbits slowly when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself and the animal keeps walking.

## Graphics quality

The scene picks a starting quality, then lowers it if frames run late and raises it again, up to `high`, when there is room. To fix the level, add `?quality=` to the address, for example http://localhost:5173/?quality=low.

| Level    | Pixels drawn, at most | Small life and specks drawn | Glow |
| -------- | --------------------- | --------------------------- | ---- |
| `lowest` | 0.5 million           | 30%                         | No   |
| `low`    | 0.9 million           | 50%                         | No   |
| `medium` | 1.5 million           | 75%                         | Yes  |
| `high`   | 1.9 million           | 100%                        | Yes  |
| `ultra`  | 3.2 million           | 100%                        | Yes  |

Most computers start at `high`. Touch devices, and computers with 4 GB of memory or less or 4 processor cores or fewer, start at `medium`. `ultra` is only used if you ask for it, because it leaves no room to spare on an 8 GB machine.

It runs at 60 frames a second in Chrome on an Apple M1 with 8 GB of memory. The screen stays blank for about a second at the start while the animal is sculpted. Other graphics chips and browsers have not been tested. [GRAPHICS_PLAN.md](GRAPHICS_PLAN.md) has the approach, budgets, measurements and a before-and-after comparison.

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` runs the frame loop. `docs/` holds pictures and is not part of the app.

| Module in `src/` | Purpose                                                                |
| ---------------- | ---------------------------------------------------------------------- |
| `utils.ts`       | Maths helpers and seeded random streams                                |
| `quality.ts`     | Quality levels, and stepping between them as the frame rate changes    |
| `scene.ts`       | Renderer, scene, camera and drawing order                              |
| `world.ts`       | Values that the leaf, the water and the animal share                   |
| `view.ts`        | Antialiased drawing, glow and vignette                                 |
| `environment.ts` | Lamp, blurred moss backdrop and reflections                            |
| `noise.ts`       | Tileable noise                                                         |
| `textures.ts`    | Relief of the skin and the water, computed at load                     |
| `geometry.ts`    | Shape builders                                                         |
| `surface.ts`     | The lit, wet, see-through material behind everything solid             |
| `leaf/`          | The leaf: its form, its cells and how it is drawn                      |
| `life/`          | Diatoms, desmids, algae, quartz, bacteria, fungal threads and specks   |
| `water.ts`       | The water film, and how full it is                                     |
| `tardigrade/`    | The animal: shape, skeleton, skin, organs, claws, posture and gait     |
| `meal.ts`        | Emptying a leaf cell into the animal                                   |
| `behaviour.ts`   | State machine: walk, feed, dry out, tun, wake                          |
| `controls.ts`    | Drag, zoom and resize handling                                         |

## Things to know before editing

- **Each module has its own random stream**, so changing one part of the scene does not reshuffle another. The seed in `behaviour.ts` decides how long the walks last.
- **Behaviour only states an intent.** `behaviour.ts` sets the values in `tardigrade/motion.ts`, such as speed, `graze` and `tun`; `pose.ts` and `gait.ts` work out how the body carries them out.
- **Shape the animal at rest**: nose towards +z, middle at the origin. `form.ts` is one distance function for the whole skin, and `rig.ts` holds the skeleton that bends it, so movement code sets bones, never vertices.
- **The animal stays put and the leaf scrolls.** Places on the leaf are `x` and `s`, where `s` is `z` plus `uScroll`.
- **Some sums exist in both TypeScript and GLSL**: the leaf's height in `leaf/shape.ts` and its cells in `leaf/cells.ts`. Their sizes are shared, but a change to the sum itself has to be made in both, or feet and bites miss their mark.
- **Three.js is pinned to 0.128.0**, the version the scene was designed with. Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
