# Wasp

A wasp gathering wood fibre from a weathered fence. Built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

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

![The wasp hovering over its fence](docs/screenshots/opening.jpg)

- Darts around the fence and hovers, leaning into each turn with its legs trailing and its wings a blur
- Reaches down, lands one pair of legs after another, and folds its wings
- Walks backwards, scraping up fibre stroke by stroke and leaving pale marks in the wood
- Turns the fibre into a ball of pulp with its front legs and jaws
- Cleans its feelers, crouches, and springs off with the ball

There are more pictures in [docs/screenshots](docs/screenshots).

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera orbits slowly when you are not dragging, and moves closer while the wasp is at work. If your system is set to reduce motion, the camera stops orbiting, and the wasp lands once and stays on the fence.

Quality adjusts itself to keep the movement smooth. To fix it, add `?quality=lowest`, `low`, `medium`, `high` or `ultra` to the address.

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` runs the frame loop. [GRAPHICS_PLAN.md](GRAPHICS_PLAN.md) explains the design, the performance budgets and the measurements.

| Module in `src/` | Purpose |
| --- | --- |
| `behaviour.ts` | What the wasp decides to do: a table of states |
| `wasp/anatomy.ts` | Its measurements |
| `wasp/trunk.ts`, `face.ts`, `legs.ts` | The shapes of its thorax and abdomen, head, and legs |
| `wasp/look.ts`, `skin.ts` | Its colours and hair; the mesh and materials it is drawn with |
| `wasp/rig.ts` | The skeleton |
| `wasp/motion.ts` | What it is asked to do, and where that leaves its body |
| `wasp/pose.ts`, `head.ts`, `gait.ts`, `wings.ts` | How the body, head, legs and wings carry that out |
| `fence/shape.ts` | The height map that the wood, feet, jaws and lichen share |
| `fence/wood.ts`, `moss.ts` | Rails, posts and nails; moss |
| `fence/scrapes.ts` | Scrape marks |
| `environment.ts`, `grass.ts`, `motes.ts` | Backdrop, reflections and lights; meadow grass; drifting specks |
| `surface.ts` | The lit, polished material shared by everything solid |
| `scene.ts`, `view.ts` | Renderer, scene and camera; drawing the frame, with its glow |
| `quality.ts` | Quality levels, and choosing between them |
| `controls.ts` | Drag, zoom and resize handling, and the camera |
| `world.ts` | Values shared by the fence and the wasp |
| `geometry.ts`, `noise.ts`, `textures.ts`, `utils.ts` | Shape, noise, texture and maths helpers |

## Things to know before editing

- **To recolour the wasp**, change `TONE` in `wasp/look.ts`. The shapes of its markings are in `wasp/trunk.ts` and `face.ts`, and the faint sheen on the black is in `wasp/skin.ts`.
- **To change what it does**, edit the table of states in `behaviour.ts`. States only set `intent`; the files in `wasp/` work out how to move.
- **Each module has its own random stream**, so changing one part of the scene does not reshuffle the others.
- **Three.js is pinned to 0.128.0**, the version the scene was designed with. Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
