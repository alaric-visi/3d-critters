# Trilobite Beetle

An armoured trilobite beetle creeping along a rotting, mossy log. Built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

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

![The beetle on its log](docs/screenshots/opening.jpg)

- Creeps along the log, legs stepping in a wave while a ripple runs up its overlapping plates
- Stretches out its head to look around, tapping the bark with its feelers
- Stops to graze on slime mould, which is eaten where the mouth touches it
- Now and then drops flat and hides its head and legs under its armour
- Moss bends out of its way, and mushrooms glow on the bark around them

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera orbits slowly when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself and the beetle walks to the first patch of slime mould and stays there.

Quality adjusts itself to keep the movement smooth. To fix it, add `?quality=lowest`, `low`, `medium`, `high` or `ultra` to the address.

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` runs the frame loop. [GRAPHICS_PLAN.md](GRAPHICS_PLAN.md) explains the design, the performance budgets and the measurements.

| Module in `src/` | Purpose |
| --- | --- |
| `behaviour.ts` | What the beetle decides to do: a table of states |
| `beetle/anatomy.ts` | Its measurements |
| `beetle/plates.ts`, `limbs.ts` | The armour; the soft body, legs and head |
| `beetle/look.ts`, `skin.ts` | Its colours; the one mesh and material it is drawn with |
| `beetle/rig.ts` | The skeleton |
| `beetle/motion.ts`, `pose.ts`, `head.ts`, `gait.ts` | What it is asked to do, and how the plates, head and legs do it |
| `log/sites.ts`, `shape.ts` | The path and where things grow; the height map everything rests on |
| `log/pieces.ts` | Pieces of log that pass by and come round again |
| `log/bark.ts`, `moss.ts`, `fungi.ts`, `slime.ts` | What the log is made of and what grows on it |
| `environment.ts`, `motes.ts` | Backdrop, reflections, forest floor and lights; drifting spores |
| `surface.ts` | The lit, wet material shared by everything solid |
| `scene.ts`, `view.ts` | Renderer, scene and camera; drawing the frame, with its glow |
| `quality.ts` | Quality levels, and choosing between them |
| `controls.ts` | Drag, zoom and resize handling |
| `world.ts` | Values shared by the log and the beetle |
| `geometry.ts`, `noise.ts`, `textures.ts`, `utils.ts` | Shape, noise, texture and maths helpers |

## Things to know before editing

- **To recolour the beetle**, change `TONE` in `beetle/look.ts`. The violet and blue sheen is set in `beetle/skin.ts`.
- **Each module has its own random stream**, so changing one part of the scene does not reshuffle the others.
- **Movement is worked out from distance walked**, not time. Change `CYCLE` in `beetle/motion.ts` to alter the stride; the legs and plates stay in step.
- **Three.js is pinned to 0.128.0**, the version the scene was designed with. Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
