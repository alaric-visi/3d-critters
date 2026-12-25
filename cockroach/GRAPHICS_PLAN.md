# Graphics upgrade plan

Goal: far more visible detail, while still running smoothly on a computer with 8 GB of memory.

## Principles

1. **Spend where it is cheap.** The original used 1,057 draw calls for only 112k triangles, because every spine, antenna bead and toe was a mesh of its own, drawn again for the shadow. Draw calls and shaded pixels were the cost, not geometry. Merge what moves together, cap the pixels, and spend the savings on detail.
2. **Bake once, sample often.** Fine relief is computed at load into small textures instead of being recalculated for every pixel of every frame.
3. **Detail follows distance.** Hair thins out as it gets smaller on screen, and the strands that remain widen to cover the gap.
4. **Measure and adapt.** Quality steps down when frames run late, and back up when there is room.
5. **Leave the cockroach's behaviour alone.** The refactor must reproduce every recorded movement of the original.

## Budgets

| Resource | Budget |
| --- | --- |
| Time per frame at the default quality | under 12 ms on an 8 GB Apple M1 |
| Draw calls per frame | under 250, from 1,057 |
| Triangles per frame | under 1.5 million |
| Textures | under 64 MB including mipmaps |
| Pixels drawn | 2 million by default, 3.2 million at most |

## Work

| Area | Change |
| --- | --- |
| Structure | Split the 580-line insect module by body part, give each module its own random stream, remove the import-order trap, break the 95-line `update` into named steps |
| Draw calls | Colour and finish move from 40 materials to vertices, so each rigid part is one mesh; each antenna and palp becomes one skinned mesh |
| Shell | Sculpted shield, head and thorax in place of overlapping spheres; baked pitting, lacquer reflection, colour that shifts with viewing angle |
| Wings | Branching raised veins and a fine net between them; pleated, see-through hindwings with thin-film colour |
| Legs | Broad flat coxae, ridged shins, spines in sockets, feet that lie flat on the floor, hooked claws |
| Head | Faceted kidney-shaped eyes, sutures, toothed jaws, ringed antennae with bristles |
| Floor | Glazed tiles that each differ, crazing, wear, gritty grout, crumbs, lint and drops of water |
| Setting | A blurred kitchen at night in place of the black void, mirrored in the glaze |
| Light | High-dynamic-range surroundings, contact shading, dust in the air, soft glow |
| Safety | Pixel cap and automatic quality levels |

## Problems found in the original

| Problem | Where | Fix |
| --- | --- | --- |
| Long module and long functions | `cockroach.ts`, `buildLeg`, `update` | Split by body part and by step |
| The same grid-building loop written five times | pronotum, shell, tegmen, hindwing, lathe | One `grid` function |
| Shared random stream and import order that matters | every module | One seeded stream per module |
| Every material tested and recoloured on every frame | `update` | Colour drift moves to the shader |
| Finish handled in three places | `materials.ts`, `finish.ts`, `behaviour.ts` | Decided once, in `finish.ts` |
| Unused options and exports | `walkOn`, `greyOf` twins, `hindTI` | Removed |
| Thighs passed through the wings | `cockroach.ts` | Wings reshaped around the measured path of the legs |
| Limb tubes open at the ends | `cockroach.ts` | Ends closed and joints added |
| Wings lay on top of the shield instead of under it | `cockroach.ts` | Shield raised, wing roots tucked in |
| Camera eased at a speed that depended on the frame rate | `controls.ts` | Eased by elapsed time |

## Results

Measured on production builds in Chrome on an Apple M1 with 8 GB of memory, in a 1440 x 900 window, with the frame rate uncapped to find the time each frame takes. A 60-frames-a-second display allows 16.7 ms.

![The original and the new version side by side: face, folded wings, side view and open wings](docs/screenshots/before-after.jpg)

| | Original | New, `high` |
| --- | --- | --- |
| Time per frame, double-density display, opening view | 13.2 ms | 8.1 ms |
| Time per frame, double-density display, closest zoom | 13.3 ms | 9.3 ms |
| Time per frame, standard display, opening view | 4.1 ms | 6.4 ms |
| Time per frame, standard display, closest zoom | 4.2 ms | 7.2 ms |
| Draw calls, shadows included | 855 to 1,059 | 125 to 132 |
| Triangles, shadows included | 104k to 114k | 1.1 million |
| Pixels drawn, double-density display | 5.2 million | 2.0 million |
| Textures including mipmaps | not measured | about 41 MB |
| Graphics process memory, double-density display | 490 MB | 288 MB |
| Page process memory | 69 to 85 MB | 109 to 114 MB |
| Longest frame as the wings first open | 37 to 45 ms | 13 to 15 ms |
| Time to first frame | 0.3 to 0.4 s | 1.9 to 2.0 s |
| JavaScript, compressed | 137 KB | 162 KB |

The double-density gain comes from capping the pixels and from drawing in far fewer calls. On a standard display there is nothing to cap, so the new version costs about 1.6 times as much there, though still under half of the time available. The start is slower because textures are generated then instead of on every frame.

| Level | Time per frame, double-density display, opening view | Graphics process memory |
| --- | --- | --- |
| `lowest` | 3.6 ms | 179 MB |
| `low` | 4.7 ms | 208 MB |
| `medium` | 6.5 ms | 249 MB |
| `high` | 7.9 ms | 288 MB |
| `ultra` | 10.8 ms | 373 MB |

Checks:

- **Movement:** 384 animated values, sampled 2,160 times over six simulated minutes, match the original to rounding error.
- **Quality levels:** with frames made to run late, the scene stepped down, then went back to full detail when stepping down did not help.
- **Memory:** the page's memory stayed level over 2,100 further frames.
- **Phone-sized window with reduced motion:** draws correctly, and the camera stays still. This was a simulated screen, not a phone.

Not tested: other browsers, real phones, and other graphics chips, including the Intel graphics in many 8 GB laptops. The automatic quality levels are there for those.
