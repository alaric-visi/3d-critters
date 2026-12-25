# Graphics upgrade plan

Goal: far more visible detail, above all in the hammerhead worm, while still running smoothly on a computer with 8 GB of memory.

Status: done. The results are at the end.

![Three pairs of pictures, the original on the left and the new version on the right: the opening view, a close-up, and feeding](docs/screenshots/before-after.jpg)

## Principles

1. **Bend the worms on the graphics chip.** The original rebuilt both worms point by point on the processor in every frame, which kept them coarse. Each worm is now modelled once, straight and finely detailed, and the graphics chip bends it along a line of nodes.
2. **Cap the pixels.** On a double-density display the original drew 5.2 million pixels. That was most of its cost, so capping them pays for the new detail.
3. **Bake once, sample often.** Fine relief is computed at load into small tiling textures.
4. **Measure and adapt.** Quality steps down when frames run late, and back up when there is room.
5. **Keep the story.** Search, track, coil, feed and leave stay in the same order at about the same pace. How the worm moves through them is redone.

## Budgets

| Resource | Budget |
| --- | --- |
| Time per frame at the default quality | under 12 ms on an 8 GB Apple M1 |
| Draw calls per frame, shadows included | under 60 |
| Triangles per frame, shadows included | under 1.5 million |
| Textures | under 64 MB including mipmaps |
| Pixels drawn | 1.9 million by default, 3.2 million at most |

## What was wrong with the worm

| Problem | Cause | Fix |
| --- | --- | --- |
| Creases and torn folds when it coils | Overlapping turns were pushed apart point by point, and "up" was guessed from the nearest bit of prey | The coil is an exact curve around the prey, carrying its own "up" |
| Head looks stuck on | A separate, rigid mesh | One continuous skin from the front edge to the tail |
| Slides like a ribbon | Only the width wobbled | Contraction waves, a raised and swinging front, rippling edges, and a sole that drapes over the ground |
| Passes straight through the earthworm | Neither worm knew where the other was | The hammerhead goes round, and strikes only when it has a clear way. Touching parts are pushed to the surface. The earthworm climbs over it or flinches aside |
| Flat and undefined close up | A 1024 x 256 picture stretched over the whole body | Stripes drawn in the shader, skin relief, wrinkles where the body bends, eyespots, slime |

## Code problems, and what fixes them

| Problem | Where | Fix |
| --- | --- | --- |
| Long method | `update`, 214 lines | One function per state and per body part |
| Type codes | Two long `if` chains on the mode | A table of states for each worm |
| Inappropriate intimacy | `bodyMeshes.ts` reaches into five modules; scratch vectors are shared between modules | Each worm owns its shape, pose and drawing |
| Duplicate code | Two copies each of tube building, chain following and trail laying | One `Spine` for both worms |
| Hidden coupling | Import order sets one shared random stream | A random stream per module |
| Memory leak | Worm castings were rebuilt for every burrow and never freed | One burrow, moved |
| Stutter | Every new burrow recalculated 90,601 ground points | A small patch around the burrow |
| Dead code | `TS`, `wr`, `anchor`, `out`, `gr`, unused options | Delete |

## Work

| Area | Change |
| --- | --- |
| Hammerhead | Sculpted fan-shaped head, 150 eyespots, five stripes and a collar, creeping sole, mucus beads, frilled feeding tube |
| Earthworm | Ringed segments, swollen saddle, blood vessel under the skin, squeezing waves as it crawls |
| Ground | Crumbly soil with clods and pebbles, puddles that ripple in the rain, veined leaves, mossy twigs, moss, toadstools |
| Rain | Streaks and splashes animated by the graphics chip |
| Light | High-dynamic-range surroundings, blurred night garden, soft glow |
| Safety | Pixel cap and automatic quality levels |

## Results

Measured in headless Chrome on an Apple M1 with 8 GB of memory, in a 1440 x 900 window. Each time is the median of nine runs of 20 frames, waiting for the graphics chip to finish.

| Time per frame | Original | New |
| --- | --- | --- |
| Double-density display, opening view | 16.4 ms | 12.0 ms |
| Double-density display, feeding | 18.2 ms | 11.6 ms |
| Standard display, opening view | 7.1 ms | 9.5 ms |

The gain on a double-density display comes from the pixel cap. For the same number of pixels, as on the standard display, the new version costs about a third more, and still leaves room at 60 frames a second.

| Resource | Original | New | Budget met |
| --- | --- | --- | --- |
| Frame rate shown, double-density display | 52 | 60 | |
| Draw calls, opening view / feeding | 32 / 43 | 33 / 41 | Yes |
| Triangles, opening view / feeding | 0.29 / 0.30 million | 1.50 / 1.63 million | Slightly over when feeding |
| Textures, calculated | | 24 MB | Yes |
| Memory of the page and graphics processes | 656 MB | 547 MB | |
| JavaScript heap | 15 MB | 48 MB | |
| Download, compressed | 144 kB | 160 kB | |
| Time to load | 0.4 s | 1.5 s | |

These times were taken before the two worms were made solid to each other. That added nothing to draw, and moving both worms now takes about 1.1 ms of processor time per frame during a hunt. The times could not be repeated exactly, because the computer was on a nearly empty battery and everything ran slower. Measured in turn under those conditions, the original took 25 ms and the new version 20 ms for the opening view, and 33 ms and 18 ms when feeding.

Memory and frame rate were measured once each, with the original on its development server and the new version built.

| Quality level | Time per frame | Triangles |
| --- | --- | --- |
| `lowest` | 4.7 ms | 0.96 million |
| `low` | 6.8 ms | 1.12 million |
| `medium` | 10.0 ms | 1.31 million |
| `high` | 12.0 ms | 1.50 million |
| `ultra` | 17.1 ms | 1.50 million |

`ultra` is too slow for 60 frames a second on this computer, so it is never chosen automatically.

### Checks passed

- Eight minutes and five hunts, frame by frame: the worm's body never tears, bends by more than 22 degrees between neighbouring nodes, or sinks visibly into the ground.
- The same eight minutes, for the two bodies overlapping. The earthworm is 0.1 in radius, so 0.1 is right through the middle. "Before" is an earlier version of this upgrade, over three minutes.

| Deepest overlap | Before | Now |
| --- | --- | --- |
| Earthworm crawling free | 0.124 | None |
| Being wrapped and eaten | 0.117 | 0.039, and over 0.02 for under a second in all |

- For about a quarter of a second in those eight minutes, the tip of the hammerhead's tail overlaps its own body.
- Quality steps down when frames run late, recovers afterwards, and returns to full detail if stepping down does not help.
- Reduced motion: no hunt starts and the camera does not orbit.
- Phone-sized window, resizing, dragging and zooming.
- Type-check and production build.

### Not tested

- Real phones and tablets, Safari, Firefox, Windows, and graphics chips other than the M1.
- Computers with 4 GB of memory.
