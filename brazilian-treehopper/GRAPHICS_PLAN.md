# Graphics upgrade plan

Goal: far more visible detail, while still running smoothly on a computer with 8 GB of memory.

## Principles

1. **Spend where it is cheap.** The original used 329 draw calls for only 194k triangles. Draw calls and shaded pixels were the cost, not geometry. Merge parts that move together, then spend the savings on detail.
2. **Bake once, sample often.** Fine relief is computed at load into small textures instead of being recalculated for every pixel of every frame.
3. **Cap the pixels.** Resolution drives both memory use and GPU time, so it has a fixed budget however large or dense the display is.
4. **Measure and adapt.** Quality steps down when frames run late, and back up when there is room.

## Budgets

| Resource | Budget |
| --- | --- |
| Draw calls per frame | fewer than the original 329 |
| Triangles per frame | under 1 million |
| Textures | under 64 MB including mipmaps |
| Pixels drawn | 3.2 million at most |

## Work

| Area | Change |
| --- | --- |
| Structure | Split the 500-line insect module by body part, give each module its own random stream, remove the import-order trap |
| Draw calls | Colour and surface settings move from materials to vertices, so each rigid part is one mesh |
| Body | Smoothly blended, sculpted surfaces in place of overlapping spheres |
| Surface | Baked micro-relief, lacquer reflection, cavity shading |
| Globes and eyes | Relief baked per pixel; one shared texture for all five globes |
| Hair | Curved, tapered, camera-facing strands shaded as fibres, far more of them |
| Wings | Curved, tapering veins, raised relief, thin-film colour |
| Stem | Real relief, bark and lichen, fuzz, dew, serrated translucent leaves |
| Light | High-dynamic-range studio lighting, blurred backdrop, pollen, soft glow |
| Safety | Pixel cap and automatic quality levels |

## Bugs found on the way

- The stalk and spine were built inside out, so their far inner walls were being drawn.
- Leaves and thorns swapped sides every time the stem scroll wrapped.
- Leaf veins ran across the leaf instead of along it.
- Feet sank through the curve of the stem, leaving toes detached from legs.
- Leg tubes were open at the ends.

## Results

Measured in Chrome on an Apple M1 with 8 GB of memory, in a 1440 x 900 window on a double-density display, opening view.

| | Original | New, `high` |
| --- | --- | --- |
| Draw calls | 329 | 159 |
| Triangles | 194k | 993k |
| Pixels drawn | 5.2 million | 2.3 million |
| Time per frame | 8.4 ms | 9.1 ms |
| Graphics process memory | 406 MB | 319 MB |
| Page process memory | 52 MB | 138 MB |
| Whole browser memory | 634 MB | 630 MB |
| Load time, development server | 0.3 s | 1.8 s |

60 frames a second allows 16.7 ms per frame. Textures total about 35 MB.

On an ordinary-density display both versions draw the same number of pixels, and the new one costs more: 6.6 ms against 3.7 ms.

| Quality | Pixels, at most | Time per frame |
| --- | --- | --- |
| `lowest` | 0.5 million | 3.9 ms |
| `low` | 0.9 million | 5.0 ms |
| `medium` | 1.5 million | 6.6 ms |
| `high` | 2.3 million | 9.1 ms |
| `ultra` | 3.2 million | 10.7 ms |

The animation was compared with the original every 10 frames over six simulated minutes, covering body, helmet, head, wings and feet. Every sampled value matched.

Not tested: computers with other graphics chips, and browsers other than Chrome.
