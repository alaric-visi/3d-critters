# Cockroach

A cockroach scuttling across worn ceramic tile, with bead-like antennae and legs placed by inverse kinematics. Built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

![An iridescent cockroach walking across speckled tiles at night](docs/screenshots/cockroach.jpg)

| | |
| --- | --- |
| ![Close-up of the cockroach's face, with faceted eyes and bristled, beaded antennae](docs/screenshots/face.jpg)<br>Faceted eyes, moult seams and beaded antennae | ![Folded wings with raised veins and a fine net between them](docs/screenshots/wings.jpg)<br>Branching veins in leathery wings |
| ![A low view of spiny legs, with a blurred kitchen behind](docs/screenshots/low.jpg)<br>Socketed spines and hooked claws | ![The natural brown finish, seen from the front](docs/screenshots/natural.jpg)<br>The natural finish |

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

- Walks, runs and pauses at random, turning as it goes
- Occasionally raises and flutters its wings
- Explores constantly with its antennae

| | |
| --- | --- |
| ![Wings raised over a banded golden abdomen](docs/screenshots/wings-open.jpg)<br>Wings raised, iridescent | ![The same pose in natural browns, with clear hindwings](docs/screenshots/natural-wings-open.jpg)<br>Wings raised, natural |

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera orbits slowly when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself; the animal still moves.

## Changing the finish

The cockroach has two finishes. It starts in the iridescent one. For natural colours, add `?finish=natural` to the address, for example http://localhost:5173/?finish=natural. To make that the default, set `finish` to `'natural'` in `src/finish.ts`.

## Graphics quality

The scene picks a starting quality, then lowers it if frames run late and raises it again, up to `high`, when there is room. To fix the level, add `?quality=` to the address, for example http://localhost:5173/?quality=low. Join two settings with `&`: `?finish=natural&quality=low`.

| Level    | Pixels drawn, at most | Hairs drawn | Glow |
| -------- | --------------------- | ----------- | ---- |
| `lowest` | 0.5 million           | 25%         | No   |
| `low`    | 0.9 million           | 40%         | No   |
| `medium` | 1.5 million           | 65%         | Yes  |
| `high`   | 2.0 million           | 100%        | Yes  |
| `ultra`  | 3.2 million           | 100%        | Yes  |

Most computers start at `high`. Touch devices, and computers with 4 GB of memory or less or 4 processor cores or fewer, start at `medium`. `ultra` is only used if you ask for it.

At `high`, each frame takes 6 to 9 ms in Chrome on an Apple M1 with 8 GB of memory, well inside the 16.7 ms that 60 frames a second allows. The screen stays blank for about 2 seconds at the start while textures are generated. Other graphics chips and browsers have not been tested. [GRAPHICS_PLAN.md](GRAPHICS_PLAN.md) has the approach, budgets, measurements and a before-and-after comparison.

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` runs the frame loop. `docs/screenshots/` holds the pictures on this page and in the graphics plan, and is not part of the app.

| Module in `src/` | Purpose                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------- |
| `utils.ts`       | Maths helpers and seeded random streams                                                                       |
| `quality.ts`     | Quality levels, and stepping between them as the frame rate changes                                           |
| `finish.ts`      | Choice of finish, and the colours that depend on it                                                           |
| `scene.ts`       | Renderer, scene, camera and the values every shader shares                                                    |
| `view.ts`        | Antialiased drawing, glow and vignette                                                                        |
| `environment.ts` | Lights, blurred kitchen backdrop, reflections and dust                                                        |
| `floor.ts`       | Glazed tiles, and the crumbs, lint and water on them                                                          |
| `noise.ts`       | Tileable noise                                                                                                |
| `textures.ts`    | Relief and patterns, computed at load                                                                         |
| `geometry.ts`    | Shape builders, `Part`, which merges a rigid part into one mesh, and `chain`, which bends one skin over bones |
| `surface.ts`     | The material behind every solid part of the cockroach, and the crumbs                                         |
| `iridescence.ts` | Colours that drift around the wheel, shared by shell, wings and hair                                          |
| `hair.ts`        | Every bristle, and the lint on the floor                                                                      |
| `cockroach/`     | The cockroach: skeleton and colours (`rig.ts`), trunk, abdomen, head, feelers, wings, wing membrane and legs  |
| `behaviour.ts`   | Choosing what to do, walking, and per-frame animation                                                         |
| `controls.ts`    | Drag, zoom and resize handling                                                                                |

## Things to know before editing

- **Each module has its own random stream**, so changing one part of the scene does not reshuffle another. The seed in `behaviour.ts` decides how long each walk, run and pause lasts.
- **Colour and finish belong to vertices, not materials.** Give each piece its own when adding it to a `Part`; everything in the part is then drawn in one call.
- **Folded wings have to clear the thighs.** `FOREWING.outer` in `wings.ts` is set from the measured path of the legs; widen it and the legs will cut through.
- **Things with per-copy colours need a material of their own.** This version of Three.js drops those colours if the material is shared with something that has none.
- **Three.js is pinned to 0.128.0**, the version the scene was designed with. Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
