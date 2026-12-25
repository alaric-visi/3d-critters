# Graphics upgrade plan

Goal: far more visible detail, while still running smoothly on a computer with 8 GB of memory.

## Principles

1. **Spend where it is cheap.** The original used 247 draw calls for only 88k triangles, 80 of them for the antennae alone. Draw calls and shaded pixels were the cost, not geometry. Merge what moves together, cap the pixels, and spend the savings on detail.
2. **Bake once, sample often.** Fine relief is computed at load into small tiling textures instead of being painted across one huge one.
3. **Detail follows distance.** Hair thins out as it gets smaller on screen, and the strands that remain widen to cover the gap.
4. **Measure and adapt.** Quality steps down when frames run late, and back up when there is room.
5. **Leave the butterfly's behaviour alone.** The refactor must reproduce every recorded movement of the original.

## Budgets

| Resource | Budget |
| --- | --- |
| Time per frame at the default quality | under 12 ms on an 8 GB Apple M1 |
| Draw calls per frame | fewer than the original 247 |
| Triangles per frame | under 1.5 million |
| Textures | under 64 MB including mipmaps |
| Pixels drawn | 2 million by default, 3.2 million at most |

## Work

| Area | Change |
| --- | --- |
| Structure | Split the 350-line butterfly and 460-line wing modules by part, give each its own random stream, remove the import-order trap, break the 70-line `update` into named steps |
| Draw calls | Colour and finish move from materials to vertices, so each rigid part is one mesh; each antenna becomes one skinned mesh |
| Wings | Every scale drawn, each with one colour, tilt and shine; joined-up veins; light glowing through; a paler underside; a fringe of real hairs |
| Body | Dense pile, overlapping abdominal plates, sculpted head, faceted eyes, jointed legs, grooved proboscis |
| Flower | Curved spikes, open florets and pollen; ridged, notched, translucent petals; bracts; hairy stem; veined leaves; dew |
| Setting | Blurred night garden, neighbouring coneflowers and grass in place of the black void |
| Light | High-dynamic-range surroundings, shadows, soft glow |
| Safety | Pixel cap and automatic quality levels |

## Bugs found on the way

- The butterfly jumped just after the start, because the flower's position was read before the flower was in its place.
- Modules shared one random stream, so editing or reordering any of them reshuffled the whole scene.
- The proboscis reached past the flower instead of into it.
- Bald patches in the fur, wing veins that did not join up, and wings that flashed white when seen edge-on.
- The proboscis was rebuilt from scratch on every frame it moved, and every drifting mote was moved by the processor on every frame.

## Results

Measured in Chrome on an Apple M1 with 8 GB of memory, in a 1440 x 900 window, with the frame rate uncapped to find the time each frame takes. A 60-frames-a-second display allows 16.7 ms.

![The original and the new version side by side: in flight, face, open wings and flower](docs/screenshots/before-after.jpg)

| | Original | New, `high` |
| --- | --- | --- |
| Time per frame, double-density display, opening view | 5.4 ms | 6.1 ms |
| Time per frame, double-density display, closest zoom | 6.1 ms | 5.8 ms |
| Time per frame, standard display, opening view | 2.0 ms | 4.9 ms |
| Time per frame, standard display, closest zoom | 2.3 ms | 4.6 ms |
| Draw calls, shadows included | 248 | 160 |
| Triangles, shadows included | 88k | 889k to 921k |
| Pixels drawn, double-density display | 5.2 million | 2.0 million |
| Textures including mipmaps | not measured | 44 MB |
| Graphics process memory, double-density display | 508 MB | 350 MB |
| Page process memory | 119 MB | 228 MB |
| Time to first frame, production build | 0.6 to 0.9 s | 1.7 s |
| JavaScript, compressed | 142 KB | 162 KB |

The double-density gain comes from capping the pixels. On a standard display there is nothing to cap, so the new version costs about twice as much there, though still under a third of the time available.

| Level | Time per frame, opening view | Graphics process memory |
| --- | --- | --- |
| `lowest` | 3.0 ms | 204 MB |
| `low` | 3.6 ms | 238 MB |
| `medium` | 4.8 ms | 295 MB |
| `high` | 6.1 ms | 350 MB |
| `ultra` | 8.1 ms | 434 MB |

With the frame rate capped as usual, `high` holds 60 frames a second in the opening view and at the closest zoom.

Checks:

- **Movement:** 372 animated values, sampled 2,160 times over six simulated minutes, match the original exactly after the first 3.5 seconds, with and without reduced motion. Those first seconds differ only because the opening jump is fixed.
- **Final code clean-up:** seven views were identical, pixel for pixel, before and after it.
- **Quality levels:** with frames made to run late, the scene stepped down, then went back to full detail when stepping down did not help.

Not tested: other browsers, real phones, and other graphics chips, including the Intel graphics in many 8 GB laptops. The automatic quality levels are there for those.
