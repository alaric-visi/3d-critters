# Orb-Weaver Spider

An orb-weaver spider catching moths in a web that ripples when touched. Built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

![Before on the left, after on the right](docs/screenshots/before-after.jpg)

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

- Waits head down at the hub, plucks threads, cleans its feet and bounces the web
- Freezes when a moth strikes, turns towards it and runs along the threads
- Pats it, turns round and winds it in silk with its hind legs
- Bites, leaves the parcel hanging and returns to the hub

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera swings gently around the front of the web when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself and no moths arrive, so the spider stays at the hub.

## Options

Add these to the address, for example `http://localhost:5173/?finish=natural&quality=high`.

| Option | Values | What it does |
| --- | --- | --- |
| `finish` | `iridescent` (default), `natural` | Drifting colours, or a brown garden spider on white silk |
| `quality` | `lowest`, `low`, `medium`, `high`, `ultra` | Fixes the level of detail. Without it the scene starts at `high` (`medium` on phones and small machines) and adapts to the frame rate |

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` runs the frame loop.

| In `src/` | Purpose |
| --- | --- |
| `spider/` | The model: `rig.ts` (measurements and colours), `head.ts`, `abdomen.ts`, `legs.ts`, `limbs.ts` |
| `behaviour/` | The movement: `motion.ts` (what it decides to do), `gait.ts` (where its feet go), `tasks.ts` (jobs for its legs), `pose.ts` and `reach.ts` (bending the joints), `prey.ts`, `spinning.ts` |
| `web/` | `plan.ts` (where threads and dew go), `dynamics.ts` (how the web moves), `silk.ts`, `dew.ts` |
| `moth/` | The moth, its wings and its silk wrapping |
| `garden/` | Stems, leaves and grass |
| `environment.ts` | Lights, reflections, shadow and the blurred garden behind |
| `geometry.ts`, `skin.ts`, `hair.ts` | Building shapes, joining them into one jointed mesh, and hair |
| `surface.ts`, `textures.ts`, `finish.ts`, `iridescence.ts` | How surfaces are shaded and coloured |
| `scene.ts`, `view.ts`, `quality.ts`, `controls.ts` | Renderer, final picture, quality levels, camera |
| `noise.ts`, `utils.ts` | Maths helpers |

[GRAPHICS_PLAN.md](GRAPHICS_PLAN.md) explains the design and lists the measurements.

## Things to know before editing

- **The web moves the same way in two places.** `web/dynamics.ts` works out its movement in TypeScript and in shader code. Change both together, or feet will come off their threads.
- **Leg lengths and resting places belong together.** They are in `LEG_PLANS` in `spider/rig.ts`. If you make the abdomen bigger, check that the hind legs still go round it.
- **Each module has its own random stream**, so changing one part never reshuffles another.
- **Three.js is pinned to 0.128.0.** Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
