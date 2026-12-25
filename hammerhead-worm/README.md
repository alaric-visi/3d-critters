# Hammerhead Worm

A hammerhead flatworm hunting an earthworm in a rain-soaked garden bed at night. Built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

![A striped, iridescent hammerhead flatworm gliding over a fallen leaf on wet soil with puddles and moss](docs/screenshots/opening.jpg)

| | |
| --- | --- |
| ![Close-up of the fan-shaped head, fringed with tiny black eyes](docs/screenshots/head.jpg)<br>A fringe of tiny eyes | ![A ringed earthworm with a pale saddle crawling past the hammerhead](docs/screenshots/earthworm.jpg)<br>The earthworm |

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

1. Glides and searches, sweeping its fan-shaped head
2. Tracks an earthworm that has come up from its burrow
3. Climbs on and coils around it
4. Feeds while the earthworm shrinks, then unwinds and glides away

| | |
| --- | --- |
| ![The hammerhead raising its head onto an earthworm](docs/screenshots/climbing-on.jpg)<br>Climbing on | ![The hammerhead wound twice around the earthworm, its pale sole showing](docs/screenshots/feeding.jpg)<br>Feeding |

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera orbits slowly when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself and the animal glides without starting a hunt.

## Graphics quality

The scene picks a starting quality, then lowers it if frames run late and raises it again, up to `high`, when there is room. To fix the level, add `?quality=` to the address, for example http://localhost:5173/?quality=low.

| Level    | Pixels drawn, at most | Clods, moss and grass drawn | Glow |
| -------- | --------------------- | --------------------------- | ---- |
| `lowest` | 0.5 million           | 30%                         | No   |
| `low`    | 0.9 million           | 50%                         | No   |
| `medium` | 1.5 million           | 75%                         | Yes  |
| `high`   | 1.9 million           | 100%                        | Yes  |
| `ultra`  | 3.2 million           | 100%                        | Yes  |

Most computers start at `high`. Touch devices, and computers with 4 GB of memory or less or 4 processor cores or fewer, start at `medium`. `ultra` is only used if you ask for it, because it drops frames on an 8 GB machine.

It runs at 60 frames a second in Chrome on an Apple M1 with 8 GB of memory. The screen stays blank for about 1.5 seconds at the start while textures are generated. Other graphics chips and browsers have not been tested. [GRAPHICS_PLAN.md](GRAPHICS_PLAN.md) has the approach, budgets, measurements and a before-and-after comparison.

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` runs the frame loop. `docs/` holds pictures and the original source, and is not part of the app.

| Module in `src/` | Purpose                                                               |
| ---------------- | --------------------------------------------------------------------- |
| `utils.ts`       | Maths helpers and seeded random streams                               |
| `quality.ts`     | Quality levels, and stepping between them as the frame rate changes   |
| `scene.ts`       | Renderer, scene, camera and the values every shader shares            |
| `view.ts`        | Antialiased drawing, glow and vignette                                |
| `environment.ts` | Moon, lamp, night garden backdrop and reflections                     |
| `noise.ts`       | Tileable noise                                                        |
| `textures.ts`    | Relief and patterns, computed at load                                 |
| `geometry.ts`    | Shape builders                                                        |
| `wet.ts`         | The rain-wet material behind everything solid                         |
| `spine.ts`       | Bends a detailed mesh along a line of nodes, on the graphics chip     |
| `hammerhead/`    | The hammerhead: shape, skin, movement and feeding tube                |
| `earthworm/`     | The earthworm: shape and skin, and what it does                       |
| `garden/`        | Ground heights, soil, burrow, leaves, litter, beads, rain and slime   |
| `hunt.ts`        | State machine for the hunt                                            |
| `route.ts`       | The way to the prey, without turning too sharply                      |
| `coil.ts`        | The curve onto the prey, round it and off again                       |
| `controls.ts`    | Drag, zoom and resize handling                                        |

## Things to know before editing

- **Each module has its own random stream**, so changing one part of the scene does not reshuffle another. The seed in `hunt.ts` decides the hammerhead's wandering.
- **Model the worms straight.** `x` runs to the right, `y` up from the sole and `z` back from the nose. `Spine` bends the result, so movement code only ever sets nodes, never vertices.
- **The worms are solid to each other.** The hammerhead only strikes when it has a clear way round, `stayOutside` in `hammerhead/pose.ts` keeps it out of the earthworm, and the earthworm climbs over it or flinches aside. Change either worm's shape and the sizes there need to match.
- **Add up phases a little at a time.** Multiplying the clock by a rate that changes makes a swing or wave leap.
- **Anything the worms should climb over needs `addCover`**, and anything they should go round needs `avoid`.
- **Two `wet` materials with the same name must have the same shader code**, because they share one compiled program.
- **Three.js is pinned to 0.128.0**, the version the scene was designed with. Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
