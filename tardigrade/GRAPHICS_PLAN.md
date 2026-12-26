# Graphics upgrade plan

Goal: far more visible detail, above all in the tardigrade, while still running smoothly on a computer with 8 GB of memory.

Status: done. All budgets are met; see [Results](#results).

![The original on the left and the new version on the right, walking above and feeding below](docs/screenshots/before-after.jpg)

## Principles

1. **One skin.** The animal is sculpted at load as a single continuous surface, legs included, and the graphics chip bends it with a skeleton. The original rebuilt nine separate coarse tubes on the processor in every frame.
2. **Cap the pixels.** On a double-density display the original drew 5.2 million pixels. Capping them pays for the new detail.
3. **Compute patterns where they are seen.** Leaf cells are worked out per pixel from a tiny table, so they stay sharp at any zoom and need almost no memory.
4. **Measure and adapt.** Quality steps down when frames run late, and back up when there is room.
5. **Keep the story.** Walk, feed, dry out, tun and wake stay in the same order at the same pace. How the animal moves through them is redone.

## Budgets

| Resource | Budget |
| --- | --- |
| Time per frame at the default quality | under 12 ms on an 8 GB Apple M1 |
| Draw calls per frame, shadows included | under 60 |
| Triangles per frame, shadows included | under 1.5 million |
| Textures | under 64 MB including mipmaps |
| Pixels drawn | 1.9 million by default, 3.2 million at most |

## What was wrong with the tardigrade

| Problem | Cause | Fix |
| --- | --- | --- |
| Looks like an empty glass tube | You see straight through it to the leaf | The far wall of the body is drawn solid behind the organs, and the near wall is a tinted, wrinkled cuticle |
| Leg holes show inside the body | Legs are separate open tubes pushed into it | Legs grow out of the body as one surface |
| Undefined shape | A cylinder with five thin grooves and a flat pattern | Plump overlapping segments, neck, snout, folds at the joints, fine cuticle relief |
| Mouth looks like a bolt | A separate metallic cone | A puckered snout that is part of the skin, ringed with lamellae |
| Organs are floating balls | Random spheres and one spindle | Gullet, pharynx with placoids, stylets, glands, lobed gut, ovary, nerve cord, muscles, storage cells |
| Glides rather than walks | Steps fire whenever a foot falls behind, and the body ignores them | A wave of steps from back to front, feet fixed to the leaf, body weight shifting away from each lifted leg |
| Legs are stiff | Fixed thickness | Legs telescope: they thin as they stretch and swell as they shorten |
| Tun is a striped ball | A swapped radius formula, with head and legs shrinking to nothing | The same skin contracts, tucks in its head and legs, and creases |

## Code problems, and what fixes them

| Problem | Where | Fix |
| --- | --- | --- |
| Long method | `update`, 215 lines | A table of states, and one `update` per part of the scene |
| Type code | One long `if` chain on the mode | Each state says what it does and what follows it |
| Inappropriate intimacy | `behaviour.ts` imports 25 names from `tardigrade.ts`, scratch vectors included | Behaviour states an intent; the animal carries it out |
| Large module | `tardigrade.ts` does shape, pose, materials and drawing | One module for each |
| Duplicate code | Three hand-written tube builders; `Prop` and `Drifter` are the same type | One set of shape builders, one type |
| Hidden coupling | Import order sets one shared random stream | A random stream per module |
| Dead code | `TS`, `pitchFront`, `lamellae`, `+ (m === 'feed' ? 0 : 0)`, unused leg fields | Delete |

## Work

| Area | Change |
| --- | --- |
| Tardigrade | Sculpted skin, skeleton, organs, claws, gait, head movement, tun |
| Leaf | Pillowed, jittered cells with chloroplasts floating inside them, bright walls, raised midrib, toothed edges |
| Water | Rippling film that climbs the animal's sides as it drains, with moving light on everything under it |
| Small life | Ribbed diatoms, crescent desmids, colonies of algae, quartz grains, bacteria, fungal threads |
| Light | High-dynamic-range surroundings, blurred moss backdrop, soft glow |
| Safety | Pixel cap and automatic quality levels |

## Results

Measured in headless Chrome on an Apple M1 with 8 GB of memory, in a 1440 x 900 window, running on battery. The two versions were timed in turn, three times each on the double-density display and once each on the standard one. Runs agreed to within 0.2 ms.

| Time per frame | Original | New |
| --- | --- | --- |
| Double-density display, opening view | 25.2 ms | 11.7 ms |
| Double-density display, close up | 18.9 ms | 11.3 ms |
| Standard display, opening view | 9.0 ms | 9.2 ms |
| Standard display, close up | 6.9 ms | 9.0 ms |
| Of which processor | 0.9 ms | 0.3 ms |

On a double-density display the pixel cap pays for the detail. On a standard display nothing is capped, so the new version costs about the same from a distance and about 2 ms more close up. Both leave room at 60 frames a second.

| Resource | Original | New | Budget met |
| --- | --- | --- | --- |
| Time per frame at the default quality | 25.2 ms | 11.7 ms | Yes, narrowly |
| Frame rate shown, double-density display | 36 | 60 | |
| Draw calls | 182 | 38 | Yes |
| Triangles | 0.12 million | 1.00 million | Yes |
| Pixels drawn | 5.2 million | 1.9 million | Yes |
| Textures and shadow map, calculated | | 26 MB | Yes |
| JavaScript heap | 9 to 24 MB | 47 to 57 MB | |
| Download, compressed | | 156 kB | |
| Time to load | | 0.8 s | |

| Quality level | Opening view | Close up | Triangles |
| --- | --- | --- | --- |
| `lowest` | 5.3 ms | 5.3 ms | 0.73 million |
| `low` | 7.2 ms | 7.1 ms | 0.82 million |
| `medium` | 10.0 ms | 9.8 ms | 0.91 million |
| `high` | 11.7 ms | 11.3 ms | 1.00 million |
| `ultra` | 16.6 ms | 16.5 ms | 1.00 million |

`ultra` leaves no room at 60 frames a second on this computer, so it is never chosen automatically.

### What made it faster

The first complete version took 20.2 ms. These changes brought it down with little or no visible difference:

| Change | Saved, opening view / close up |
| --- | --- |
| Leaf drawn after the animal, cells not searched for where too small to see, and coloured rim lights moved into the reflections | 5.3 ms / not measured |
| Nine shadow samples a pixel instead of seventeen | 1.5 / 2.3 ms |
| Light from all around held as nine numbers, instead of four texture reads a pixel | 1.2 / 1.5 ms |
| No reflections on the far wall and organs, which are only seen through the skin | 0.8 / 2.3 ms |
| Six leaf cells searched a pixel instead of nine | 0.5 ms / none |

The last four were timed one at a time. Tried and dropped, because they saved nothing: discarding the depth buffer early, and a single blur level for reflections.

### Bugs found and fixed on the way

- The organs' lag behind the body was worked out from the wrong point, because a sum overwrote its own input.
- A foot jumped by a quarter of the body's width when the animal stopped in mid-step.
- The organs poked out of the tun.
- The water's far rim drew a line across the background.

### Checks passed

- 80 simulated seconds, frame by frame: 137 steps, planted feet do not slide at all, no foot moves more than 0.036 in one frame (the body is 2.9 long), and the mouth stays 0.007 to 0.019 above the leaf while feeding.
- 150 simulated seconds of the whole story: walk, feed, dry out, tun, wake, and round again.
- Five simulated minutes: memory does not grow, and nothing is logged as an error.
- Quality steps down when frames run late, and recovers once they are smooth. After several steps down that takes over a minute.
- Reduced motion: the camera does not orbit, and the animal only walks.
- Phone-sized window, resizing, dragging and zooming.
- Type-check and production build.

### Not tested

- Real phones and tablets, Safari, Firefox, Windows, and graphics chips other than the M1.
- Computers with 4 GB of memory.
