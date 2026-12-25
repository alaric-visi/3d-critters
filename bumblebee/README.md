# Bumblebee

A bumblebee working between open air and its nest, a mossy hollow with a brood clump and honey pots. Built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

![A furry yellow and black bumblebee with a white tail hovering over a nest of woven grass, cocoons and honey pots](docs/screenshots/nest-and-bee.jpg)

| | |
| --- | --- |
| ![Close-up of the bee's furry face with a large faceted eye and jointed antennae](docs/screenshots/face.jpg)<br>Faceted eyes, jointed antennae and dense pile | ![Clear, veined wings folded over the back, seen from behind](docs/screenshots/wings.jpg)<br>Clear, veined wings at rest |
| ![The bee's white tail and black and yellow banded abdomen](docs/screenshots/tail.jpg)<br>Banded coat, hair by hair | ![A heap of pale silk cocoons, one hatched and holding pollen, ringed by honey pots](docs/screenshots/nest.jpg)<br>Silk cocoons and honey pots |

## Getting started

Requires Node.js 18, 20 or 22+.

```bash
npm install
npm run dev
```

Then open the address Vite prints, usually http://localhost:5173.

| Command             | What it does                                 |
| ------------------- | -------------------------------------------- |
| `npm run dev`       | Start the development server with live reload |
| `npm run build`     | Type-check, then build to `dist/`            |
| `npm run preview`   | Serve the built `dist/` locally              |
| `npm run typecheck` | Type-check only                              |

`dist/` can be hosted as static files from any folder. It has to be served over HTTP; opening `dist/index.html` directly from disk will not work.

## What you'll see

The bee repeats this routine:

1. Forages in wandering flight and returns with full pollen baskets
2. Lands on the brood clump and unloads pollen
3. Hops to a honey pot and drinks
4. Fans the nest, then leaves again

| | |
| --- | --- |
| ![The bee flying over grass with orange pollen on its hind leg and its nest behind](docs/screenshots/foraging.jpg)<br>Foraging | ![The bee standing on top of the cocoons](docs/screenshots/brood-clump.jpg)<br>On the brood clump |
| ![The bee with its head down over a honey pot](docs/screenshots/drinking.jpg)<br>Drinking | ![The bee on a honey pot with its wings spread and beating](docs/screenshots/fanning.jpg)<br>Fanning |

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera orbits slowly when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself and the animal keeps foraging and never lands.

## Graphics quality

The scene picks a starting quality, then lowers it if frames run late and raises it again, up to `high`, when there is room. To fix the level, add `?quality=` to the address, for example http://localhost:5173/?quality=low.

| Level    | Pixels drawn, at most | Hairs drawn | Glow |
| -------- | --------------------- | ----------- | ---- |
| `lowest` | 0.5 million           | 25%         | No   |
| `low`    | 0.9 million           | 40%         | No   |
| `medium` | 1.5 million           | 65%         | Yes  |
| `high`   | 2.0 million           | 100%        | Yes  |
| `ultra`  | 3.2 million           | 100%        | Yes  |

Most computers start at `high`. Touch devices, and computers with 4 GB of memory or less or 4 processor cores or fewer, start at `medium`. `ultra` is only used if you ask for it, because it drops frames in close-ups on an 8 GB machine.

It runs at 60 frames a second in Chrome on an Apple M1 with 8 GB of memory. The screen stays blank for about 2 seconds at the start while textures are generated. Other graphics chips and browsers have not been tested. [GRAPHICS_PLAN.md](GRAPHICS_PLAN.md) has the approach, budgets, measurements and a before-and-after comparison.

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` runs the frame loop. `docs/screenshots/` holds the pictures on this page and in the graphics plan, and is not part of the app.

| Module in `src/` | Purpose                                                               |
| ---------------- | --------------------------------------------------------------------- |
| `utils.ts`       | Maths helpers and seeded random streams                               |
| `quality.ts`     | Quality levels, and stepping between them as the frame rate changes   |
| `scene.ts`       | Renderer, scene, camera and the values every shader shares            |
| `view.ts`        | Antialiased drawing, glow and vignette                                |
| `environment.ts` | Sunlight, woodland backdrop, reflections and drifting pollen          |
| `noise.ts`       | Tileable noise                                                        |
| `textures.ts`    | Relief and patterns, computed at load                                 |
| `geometry.ts`    | Shape builders, and `Part`, which merges a rigid part into one mesh   |
| `surface.ts`     | The material behind shell, wax, silk, soil and leaves                 |
| `iridescence.ts` | Wing membrane and wing blur                                           |
| `hair.ts`        | Every strand: pile, bristles, straw, moss, grass and loose silk       |
| `bee/`           | The bee: skeleton (`rig.ts`), trunk, head, legs and wings             |
| `nest/`          | Hollow (`rig.ts`), ground, bedding, brood, pots and falling pollen    |
| `behaviour.ts`   | State machine and per-frame animation                                 |
| `controls.ts`    | Drag, zoom and resize handling                                        |

## Things to know before editing

- **Each module has its own random stream**, so changing one part of the scene does not reshuffle another. The seed in `behaviour.ts` decides flight times and which pot is visited.
- **Colour and finish belong to vertices, not materials.** Give each piece its own when adding it to a `Part`; everything in the part is then drawn in one call.
- **Things with per-copy colours need a material of their own.** This version of Three.js drops those colours if the material is shared with something that has none.
- **Three.js is pinned to 0.128.0**, the version the scene was designed with. Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
