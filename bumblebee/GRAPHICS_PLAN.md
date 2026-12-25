# Graphics upgrade plan

Goal: far more visible detail, while still running smoothly on a computer with 8 GB of memory.

## Principles

1. **Spend where it is cheap.** The original drew 505k triangles in 393 draw calls and shaded 5.2 million pixels. The pixels and draw calls were the cost, not the triangles. Merge what moves together, cap the pixels, and spend the savings on detail.
2. **Bake once, sample often.** Fine relief is computed at load into small textures instead of being recalculated for every pixel of every frame.
3. **Detail follows distance.** Hair thins out as it gets smaller on screen, and the strands that remain widen to cover the gap.
4. **Measure and adapt.** Quality steps down when frames run late, and back up when there is room.
5. **Leave the bee's behaviour alone.** The refactor must reproduce every recorded movement of the original.

## Budgets

| Resource | Budget |
| --- | --- |
| Time per frame at the default quality | under 12 ms on an 8 GB Apple M1 |
| Draw calls per frame | fewer than the original 393 |
| Triangles per frame | under 1.5 million |
| Textures | under 64 MB including mipmaps |
| Pixels drawn | 2 million by default, 3.2 million at most |

## Work

| Area | Change |
| --- | --- |
| Structure | Split the 560-line bee and 300-line nest modules by part, give each its own random stream, remove the import-order trap, break the 180-line `update` into named steps |
| Draw calls | Colour and surface settings move from materials to vertices, so each rigid part is one mesh |
| Pile | Curved, tapered, camera-facing hairs shaded as fibres and as a coat, attached to the segments that move |
| Body | Overlapping abdominal plates, sculpted head, faceted eyes, jointed legs, pollen baskets |
| Wings | Curved, tapering veins, raised relief, thin-film colour, soft motion blur |
| Nest | Papery silk cocoons, lumpy wax that lets light through, honey with depth |
| Ground | Sculpted hollow, baked soil relief, curved grass, moss cushions, dead leaves, pebbles |
| Light | High-dynamic-range surroundings, blurred woodland backdrop, drifting pollen, soft glow |
| Safety | Pixel cap and automatic quality levels |

## Bugs found on the way

- The bee jumped on the first frame, because perch positions were worked out before the nest was in its place.
- Modules shared one random stream, so editing or reordering any of them reshuffled the whole scene.

## Results

Measured in Chrome on an Apple M1 with 8 GB of memory, in a 1440 x 900 window on a double-density display.

![The original and the new version side by side: face, tail and nest](docs/screenshots/before-after.jpg)

| | Original | New, `high` |
| --- | --- | --- |
| Frames a second, opening view | 50 | 60 |
| Frames a second, closest zoom | 40 | 60 |
| Time to draw a frame | 20.8 ms | 12.7 ms |
| Draw calls | 393 | 251 |
| Triangles | 505k | 1,146k |
| Pixels drawn | 5.2 million | 2.0 million |
| Graphics process memory | 478 MB | 369 MB |
| Page process memory | 55 MB | 104 to 153 MB |
| Load time, built version | 0.3 s | 2.0 s |

60 frames a second allows 16.7 ms per frame. The 12 ms budget was missed by 0.7 ms; the other budgets were met. Textures total about 32 MB.

On an ordinary-density display both versions draw the same number of pixels and take about the same time: 11.3 ms new, 11.1 ms original.

| Quality | Pixels, at most | Time per frame |
| --- | --- | --- |
| `lowest` | 0.5 million | 10.0 ms |
| `low` | 0.9 million | 10.5 ms |
| `medium` | 1.5 million | 10.8 ms |
| `high` | 2.0 million | 12.7 ms |
| `ultra` | 3.2 million | 15.5 ms |

About 4 ms of every figure is there even with nothing in the scene. The lower levels save less than their pixel counts suggest, because most of the solid shapes are drawn at every level. If a slower chip needs more help, simplify those next.

The animation was compared with the original every 10 frames over six simulated minutes, with normal and with reduced motion: 156 values covering the body, wings, legs, head and pollen loads. They differ in the first few seconds, where the jump was fixed, and match after that.

Not tested: computers with other graphics chips, and browsers other than Chrome.
