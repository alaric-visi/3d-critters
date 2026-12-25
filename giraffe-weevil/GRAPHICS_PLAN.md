# Graphics upgrade plan

Goal: far more visible detail, while still running smoothly on a computer with 8 GB of memory.

## Principles

1. **Spend where it is cheap.** The original drew only 80k triangles, but took 268 draw calls and shaded 5.2 million pixels to do it. Pixels and draw calls were the cost, not geometry. Merge what moves together, cap the pixels, and spend the savings on detail.
2. **Roll the leaf on the graphics chip.** The original recalculated every leaf point and its lighting on the processor each frame, which kept the leaf coarse. The roll has an exact formula, so the graphics chip can work it out for a leaf many times finer.
3. **Bake once, sample often.** Fine relief is computed at load into small textures instead of being recalculated for every pixel of every frame.
4. **Measure and adapt.** Quality steps down when frames run late, and back up when there is room.
5. **Leave the weevil's behaviour alone.** The refactor must reproduce every recorded movement of the original.

## Budgets

| Resource | Budget |
| --- | --- |
| Time per frame at the default quality | under 12 ms on an 8 GB Apple M1 |
| Draw calls per frame, shadows included | fewer than the original 268 |
| Triangles per frame, shadows included | under 1.5 million |
| Textures | under 64 MB including mipmaps |
| Pixels drawn | 2 million by default, 3.2 million at most |

## Code problems, and what fixes them

| Problem | Where | Fix |
| --- | --- | --- |
| Long method | `update`, 215 lines | One function per step: mode, feet, legs, neck, body |
| Type code | A five-way `if` on the mode | A table of modes, each with its own step |
| Large modules that build as they load | `weevil.ts`, `tree.ts` | Split by body part and by plant part |
| Hidden coupling | Import order sets one shared random stream; scratch vectors exported between modules | A random stream per module; private scratch values |
| Memory churn | New vectors, arrays and closures on every frame | Reused scratch values |
| Memory leak | Every cut cradle copied the leaf's material and never freed it | One cradle, kept and reused |
| Data clump | Fourteen loose fields per leg, with setup split between two modules | One leg type, set up in one place |
| Dead code | `randDir`, `CONE` twins, antenna joint list, unused exports | Delete |
| Frame-rate dependence | Camera easing and drifting specks moved per frame | Both run on real time |

## Work

| Area | Change |
| --- | --- |
| Draw calls | Colour and finish move from materials to vertices, so each rigid part is one mesh; every leaf shares one call |
| Body | Sculpted, blended thorax; plated abdomen; shell with raised ribs and rows of deep pits |
| Neck and head | Ringed, jointed neck; sculpted skull and flared snout; faceted eyes; toothed jaws; beaded antennae with furry clubs |
| Legs | Closed, jointed segments with clubbed thighs, spurs, bristles, padded feet and hooked claws |
| Leaves | Arching veins with a fine net between them, puckered blade, light shining through, fringe of bristles, dew that rides the roll |
| Twig | Bark relief, lichen, moss and leaf stalks |
| Light | High-dynamic-range surroundings, blurred forest backdrop, contact shading, drifting specks, soft glow |
| Safety | Pixel cap and automatic quality levels |

## Bugs found on the way

| Bug | Where it came from | Fix |
| --- | --- | --- |
| The cut cradle swung around the leaf's stalk as it fell | Original | It tumbles about its own middle |
| Each cut left a copied material in graphics memory | Original | One cradle, reused |
| Camera easing and drifting specks ran faster on faster screens | Original | Both run on real time |
| Rolled layers cut through each other; tube ends were left open | Original | Layers are spaced by the spiral; every tube is closed |
| Rings showed through the wing cases from a distance | This upgrade: off-screen antialiased buffers get only 16-bit depth in this version of Three.js | 24-bit depth |
| Contour stripes under the rolled leaf | Three.js nudges shadow lookups the wrong way on the back of a two-sided surface | Nudge towards the light |

## Results

![The original on the left and the upgrade on the right, walking, rolling and displaying](docs/screenshots/before-after.jpg)

Both sides show the same moment from the same camera, drawn at 2400 x 1500 and scaled down.

Measured in Claude's built-in Chromium browser on an 8 GB Apple M1, in a 1440 x 900 window, while the leaf is being rolled.

| | Original | Now, at `high` | Budget |
| --- | --- | --- | --- |
| Triangles per frame, shadows included | 79,838 | about 1,006,000 | 1,500,000 |
| Draw calls per frame, shadows included | 268 | 121 | 268 |
| Pixels drawn on a Retina display | 5.2 million | 2.0 million | 2.0 million |
| Generated textures | not measured | about 25 MB (calculated) | 64 MB |
| Download, compressed | not measured | 157 kB | none set |

Milliseconds per frame, from the middle of seven runs of 20 frames. 60 frames a second allows 16.7.

| Version | Pixels | Wide | Middle | Near |
| --- | --- | --- | --- | --- |
| Original, Retina display | 5.2 million | 6.3 | 7.2 | 5.9 |
| Original, ordinary display | 1.3 million | 3.0 | 3.6 | 3.7 |
| `ultra` | 3.2 million | 10.1 | 11.4 | 9.0 |
| **`high`, the default** | 2.0 million | 7.6 | 8.6 | 6.7 |
| `medium` | 1.3 million | 6.0 | 6.8 | 5.2 |
| `low` | 0.9 million | 3.9 | 4.5 | 3.5 |
| `lowest` | 0.5 million | 2.9 | 3.6 | 2.6 |

- On a Retina display the default costs up to a fifth more than the original. On an ordinary display it costs about twice as much, because the original drew far fewer pixels there.
- `lowest` costs no more than the original did on an ordinary display.
- Waiting for the graphics chip after every single frame, the default takes 10 to 12 ms. The original takes the same on a Retina display.

**Movement.** 217 position and rotation values, plus the leaf's length, the roll and the walk, were compared 2,160 times over six simulated minutes. All match the original except the mounting points of the antennae and jaws, which were moved on purpose by 0.006 and 0.003 units.

**Quality levels.** Fed with simulated late frames, the scene stepped down from `high` to `lowest`, and climbed again once frames were smooth.

**Not tested**

- The live frame rate on screen: the browser was in the background, which limits it to one frame a second.
- Other graphics chips, including Windows laptops with built-in Intel or AMD graphics.
- Safari, Firefox and real phones. A phone-sized window was checked.
