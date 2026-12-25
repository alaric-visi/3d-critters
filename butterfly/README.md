# Butterfly

A butterfly with iridescent, flexing wings visiting a purple coneflower. Built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

![A butterfly with blue, green and violet wings standing on a purple coneflower at night](docs/screenshots/basking.jpg)

| | |
| --- | --- |
| ![Close-up of the butterfly's furry blue head with large faceted eyes](docs/screenshots/face.jpg)<br>Dense pile and faceted eyes | ![The edge of a wing, covered in rows of overlapping coloured scales](docs/screenshots/wing-scales.jpg)<br>Wings built scale by scale |
| ![The ringed, tapering abdomen seen from behind](docs/screenshots/tail.jpg)<br>Overlapping, bristled plates | ![An orange cone of spikes and tiny open flowers above ridged pink petals](docs/screenshots/flower.jpg)<br>Open florets, pollen and ridged petals |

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

- Wanders around the flower, flapping and gliding
- Lands on the flower head
- Uncoils its proboscis to sip, and basks with open wings
- Takes off again

| | |
| --- | --- |
| ![The butterfly in flight above the flowers with its proboscis coiled](docs/screenshots/flying.jpg)<br>Flying | ![The butterfly's proboscis reaching down between the florets](docs/screenshots/sipping.jpg)<br>Sipping |

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera orbits slowly when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself; the animal still moves.

## Graphics quality

The scene picks a starting quality, then lowers it if frames run late and raises it again, up to `high`, when there is room. To fix the level, add `?quality=` to the address, for example http://localhost:5173/?quality=low.

| Level    | Pixels drawn, at most | Hairs drawn | Glow |
| -------- | --------------------- | ----------- | ---- |
| `lowest` | 0.5 million           | 25%         | No   |
| `low`    | 0.9 million           | 40%         | No   |
| `medium` | 1.5 million           | 65%         | Yes  |
| `high`   | 2.0 million           | 100%        | Yes  |
| `ultra`  | 3.2 million           | 100%        | Yes  |

Most computers start at `high`. Touch devices, and computers with 4 GB of memory or less or 4 processor cores or fewer, start at `medium`. `ultra` is only used if you ask for it.

It runs at 60 frames a second in Chrome on an Apple M1 with 8 GB of memory. The screen stays blank for about 2 seconds at the start while textures are generated. Other graphics chips and browsers have not been tested. [GRAPHICS_PLAN.md](GRAPHICS_PLAN.md) has the approach, budgets, measurements and a before-and-after comparison.

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` runs the frame loop. `docs/screenshots/` holds the pictures on this page and in the graphics plan, and is not part of the app.

| Module in `src/` | Purpose                                                                      |
| ---------------- | ---------------------------------------------------------------------------- |
| `utils.ts`       | Maths helpers and seeded random streams                                      |
| `quality.ts`     | Quality levels, and stepping between them as the frame rate changes          |
| `scene.ts`       | Renderer, scene, camera and the values every shader shares                   |
| `view.ts`        | Antialiased drawing, glow and vignette                                       |
| `environment.ts` | Moonlight, night garden backdrop, reflections and drifting motes             |
| `noise.ts`       | Tileable noise                                                               |
| `textures.ts`    | Relief and patterns, computed at load                                        |
| `geometry.ts`    | Shape builders, and `Part`, which merges a rigid part into one mesh          |
| `surface.ts`     | The material behind the butterfly's body and the plants                      |
| `iridescence.ts` | Colours that drift around the wheel, shared by wings, body and hair          |
| `flex.ts`        | Wing bending, shared by each wing, its shadow and its fringe                 |
| `hair.ts`        | Every strand: pile, bristles, wing fringe, stem fuzz and grass               |
| `butterfly/`     | The butterfly: skeleton (`rig.ts`), trunk, head, legs, and wings in three parts: pattern, material and assembly |
| `flower/`        | The coneflower (`rig.ts`, cone, petals, stem), dew, and the plants around it |
| `behaviour.ts`   | State machine and per-frame animation                                        |
| `controls.ts`    | Drag, zoom and resize handling                                               |

## Things to know before editing

- **Each module has its own random stream**, so changing one part of the scene does not reshuffle another. The seed in `behaviour.ts` decides how long each flight and visit lasts.
- **Colour and finish belong to vertices, not materials.** Give each piece its own when adding it to a `Part`; everything in the part is then drawn in one call.
- **Wings are painted as data, not colour.** `wings.ts` paints brightness, hue offset and strength of iridescence; `wingMaterial.ts` turns that into drifting colour, one scale at a time.
- **Things with per-copy colours need a material of their own.** This version of Three.js drops those colours if the material is shared with something that has none.
- **Three.js is pinned to 0.128.0**, the version the scene was designed with. Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
