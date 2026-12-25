# Graphics upgrade plan

Goal: far more visible detail, while still running smoothly on a computer with 8 GB of memory.

## Principles

1. **Spend where it is cheap.** The original drew only 70k triangles, but took 214 draw calls and shaded 5.2 million pixels to do it. Pixels and draw calls were the cost, not geometry. Merge what moves together, cap the pixels, and spend the savings on detail.
2. **Pose on the graphics chip.** The dragon is one mesh. Each frame the processor works out about 370 bone frames and sends them as one 24 KB texture; the graphics chip does the rest.
3. **Bake once, sample often.** Fine relief and cloud shapes are computed at load into small tiling textures.
4. **Blurry things at half size.** Clouds, smoke and fire have no hard edges, so they are drawn at a quarter of the pixels and laid over the picture with care at the edges.
5. **Measure and adapt.** Quality steps down when frames run late, and back up when there is room.
6. **Leave the dragon's behaviour alone.** The refactor must reproduce every recorded movement of the original.

## Budgets

| Resource | Budget |
| --- | --- |
| Time per frame at the default quality | under 12 ms on an 8 GB Apple M1 |
| Draw calls per frame | fewer than the original 214 |
| Triangles per frame | about 1.5 million |
| Baked textures | under 64 MB including mipmaps |
| Pixels drawn | 2 million by default, 3.2 million at most |

## Code problems, and what fixes them

| Problem | Where | Fix |
| --- | --- | --- |
| Large module | `dragon.ts`, 620 lines: body, head, wings, legs, materials and lights | Extract modules by part |
| Long method | `update` (190 lines), `updateFx` (150), `wingPoints`, `buildHead` | Extract method; one function per flight mode |
| Type code | A five-way `if` on the flight mode | A table of modes, each with its own step |
| Hidden coupling | Import order sets one shared random stream; scratch vectors exported between modules | A random stream per module; private scratch values |
| Long parameter list | Particle callback with nine arguments | A particle object |
| Duplicate code | Four frame-building blocks, three vertex-bending loops, five `lerp(…, 1 - exp(…))` idioms | One helper each |
| Dead code | `angWrap`, unused options, a flat wing panel, `multiplyScalar(0)` terms | Delete |

## Work

| Area | Change |
| --- | --- |
| Scales | Every scale is a real overlapping, keeled shape with its own colour; broad plates down the throat and belly |
| Head | Sculpted skull and jaw, brows, lips, nostrils, eyes with depth, gums, ridged horns, webbed frill |
| Limbs | Muscled legs that bend smoothly at the joints; knuckled toes with hooked claws |
| Wings | Finger bones with joints; membranes with branching veins that glow when the sun is behind them |
| Rock | Ledges, cracks and relief at three sizes; lichen, wind-blown grass, gravel |
| Sky | High-dynamic-range sunset, high cloud, ridged peaks fading into haze |
| Clouds | A real volume that the peaks rise through, lit by the low sun |
| Fire | Hot-to-cool flame, sparks, smoke lit by sun and fire, a boulder that glows from its cracks |
| Light | Soft glow, sun shafts, reflections from the real sky |
| Safety | Pixel cap and automatic quality levels |

## Bugs found on the way

| Bug in the original | Now |
| --- | --- |
| Left and right footholds were swapped, so perched legs crossed in an X and the feet floated beside them | Each foot stands on its own side |
| The snout collapsed into a hollow pipe, nostrils hovered above it, and the eyes were buried in the skull | Resculpted head |
| Fire was emitted per frame and the camera eased per frame, so both depended on the display's refresh rate | Both run on real time |
| Zooming in was undone within seconds by the automatic framing | The chosen zoom is kept |
| Reordering imports reshuffled the whole scene | Every module has its own random stream |

## Results

Measured in Chrome on an Apple M1 with 8 GB, 1440 × 900 window, frame rate unlocked. Average milliseconds per frame; 60 frames a second needs less than 16.7.

| | In flight | Close up, breathing fire |
| --- | --- | --- |
| Original, Retina display | 12.7 | 14.8 |
| **New default (`high`), Retina display** | **10.1** | **11.6** |
| Original, standard display | 4.1 | 4.3 |
| New default (`high`), standard display | 7.8 | 9.0 |

The original drew every pixel of a Retina display (5.2 million); the new version draws at most 2 million by default, which pays for the detail. On a standard display, where there are no pixels to save, it costs more than before but has time to spare.

| | Original | New (`high`) |
| --- | --- | --- |
| Draw calls per frame | 214 | 31 |
| Triangles per frame, shadows included | 70 thousand | 1.57 million |
| Graphics process memory, Retina display | 486 MB | 412 to 460 MB |
| Page's JavaScript memory | 13 to 17 MB | 59 to 85 MB |
| Time to first frame | 0.5 s | 1.8 s |

Movement was recorded from both versions every ten frames: three minutes of the full cycle and one minute with reduced motion. 201 values describe each pose. For a fair test, the original had its swapped footholds corrected and nothing else. Every change of mode falls on the same frame, and head, body and wings agree exactly. Knees and feet differ by at most 0.007 units on a dragon about ten units long, because the original placed feet using the body's position from the frame before.

Also checked: type-check, production build, no console errors, phone size and rotation, zoom, and quality stepping down under load and back up afterwards.

Not tested: any other computer, Safari, Firefox, or integrated graphics from Intel or AMD. The automatic quality levels are there for slower machines, but their speed on those is not known.
