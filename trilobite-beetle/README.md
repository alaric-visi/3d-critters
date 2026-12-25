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

- Creeps along the log, planting its feet on the bark
- Stops to graze on slime mould, which shrinks
- Now and then clamps down flat in defence

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera orbits slowly when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself and the animal walks to the first patch of slime mould and stays there.

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` imports the modules below in order and runs the frame loop.

| Module in `src/` | Purpose                                                      |
| ---------------- | ------------------------------------------------------------ |
| `utils.ts`       | Maths helpers and the seeded random generator                |
| `scene.ts`       | Renderer, scene, camera and environment lighting             |
| `iridescence.ts` | Shader material whose hue shifts with time and viewing angle |
| `helpers.ts`     | Shared geometry, texture and mesh helpers                    |
| `textures.ts`    | The armour-plate pattern                                     |
| `beetle.ts`      | The beetle: overlapping plates, retractable head and legs    |
| `log.ts`         | The scrolling log, moss, fungi, slime mould and lights       |
| `behaviour.ts`   | State machine and per-frame animation                        |
| `controls.ts`    | Drag, zoom and resize handling                               |

## Things to know before editing

- **Import order in `main.ts` matters.** Modules add their part of the scene when first imported and share one seeded random generator, so reordering them changes how the scene is generated.
- **Three.js is pinned to 0.128.0**, the version the scene was designed with. Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
