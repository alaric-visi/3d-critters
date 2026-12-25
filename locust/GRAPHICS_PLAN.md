# Graphics upgrade plan

Goal: far more visible detail, above all in the locust and the way it moves, while still running smoothly on a computer with 8 GB of memory.

## Principles

1. **Spend where it is cheap.** The original used 277 draw calls and shaded 5.2 million pixels for only 233 thousand triangles. Draw calls and pixels were the cost, not geometry. Merge what moves together, cap the pixels, and spend the savings on detail.
2. **Bake once, sample often.** Fine relief is computed at load into small textures instead of being recalculated for every pixel of every frame.
3. **Bend on the graphics chip.** Wings fold and flex, and the abdomen curls, without the processor rebuilding any shape.
4. **Movement comes from contact.** A foot on the ground stays where it was put until it is lifted. The jump is driven by the legs that are seen to push.
5. **Measure and adapt.** Quality steps down when frames run late, and back up when there is room.

## Budgets

| Resource | Budget |
| --- | --- |
| Time per frame at the default quality | under 12 ms on an 8 GB Apple M1 |
| Draw calls per frame | under 150, from 277 |
| Triangles per frame | under 1.5 million |
| Textures | under 64 MB including mipmaps |
| Pixels drawn | 2 million by default, 3.2 million at most |

## What was wrong with the movement

| Problem in the original | Fix |
| --- | --- |
| The hind legs never straightened on take-off, so the jump had no visible kick | The feet stay planted while the legs open from fully folded to almost straight, and the locust leaves the ground when they run out of length |
| Upward speed appeared from nowhere | Speed builds up evenly over the push |
| Wings swept through the hind legs and the body | Hind legs fold away in flight, below and inside the stroke |
| Feet snapped to their resting places on landing | Legs reach for the ground, plant where they touch, and the body sinks on to them and recovers |
| Hind legs stepped on a rule of their own, out of time with the rest | All six share one alternating three-legged gait |
| Wings were stiff boards | They bend against the air, and the hindwings lag behind the forewings |
| The body slid along as one rigid block | It sways over the feet that carry it, the head stays level, and the abdomen pumps and curls |
| Shin spines were on the wrong side | They run down the back of the shin, as in a real locust |

## Work

| Area | Change |
| --- | --- |
| Structure | Split the 606-line insect module and the 240-line `update` by body part and by step, give each module its own random stream, remove the import-order trap |
| Draw calls | Colour and finish move from materials to vertices, so each rigid part is one mesh; abdomen, antennae and palps are each one skinned mesh |
| Head | Sculpted upright face with ridges, seams, striped faceted eyes, notched lip and toothed jaws |
| Thorax | A solid saddle with furrows and a rolled rim, over side plates with real seams |
| Hind legs | Herringbone thighs with keels, crescent-lobed knees, two rows of spines, spurs, padded feet and hooked claws |
| Wings | Spotted, net-veined forewings that wrap round the back; pleated, see-through hindwings that open like a fan |
| Abdomen | Overlapping banded plates, breathing holes, eardrums, egg-laying valves |
| Ground | Wind-rippled sand with glinting grains, gravel, stones, dry grass that sways, footprints, and sand kicked up by the jump |
| Setting | Desert dusk with dunes and first stars in place of the black void |
| Light | High-dynamic-range surroundings, a low sun, contact shading, soft glow |
| Safety | Pixel cap and automatic quality levels |

## Results

Measured on an 8 GB Apple M1 in Chrome 1440 x 900, with the frame rate uncapped.

| | Before | After |
| --- | --- | --- |
| Time per frame, Retina display | 14.1 ms | 8.9 ms |
| Time per frame, Retina close-up | 13.2 ms | 9.5 ms |
| Time per frame, ordinary display | 4.7 ms | 6.9 ms |
| Draw calls | 277 | 81 |
| Triangles | 233 thousand | 1.37 million |
| Pixels drawn, Retina display | 5.2 million | 2.0 million |
| Graphics memory, Retina display | 493 MB | 308 MB |
| Graphics memory, ordinary display | 232 MB | 262 MB |
| Page memory | 67 MB | 197 MB |
| Time until the scene appears | 0.5 s | 2.1 s |

A steady 60 frames a second allows 16.7 ms, so there is room to spare on both displays.

What it costs: the extra detail is made when the page opens, so the scene takes about a second and a half longer to appear. An ordinary display does a little more work than before, because it never drew more pixels than the cap allows. Memory for the page and graphics together falls from 560 MB to 505 MB on a Retina display.

### Checked

- Type check and production build; the built page runs without errors.
- All five quality levels, both finishes, a phone-shaped window and reduced motion (no jump).
- Automatic quality steps down when frames are late and back up when they are not.
- Ten simulated minutes: 37 jumps, nothing broken, nothing accumulating.
- Planted feet do not slide at all while walking, resting or aiming.
- The first jump in real time: 60 frames a second, longest frame 23 ms.

### Not checked

- Windows, Intel graphics, Safari, Firefox and real phones.

### Mistakes worth remembering

- The thigh was first built inside out. It looked almost right, since the far wall showed through, but the wing seemed to cut into it. A closed shape should enclose a positive volume.
- Aiming could take 15 seconds, because shuffling stopped only when all six feet happened to be down as a stride ended. It now steps until every foot is in place.

## Undoing it

`docs/original-source.zip` holds the original source and settings.
