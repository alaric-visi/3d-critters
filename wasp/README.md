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

- Patrols the fence in flight
- Lands on the rail
- Walks backwards, scraping fibre into a pulp ball and leaving visible marks
- Flies off with the pulp and returns

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera orbits slowly when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself and the animal keeps patrolling and never lands.

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` imports the modules below in order and runs the frame loop.

| Module in `src/` | Purpose                                                      |
| ---------------- | ------------------------------------------------------------ |
| `utils.ts`       | Maths helpers and the seeded random generator                |
| `scene.ts`       | Renderer, scene, camera and environment lighting             |
| `iridescence.ts` | Shader material whose hue shifts with time and viewing angle |
| `helpers.ts`     | Shared geometry, texture and mesh helpers                    |
| `textures.ts`    | Body-band, eye and wing patterns                             |
| `wasp.ts`        | The insect: body, wings, legs and pulp ball                  |
| `fence.ts`       | The rail, posts, scrape-mark painting and lights             |
| `behaviour.ts`   | State machine and per-frame animation                        |
| `controls.ts`    | Drag, zoom and resize handling                               |

## Things to know before editing

- **Import order in `main.ts` matters.** Modules add their part of the scene when first imported and share one seeded random generator, so reordering them changes how the scene is generated.
- **Three.js is pinned to 0.128.0**, the version the scene was designed with. Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
