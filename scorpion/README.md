# Desert Scorpion

A scorpion hunting a cricket on a moonlit desert clay pan. Built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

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

- Wanders, tasting the ground with its pectines
- Freezes and turns when a cricket hops in
- Stalks, lunges and seizes it
- Stings it over its head and feeds
- Drops the remains and wanders on

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera orbits slowly when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself and no cricket appears, so the scorpion only wanders.

## Options

Add these to the address, for example `http://localhost:5173/?finish=natural&quality=medium`.

| Option | Values | Without it |
| --- | --- | --- |
| `finish` | `iridescent`, `natural` | `iridescent` |
| `quality` | `lowest`, `low`, `medium`, `high`, `ultra` | Starts at `high` (`medium` on phones and modest machines) and adjusts itself to the frame rate |

`GRAPHICS_PLAN.md` explains how the detail is paid for, with measurements.

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` runs the frame loop.

| In `src/` | Purpose |
| --- | --- |
| `scorpion/` | The scorpion, one file for each body part. `rig.ts` has the joints and colours, `plan.ts` the measurements |
| `cricket/` | The cricket and its poses |
| `behaviour/` | `motion.ts` decides, `gait.ts` places the feet, `pose.ts` moves the joints, `reach.ts` works out their angles, `prey.ts` runs the cricket |
| `ground/` | Cracked clay with height lookups, stones, twigs and grass, loose flakes, dust |
| `environment.ts` | Sky, reflections and moonlight |
| `skin.ts`, `hair.ts` | Join a jointed animal into one mesh, and its hair into another |
| `geometry.ts`, `noise.ts`, `textures.ts` | Shape builders, noise and baked relief |
| `surface.ts`, `iridescence.ts`, `finish.ts` | The material for everything solid, and the two looks |
| `scene.ts`, `view.ts`, `quality.ts` | Renderer and camera, antialiasing and glow, quality levels |
| `controls.ts`, `utils.ts` | Drag and zoom, maths helpers |

## Things to know before editing

- **Each module has its own seeded random stream**, so changing one does not rearrange the others.
- **Limbs are modelled lying along +X** from their joint, right side only, then mirrored. The tail lies along -Z.
- **Joints must be in place before `skin.build`** runs. Anything attached afterwards is left out.
- **`heightAt` and the picture of the clay come from the same shader code** in `ground/clay.ts`. Change it there and the feet follow.
- **Three.js is pinned to 0.128.0**, the version the scene was designed with. Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
