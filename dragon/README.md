# Dragon

A dragon circling and perching on a rock pinnacle above a sea of clouds at sunset. Built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

![A dragon with fiery scales roaring, a long tongue behind rows of teeth, above a sea of clouds](docs/screenshots/roar.jpg)

| | |
| --- | --- |
| ![A teal dragon seen from below, sunlight glowing through its veined orange wings](docs/screenshots/flight.jpg)<br>Veined wings that glow against the sun | ![A green dragon breathing fire onto a glowing boulder](docs/screenshots/fire.jpg)<br>Fire, smoke and a boulder heated until it glows |
| ![Close-up of an amber eye with a slit pupil among overlapping scales](docs/screenshots/eye.jpg)<br>Every scale is a shape of its own | ![The dragon from behind on a cracked, grassy summit](docs/screenshots/summit.jpg)<br>Cracked rock, lichen and grass |

[Before and after](docs/screenshots/before-after.jpg). How it was done, with measurements: [GRAPHICS_PLAN.md](GRAPHICS_PLAN.md).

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

- Soars around the spire
- Lands with braking wingbeats that raise dust and knock stones loose
- Folds its wings, looks around and roars
- Breathes fire at a boulder until it glows
- Leaps back into the air

## Controls

- **Drag** to look around
- **Scroll** or **pinch** to zoom

The camera orbits slowly when you are not dragging. If your system is set to reduce motion, the camera stops moving by itself and the animal keeps soaring and never lands.

## Quality levels

The scene starts at `high` (`medium` on phones and modest machines), steps down if frames run late, and steps back up when there is room. To fix a level, add it to the address, for example `http://localhost:5173/?quality=low`.

| Level    | Most pixels drawn | Milliseconds per frame, flight / fire close up |
| -------- | ----------------- | ---------------------------------------------- |
| `lowest` | 0.5 million       | 3.8 / 4.5                                      |
| `low`    | 0.9 million       | 5.0 / 5.8                                      |
| `medium` | 1.5 million       | 8.2 / 9.3                                      |
| `high`   | 2 million         | 10.1 / 11.6                                    |
| `ultra`  | 3.2 million       | 14.0 / 15.2                                    |

Measured on an Apple M1 with 8 GB and a Retina display. `ultra` is never chosen automatically.

## Project structure

`index.html` holds the canvas, `src/style.css` the page styles, and `src/main.ts` runs the frame loop.

| Module in `src/`       | Purpose                                                               |
| ---------------------- | --------------------------------------------------------------------- |
| `scene.ts`             | Renderer, scene, camera and values shared by every shader             |
| `view.ts`              | Draws a frame: solid things, clouds and fire, glow, sun shafts, tone  |
| `quality.ts`           | Quality levels and automatic adjustment                               |
| `sky.ts`, `clouds.ts`  | Sunset, lights and reflections; the sea of clouds                     |
| `particles.ts`         | Drawing of dust, smoke, fire and sparks                               |
| `relief.ts`, `noise.ts` | Textures computed at load, and the noise behind them                 |
| `controls.ts`          | Drag, zoom and camera framing                                         |
| `utils.ts`             | Maths helpers and seeded random streams                               |
| **`pinnacle/`**        |                                                                       |
| `shape.ts`             | Bare form of the rock, which feet and stones rest on                  |
| `spire.ts`, `stone.ts`, `boulder.ts` | Cliff, summit, stones and the boulder that heats        |
| `rock.ts`, `grass.ts`, `peaks.ts` | Rock material, wind-blown grass and the far peaks          |
| **`dragon/`**          |                                                                       |
| `pose.ts`              | What the behaviour asks of the body                                   |
| `rig.ts`               | Bone frames sent to the graphics chip                                 |
| `sculpt.ts`            | Builds skin, scales, plates and spikes into one mesh                  |
| `spine.ts`, `body.ts`, `head.ts`, `limb.ts`, `legs.ts`, `wings.ts` | Shape and movement of each part |
| `hide.ts`, `eyes.ts`, `membrane.ts`, `paints.ts` | Materials and colours                       |
| **`behaviour/`**       |                                                                       |
| `flight.ts`            | Flight modes, steering, wingbeats and gaze                            |
| `effects.ts`, `stones.ts` | Fire, smoke and dust; loose stones                                 |

## Things to know before editing

- **The dragon's vertices are placed on the graphics chip.** To add a part, give it frames with `addChain`, build it with a `Sculpture`, and set its frames each time the dragon is posed.
- **Three.js is pinned to 0.128.0**, the version the scene was designed with. Later releases changed colour management, lighting and shader internals, so upgrading will change the look and may break the custom shaders.
