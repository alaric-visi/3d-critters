# Graphics upgrade plan

Goal: far more visible detail, above all in the wasp, while still running smoothly on a computer with 8 GB of memory.

Status: done. See [Results](#results).

![Before and after](docs/screenshots/before-after.jpg)

## Principles

1. **Spend on shape, save on pixels.** The original draws 5.2 million pixels in a 1440 x 900 window on a double-density display, but only 0.08 million triangles, in 346 separate draws. Capping the pixels and joining the draws pays for real, modelled anatomy.
2. **One wasp, one draw.** Body, legs, feelers and hair join a single mesh, moved by a skeleton on the graphics chip. Only the eyes and wings, which need their own shaders, are separate.
3. **Crisp markings.** Each point stores its distance to the edge of a marking, not a colour, so black and yellow meet in a sharp line at any zoom.
4. **Everything touches the wood.** Feet, jaws and lichen all read the same height map.
5. **Planted feet do not slide.** A foot is fixed to the wood until it takes a step.
6. **Weight.** In flight the body follows its own acceleration: it leans into turns, and the legs and abdomen swing behind.
7. **Measure and adapt.** Quality steps down when frames run late, and back up when there is room.
8. **Keep the story.** Patrol, land, scrape backwards into a ball of pulp, leave marks, fly off.

## Budgets

| Resource | Budget |
| --- | --- |
| Time per frame at the default quality | under 14 ms on an 8 GB Apple M1 |
| Draw calls per frame, shadows included | under 60 |
| Triangles per frame, shadows included | under 1.5 million |
| Textures | under 64 MB including mipmaps |
| Pixels drawn | 1.9 million by default, 3.2 million at most |

## What was wrong with the wasp

| Problem | Cause | Fix |
| --- | --- | --- |
| Undefined shape | About 40 stretched balls, tubes and cones | True anatomy: collar, back plates with their grooves, a pinched waist, six overlapping abdominal rings |
| Does not read as a wasp | Hue cycles through the rainbow, so it is often pink and green | Black and yellow, with only a faint violet sheen on the black |
| Abdomen looks like stacked lampshades | Open-ended bands with stepped edges | Closed rings that slide inside one another and pump as it breathes |
| Face is a blob | Balls for the skull, face and eyes | Kidney-shaped faceted eyes, three small eyes on the crown, a shield-shaped face plate with the black anchor mark, toothed jaws |
| Legs come apart | Parts are separate tubes that do not meet at the joints | Jointed legs with rounded knees, spurs, hairs, five-part feet and claws |
| Wings are ghosts | Five see-through copies held at fixed angles | Real wings with veins that beat in a figure of eight, blurring into a smooth fan at speed, and folding lengthwise at rest as a real wasp's do |
| Body is rigid in the air | Position follows a formula; legs are frozen in one pose | Flight steered by acceleration, with legs trailing, abdomen swinging, and pauses to hover |
| Landing pops | Feet snap to the wood | Legs reach out, touch one after another and take the weight; take-off crouches and springs |
| Scraping is a nod | Head turns on a timer | Strokes that pull back in time with the jaws, forelegs that turn the ball, and feelers that tap the wood |

## Code problems, and what fixes them

| Problem | Where | Fix |
| --- | --- | --- |
| Long method | `update`, 170 lines doing nine jobs | One `update` per part of the wasp |
| Type code | `if` chain on the mode, and `perched` flags tested in a dozen places | A table of states, each saying what it asks for and what follows |
| Inappropriate intimacy | `behaviour.ts` imports 10 names from `wasp.ts` and 4 from `fence.ts` | Behaviour states an intent; the wasp carries it out |
| Large module | `wasp.ts` does shape, materials and placing; `fence.ts` also holds the lights and dust | One module for each |
| Hidden coupling | Import order sets one shared random stream | A random stream per module |
| Work repeated every frame | Vectors created throughout `update`; 200 specks moved on the processor; a 4 MB texture sent again for each scrape | Reused scratch values; specks moved by the graphics chip; scrapes drawn there directly |

## Work

| Area | Change |
| --- | --- |
| Shared engine | Copy the surface material, quality ladder, glow and noise already proven in the trilobite beetle, so that this project still stands alone |
| Wasp | Anatomy, markings, hair, eyes, skeleton, wings, gait, flight |
| Fence | Weathered grain in relief, splits, knots, worn edges, posts, rusty nails, lichen and moss |
| Scrape marks | Fresh pale wood that shows where the jaws have been, and slowly weathers |
| Surroundings | Blurred meadow at dusk, grass that sways, soft low sun |
| Safety | Pixel cap and automatic quality levels |

## Results

Measured in headless Chrome on an Apple M1 with 8 GB of memory, in a 1440 x 900 window, on mains power. Each frame was forced to finish before the next began. The two versions were timed in turn. Ranges are from two rounds; single figures are from one.

| Time per frame, middle value | Original | New |
| --- | --- | --- |
| Double-density display, flying | 9.6 to 9.7 ms | 11.4 to 11.7 ms |
| Double-density display, on the wood | 10.5 to 11.7 ms | 11.0 ms |
| Standard display, flying | 4.5 ms | 9.5 ms |
| Of which processor | 0.9 to 1.7 ms | 0.9 to 1.1 ms |

A frame has 16.7 ms at 60 frames a second, and the slowest twentieth of the new version's frames took 12.7 ms, or 13.6 ms zoomed right in. On a double-density display the pixel cap pays for nearly all of the detail. On a standard display nothing is capped, so the new version costs about twice as much there, but still well within a frame.

| Resource | Original | New | Budget met |
| --- | --- | --- | --- |
| Time per frame at the default quality | 9.6 to 11.7 ms | 11.0 to 11.7 ms | Yes |
| Draw calls | 201 to 325 | 20 | Yes |
| Triangles | 0.05 to 0.07 million | 0.73 million | Yes |
| Pixels drawn | 5.2 million | 1.9 million | Yes |
| Textures and shadow map, calculated | | about 45 MB | Yes |
| JavaScript heap, after clearing garbage | 7 MB | 40 to 46 MB | |
| Download, compressed | | 163 kB | |
| Time to load, development server | | 1.5 to 2.4 s | |

The heap grew because the fence's height map and the detailed shapes are kept in memory.

| Quality level | Flying | Triangles |
| --- | --- | --- |
| `lowest` | 5.6 ms | 0.69 million |
| `low` | 7.6 ms | 0.70 million |
| `medium` | 10.3 ms | 0.72 million |
| `high` | 11.3 ms | 0.73 million |
| `ultra` | 14.6 ms | 0.73 million |

`high` is the default. `ultra` leaves little to spare on this computer, so it is never chosen automatically.

### Checks passed

- Three simulated minutes, frame by frame: 201 steps, and planted feet do not slide at all. Every planted leg reaches its foot, and no foot leaves the rail.
- For nine tenths of the time she is biting, her mouth is between 0.012 inside the wood and 0.015 above it. The wasp is about 1.9 long.
- The same with reduced motion: 327 steps, no sliding, and she stays on the rail. The camera does not orbit.
- Quality steps down when frames run late, recovers once they are smooth, and goes back to where it started if stepping down does not help.
- Production build, running live: dragging, zooming with the wheel, resizing and a phone-sized window. Memory stays at 40 MB, and nothing is logged as an error.
- Type-check and production build.

### Known limits

- At take-off the tip of the abdomen can dip 0.055 into the wood for a moment, and a feeler's tip can touch down 0.07 too deep.
- The wings beat 23 times a second. A real wasp's beat over a hundred times, which no screen could show.

### Not tested

- Real phones and tablets, pinch to zoom, Safari, Firefox, Windows, and graphics chips other than the M1. An 8 GB computer with a weaker graphics chip will settle on a lower quality level.
- Computers with 4 GB of memory.
