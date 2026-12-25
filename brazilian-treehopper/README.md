# Brazilian Treehopper

A Brazilian treehopper, the insect with a cluster of hollow globes on its head, creeping along a plant stem. Built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so the app loads no model or image files.

![An iridescent green treehopper with spiny, honeycombed globes above its body, walking along a lichen-covered stem](docs/screenshots/treehopper.jpg)

## Screenshots

| | |
| --- | --- |
| ![Pitted yellow, green, blue and red globes covered in long bristles](docs/screenshots/globes.jpg)<br>Honeycombed globes and bristles | ![Close-up of a blue and purple head with faceted eyes and bristly antennae](docs/screenshots/head.jpg)<br>Faceted eyes, antennae and pitted shell |
| ![Transparent veined wings folded over a banded abdomen](docs/screenshots/wings.jpg)<br>Clear, veined wings at rest | ![Wings spread open with faint trailing copies behind them](docs/screenshots/buzzing.jpg)<br>Buzzing, with motion-blur ghosts |
| ![A veined leaf with holes, brown spots and dew drops, in front of the stem](docs/screenshots/leaf-and-stem.jpg)<br>Leaves, dew, thorns, moss and lichen | ![The same insect a few seconds later, now magenta and purple](docs/screenshots/colour-drift.jpg)<br>The colours drift as you watch |

These were taken from the running app at `ultra` quality.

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

- Walks along the stem, which scrolls beneath it
- Pauses
- Buzzes its wings, with motion-blur ghosts
- Probes the stem with its rostrum (its beak) to feed

It starts by walking, then switches between these by itself. Its colours drift over time and shift with the viewing angle. The globes sway on their stalk, and pollen floats past a blurred backdrop.

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera orbits slowly when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself and the animal stays in its walking state.

## Graphics quality

The scene picks a starting quality, then lowers it if frames run late and raises it when there is room. To fix the level, add `?quality=` to the address, for example http://localhost:5173/?quality=low.

| Level    | Pixels drawn, at most | Hairs drawn | Glow |
| -------- | --------------------- | ----------- | ---- |
| `lowest` | 0.5 million           | 25%         | No   |
| `low`    | 0.9 million           | 40%         | No   |
| `medium` | 1.5 million           | 65%         | Yes  |
| `high`   | 2.3 million           | 100%        | Yes  |
| `ultra`  | 3.2 million           | 100%        | Yes  |

Most computers start at `high`. Touch devices, and computers with 4 GB of memory or less or 4 processor cores or fewer, start at `medium`.

It runs at 60 frames a second in Chrome on an Apple M1 with 8 GB of memory. Other graphics chips and browsers have not been tested. [GRAPHICS_PLAN.md](GRAPHICS_PLAN.md) has the approach, budgets and measurements.

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` runs the frame loop. `docs/screenshots/` holds the pictures above and is not part of the app.

| Module in `src/`     | Purpose                                                                    |
| -------------------- | -------------------------------------------------------------------------- |
| `utils.ts`           | Maths helpers and seeded random streams                                    |
| `quality.ts`         | Quality levels, and switching between them to keep the frame rate up       |
| `scene.ts`           | Renderer, scene, camera and the uniforms every shader shares               |
| `environment.ts`     | Lights, reflections, blurred backdrop and pollen                           |
| `view.ts`            | Draws each frame: antialiasing, glow and vignette                          |
| `noise.ts`           | Tileable noise                                                             |
| `textures.ts`        | Relief and patterns, painted once at load                                  |
| `geometry.ts`        | Shape builders, and `Part`, which merges a rigid part into a single mesh   |
| `iridescence.ts`     | Shader material whose hue shifts with time and viewing angle               |
| `hair.ts`            | Hairs and bristles                                                         |
| `stem.ts`            | The scrolling stem with its leaves, thorns, moss and dew                   |
| `treehopper/`        | The insect, one module per body part; `rig.ts` holds the body they hang on |
| `behaviour.ts`       | State machine and per-frame animation                                      |
| `controls.ts`        | Drag, zoom and resize handling                                             |

## Things to know before editing

- **Each module has its own random stream.** Changing one part never reshuffles another. The seed in `behaviour.ts` decides the order of walking, pausing, buzzing and feeding.
- **Only merge what moves together.** A `Part` becomes one draw call, so anything animated separately needs its own.
- **Three.js is pinned to 0.128.0**, the version the scene was designed with. Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
