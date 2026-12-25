# Giraffe-Necked Weevil

A giraffe-necked weevil rolling a leaf into a cradle for its egg. Built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

![An iridescent weevil with a long jointed neck standing over a leaf it has rolled into a tube](docs/screenshots/display.jpg)

| | |
| --- | --- |
| ![Close-up of the metallic green head with faceted eyes, a flared snout and beaded antennae](docs/screenshots/face.jpg)<br>Faceted eyes, flared snout and beaded antennae | ![Green wing cases seen from behind, with rows of pits](docs/screenshots/wing-cases.jpg)<br>Ribbed, pitted wing cases |
| ![The weevil gripping a half-rolled leaf, with veins showing on its pale underside](docs/screenshots/rolling.jpg)<br>Hauling the leaf into a roll | ![A twig with lichen, moss and hanging wisps beside a veined leaf](docs/screenshots/twig.jpg)<br>Bark, lichen, moss and dew |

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

- Walks out to the leaf tip
- Grips the leaf and hauls it into a roll with alternating front-leg strokes
- Raises its neck in display
- Snips the cradle free; the leaf regrows and the cycle repeats

| | |
| --- | --- |
| ![The rolled cradle falling away from the cut leaf](docs/screenshots/cradle.jpg)<br>Cutting the cradle free | ![The weevil waiting while a bronze new tip grows on the leaf](docs/screenshots/regrowing.jpg)<br>New growth |

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom; close up, the camera turns to the face

The camera orbits slowly when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself; the animal still moves.

## Graphics quality

The scene picks a starting quality, then lowers it if frames run late and raises it again, up to `high`, when there is room. To fix the level, add `?quality=` to the address, for example http://localhost:5173/?quality=low.

| Level    | Pixels drawn, at most | Hairs drawn | Leaf mesh | Glow |
| -------- | --------------------- | ----------- | --------- | ---- |
| `lowest` | 0.5 million           | 25%         | Coarse    | No   |
| `low`    | 0.9 million           | 40%         | Coarse    | No   |
| `medium` | 1.5 million           | 65%         | Fine      | Yes  |
| `high`   | 2.0 million           | 100%        | Fine      | Yes  |
| `ultra`  | 3.2 million           | 100%        | Fine      | Yes  |

Most computers start at `high`. Touch devices, and computers with 4 GB of memory or less or 4 processor cores or fewer, start at `medium`. `ultra` is only used if you ask for it.

At `high`, a frame takes 7 to 9 ms on an Apple M1 with 8 GB of memory; 60 frames a second allows 16.7. The screen stays blank for about 2 seconds at the start while textures are generated. Other graphics chips and browsers have not been tested. [GRAPHICS_PLAN.md](GRAPHICS_PLAN.md) has the approach, budgets, measurements and a before-and-after comparison.

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` runs the frame loop. `docs/` is not part of the app: it holds the pictures and `original-source.zip`, the project as it was before the graphics upgrade.

| Module in `src/`    | Purpose                                                                  |
| ------------------- | ------------------------------------------------------------------------ |
| `utils.ts`          | Maths helpers and seeded random streams                                  |
| `quality.ts`        | Quality levels, and stepping between them as the frame rate changes      |
| `scene.ts`          | Renderer, scene, camera and the values every shader shares               |
| `view.ts`           | Antialiased drawing, glow and vignette                                   |
| `environment.ts`    | Lights, forest backdrop, reflections and drifting specks                 |
| `noise.ts`          | Tileable noise                                                           |
| `textures.ts`       | Baked relief for skin, pits and eyes                                     |
| `geometry.ts`       | Shape builders, and merging a rigid part into one mesh                   |
| `iridescence.ts`    | Shell material whose hue shifts with time and viewing angle              |
| `hair.ts`           | Bristles, moss and lichen wisps                                          |
| `plant/blade.ts`    | The shape of a leaf as it rolls, for both the processor and the shaders  |
| `plant/leaves.ts`   | All the leaves, the cradle, leaf bristles and dew                        |
| `plant/twig.ts`     | Bark, leaf stalks, buds, moss and lichen                                 |
| `weevil/rig.ts`     | The skeleton's root, and the finishes the parts share                    |
| `weevil/*.ts`       | Trunk, wing cases (`elytra.ts`), neck, head and legs                     |
| `behaviour.ts`      | What the weevil is doing, and its pose in each frame                     |
| `controls.ts`       | Drag, zoom, resizing and the camera                                      |

## Things to know before editing

- **The leaf's shape is written twice** in `plant/blade.ts`: `leafHalf` and `leafY` place the feet, and `BLADE_GLSL` draws the leaf. Change them together or the feet will float or sink.
- **Each module has its own random stream**, so changing one part of the scene does not reshuffle the others.
- **Three.js is pinned to 0.128.0**, the version the scene was designed with. Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
