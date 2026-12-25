# Graphics upgrade plan

Goal: far more visible detail, while still running smoothly on a computer with 8 GB of memory.

## Principles

1. **Spend where it is cheap.** The original used 779 draw calls and shaded 5.2 million pixels under six lights, and could not hold 60 frames a second on an 8 GB Apple M1. Draw calls and shaded pixels were the cost, not geometry. Cut both, and spend the savings on detail.
2. **Bake once, sample often.** Shell lace, water light and caustics are drawn by the graphics chip at load into small repeating textures. One twenty-fourth of the large shell is stored, at several times the original sharpness.
3. **One material for all glass.** Every shell shares a texture array and a shader, so a whole cell, spines included, is one mesh.
4. **Measure and adapt.** Quality steps down when frames run late, and back up when there is room.
5. **Leave the behaviour alone.** The refactor must reproduce the movement of the original, apart from the bugs listed below.

## Budgets

| Resource | Budget |
| --- | --- |
| Time per frame at the default quality | under 12 ms on an 8 GB Apple M1 |
| Draw calls per frame | under 200, from 779 |
| Triangles per frame | under 1.5 million |
| Textures | under 64 MB including mipmaps |
| Pixels drawn | 2 million by default, 3.2 million at most |

## Work

| Area | Change |
| --- | --- |
| Structure | Give each part of the scene its own module, random stream and `update`; replace the 210-line `update` and its chain of phase checks; remove the import-order trap and dead code |
| Draw calls | A rigid colony is one mesh; a chain is one instanced mesh; the suspended particles move on the graphics chip |
| Shells | Honeycomb walls, sieve pores, ribs and grooves in relief; clear glass with thin-film colour, sharp reflections and glints |
| Large diatom | Pillowed sectors, forked processes, telescoping girdle bands, lobed chloroplasts, granular nucleus |
| Other species | Recognisable shapes: barbed setae, linking struts, raphe slits and striae, flared star arms, three-cornered shells |
| Marine snow | Translucent mucus full of fibres, pellets, flakes, broken shells and coccoliths |
| Water | Rippling surface with a bright window overhead, moving caustics on everything, light shafts, out-of-focus particles |
| Safety | Pixel cap and automatic quality levels |

## Bugs found on the way

- The cell that stays after a division jumped half a unit when the cycle restarted.
- The stretched girdle poked out past the far end of the shell.
- Shells were drawn in a fixed order, so far ones could show in front of near ones.
- Modules shared one random stream, so editing or reordering any of them reshuffled the whole scene.
- A drifting cell could fill the whole view. Anything about to touch the camera now dissolves.
- The new daughter's contents appeared all at once. They now grow while the cell lengthens.
- Every suspended particle was moved by the processor on every frame, and the chloroplasts, which never move, were recalculated on every frame.

## Results

Measured in Chrome on an Apple M1 with 8 GB of memory, in a 1440 x 900 window, with the frame rate uncapped to find the time each frame takes. A 60-frames-a-second display allows 16.7 ms.

![The original and the new version side by side: opening view, large diatom, division and marine snow](docs/screenshots/before-after.jpg)

| | Original | New, `high` |
| --- | --- | --- |
| Time per frame, double-density display, opening view | 21.9 ms | 7.0 ms |
| Time per frame, double-density display, closest zoom | 27.4 ms | 6.9 ms |
| Time per frame, standard display, opening view | 9.5 ms | 5.2 ms |
| Time per frame, standard display, closest zoom | 14.8 ms | 6.4 ms |
| Draw calls, opening view | 779 | 97 |
| Triangles, opening view | 629k | 1,206k |
| Pixels drawn, double-density display | 5.2 million | 2.0 million |
| Baked textures including mipmaps | not measured | 36 MB (calculated) |
| Graphics process memory, double-density display | 553 MB | 317 MB |
| Page process memory, double-density display | 73 MB | 133 MB |
| Time to first frame, production build | 0.3 to 0.4 s | 0.4 to 0.5 s |
| JavaScript, compressed | 141 KB | 150 KB |

Part of the double-density gain comes from capping the pixels. A standard display has nothing to cap, and is still about twice as fast.

| Level | Time per frame, opening view | Graphics process memory |
| --- | --- | --- |
| `lowest` | 2.9 ms | 218 MB |
| `low` | 4.0 ms | 244 MB |
| `medium` | 5.8 ms | 284 MB |
| `high` | 7.0 ms | 317 MB |
| `ultra` | 9.9 ms | 396 MB |

With the frame rate capped as usual, `high` holds 60 frames a second in the opening view and at the closest zoom.

Checks:

- **Movement:** given the same starting positions, 673 values sampled 721 times over six simulated minutes match the original exactly, with and without reduced motion. The one exception is the large diatom's drift phase, where the jump above is fixed. Bubbles, girdle lengths and the direction the daughter leaves in were not compared.
- **Starting positions** differ from the original, because each module now has its own random stream.
- **Final code clean-up:** nine views were identical, byte for byte, before and after it.
- **Quality levels:** with simulated late frames, the scene stepped down and stayed at the first level that kept up. When stepping down did not help, it went back to full detail.

Not tested: other browsers, real phones, and other graphics chips, including the Intel graphics in many 8 GB laptops. The automatic quality levels are there for those.
