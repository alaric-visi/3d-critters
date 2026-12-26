# Graphics upgrade plan

Goal: far more visible detail, above all in the beetle, while still running smoothly on a computer with 8 GB of memory.

Status: done. Results are at the end.

![Original on the left, new version on the right](docs/screenshots/before-after.jpg)

## Principles

1. **Spend on shape, save on pixels.** The original draws 5.2 million pixels in a 1440 x 900 window on a double-density display, but only 0.12 million triangles. Capping the pixels pays for real, modelled armour.
2. **One beetle, one draw.** Every plate, leg and feeler joins a single mesh, moved by a skeleton on the graphics chip.
3. **Everything touches the bark.** Feet, plates, moss and slime all read the same height map, so nothing floats or sinks.
4. **Movement comes from distance walked.** Steps, the ripple along the body and the tail's grip share one cycle, so planted feet cannot slide.
5. **Measure and adapt.** Quality steps down when frames run late, and back up when there is room.
6. **Keep the story.** Creep, graze on slime mould, look around, clamp down.

## Budgets

| Resource | Budget |
| --- | --- |
| Time per frame at the default quality | under 14 ms on an 8 GB Apple M1 |
| Draw calls per frame, shadows included | under 60 |
| Triangles per frame, shadows included | under 1.5 million |
| Textures | under 64 MB including mipmaps |
| Pixels drawn | 1.9 million by default, 3.2 million at most |

## What was wrong with the beetle

| Problem | Cause | Fix |
| --- | --- | --- |
| Undefined shape | Nine near-identical sheets in a row | True anatomy: a hooded shield, two broad thorax plates, then a narrower tail of nine segments with swept-back spines |
| Plates look like bent paper | Single-sided sheets with a second sheet floating below | Closed shells with thickness, rolled rims and a ridge |
| Bumps look like bolts | Metal balls laid on top | Tubercles raised out of the plate itself, in rows, plus fine granules |
| Neon, plastic colour | Hue cycles through the rainbow with nearly full saturation | Violet-black armour with ember-orange margins; the rainbow is only a thin sheen at glancing angles |
| Nothing between the plates | No body, only an ellipsoid | A soft, folded body and side lobes that show when the plates slide apart |
| Plates only wobble | Sine waves on a timer, unrelated to walking | A concertina ripple from tail to head, in step with the legs |
| Body is a rigid bar | Every plate sits on one straight line | Each plate follows the path of the one in front, and rides the bark beneath it |
| Legs are sticks that shuffle | Two cones and a cylinder, short steps | Jointed, spiny legs with claws, stepping in a wave from back to front |
| Head barely visible | An ellipsoid with cones | Domed head on a stretching neck, with eyes, jaws, palps and jointed feelers that tap the bark |

## Code problems, and what fixes them

| Problem | Where | Fix |
| --- | --- | --- |
| Long method | `update`, 145 lines doing seven jobs | A table of states, and one `update` per part of the scene |
| Type code | One `if` chain on the mode, another on `kind` | Each state says what it does and what follows it |
| Inappropriate intimacy | `behaviour.ts` imports 10 names from `beetle.ts` and 7 from `log.ts` | Behaviour states an intent; the animal carries it out |
| Large module | `beetle.ts` and `log.ts` each do shape, materials and placing | One module for each |
| Hidden coupling | Import order sets one shared random stream; the log's size lives in `beetle.ts` | A random stream per module; the log owns its shape |
| Work repeated every frame | Vectors created in the leg loop, every prop walked, 240 specks moved on the processor | Reused scratch values, props parented to pieces of log, specks moved by the graphics chip |
| Dead code | `* 0`, `* 0.0`, `randDir`, `lerp`, `Math.sqrt(LOG_R * LOG_R - 0) - LOG_R` | Delete |

## Work

| Area | Change |
| --- | --- |
| Beetle | Plates, soft body, head, legs, skeleton, gait, ripple, clamping |
| Log | Furrowed bark plates, peeled patches of bare wood, damp hollows, lichen |
| Moss | Cushions of leafy shoots that bend out of the beetle's way |
| Fungi | Gilled, glowing *Mycena*; banded bracket shelves |
| Slime mould | A network grown by simulating the real organism, pulsing, and eaten where the mouth touches it |
| Light | High-dynamic-range surroundings, blurred forest backdrop, soft glow |
| Safety | Pixel cap and automatic quality levels |

## Results

Measured in headless Chrome on an Apple M1 with 8 GB of memory, in a 1440 x 900 window, running on battery. Each frame was forced to finish before the next began. The two versions were timed in turn, twice each, and the rounds agreed to within 0.3 ms.

| Time per frame | Original | New |
| --- | --- | --- |
| Double-density display, opening view | 18.3 ms | 13.8 ms |
| Double-density display, close up | 17.8 ms | 12.5 ms |
| Standard display, opening view | 11.0 ms | 12.0 ms |
| Standard display, close up | 10.7 ms | 10.6 ms |
| Of which processor | 2.1 to 2.9 ms | 1.1 to 1.3 ms |

A frame has 16.7 ms at 60 frames a second. On a double-density display the original missed that and the new version meets it, because the pixel cap pays for the detail. On a standard display nothing is capped, so the two cost about the same.

| Resource | Original | New | Budget met |
| --- | --- | --- | --- |
| Time per frame at the default quality | 18.3 ms | 13.8 ms | Yes, narrowly |
| Draw calls | 289 | 41 | Yes |
| Triangles | 0.12 million | 1.50 million | Yes, just |
| Pixels drawn | 5.2 million | 1.9 million | Yes |
| Textures and shadow map, calculated | | about 37 MB | Yes |
| JavaScript heap, after clearing garbage | | 47 MB | |
| JavaScript heap, while running | 9 to 13 MB | 55 to 90 MB | |
| Download, compressed | | 155 kB | |
| Time to load | | 2.2 s | |

The heap grew because the log's height map and the detailed shapes are kept in memory. The antialiased picture the scene is drawn into takes about 68 MB more at the default quality; the original's was larger, as it drew more pixels.

| Quality level | Opening view | Close up | Triangles |
| --- | --- | --- | --- |
| `lowest` | 9.8 ms | 9.4 ms | 1.05 million |
| `low` | 10.1 ms | 10.0 ms | 1.18 million |
| `medium` | 12.4 ms | 11.1 ms | 1.34 million |
| `high` | 13.8 ms | 12.5 ms | 1.50 million |
| `ultra` | 17.3 ms | 15.7 ms | 1.50 million |

`ultra` can miss 60 frames a second on this computer, so it is never chosen automatically. Below `medium` there is little left to gain here. Drawing simpler moss at those levels was tried and dropped, because it saved nothing measurable.

### Checks passed

- 80 simulated seconds, frame by frame: 135 steps, planted feet do not slide at all, no foot moves more than 0.044 in one frame (the beetle is about 2.5 long), and every leg reaches its mark except while folded in to hide (checked over 100 seconds).
- The plates never slide far enough apart to leave a gap.
- While grazing, the mouth stays 0.001 to 0.070 above the bark.
- Six simulated minutes, past the point where the log repeats: memory does not grow, and nothing is logged as an error.
- Quality steps down when frames run late, and recovers once they are smooth. After two steps down that takes over a minute.
- Reduced motion: the camera does not orbit, and the beetle walks to its first meal and stays.
- Phone-sized window, resizing, dragging and zooming with the wheel.
- Type-check and production build.

### Not tested

- Real phones and tablets, pinch to zoom, Safari, Firefox, Windows, and graphics chips other than the M1. An 8 GB computer with a weaker graphics chip will settle on a lower quality level.
- Computers with 4 GB of memory.
