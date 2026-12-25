# Graphics upgrade plan

Goal: far more visible detail, above all in the scorpion and the way it moves, while still running smoothly on a computer with 8 GB of memory.

Status: done. Results are at the end.

![Before and after](docs/screenshots/before-after.jpg)

## Principles

1. **One animal, one draw call.** The original used 528 draw calls, most of them for small pieces of scorpion. All its rigid parts now share one mesh that the graphics chip poses, and all its hair is another. That pays for the detail.
2. **Cap the pixels.** On a double-density display the original drew 5.2 million pixels, which already missed 60 frames a second on an 8 GB M1.
3. **Bake once, sample often.** The cracked clay is drawn by the graphics chip at load, then read by both the ground and the feet, so they always agree.
4. **Movement comes from contact.** A planted foot does not move until it is lifted, and the body rides on the feet.
5. **Measure and adapt.** Quality steps down when frames run late, and back up when there is room.
6. **Keep the story.** Wander, freeze, stalk, lunge, sting, feed and drop stay in the same order at about the same pace.

## Budgets

| Resource | Budget |
| --- | --- |
| Time per frame at the default quality | under 12 ms on an 8 GB Apple M1 |
| Draw calls per frame, shadows included | under 60, from 528 |
| Triangles per frame, shadows included | under 1.5 million |
| Textures | under 64 MB including mipmaps |
| Pixels drawn | 2 million by default, 3.2 million at most |

## What was wrong with the scorpion

| Problem | Cause | Fix |
| --- | --- | --- |
| Looks assembled from tubes and balls | Limbs were open lathes with a sphere at each joint | Closed, keeled, tapering segments that cup the next one, with soft skin at the joints |
| Torn gaps between the tail segments | Open-ended rings hinged at their middles | Closed segments over a membrane, with a flared rim |
| The sting goes in flat, along the back | The tail was too short to arch over the head and still reach the prey | A longer tail and a raised rear, so it strikes from above |
| Strike has no weight | The tip slid in a straight line towards its target | Cock back, whip over, pump, withdraw; each joint trails the one before |
| Legs jitter and slide | A foot stepped whenever it was too far from home, one rule for each leg | A shared alternating gait: four feet hold still while four step |
| Body glides like a toy | Speed and turning started and stopped at once | Both build up and die away; the body sways over the feet that carry it |
| Pincers pass through the cricket | They closed fully, whatever they held | They close on its width, and pull it in to the mouth |
| Body is a rigid block | One group | The back flexes, breathes, and lifts the tail to strike |
| Undefined up close | 256-pixel patterns stretched over big shapes | Granules, keels and furrows modelled in the shape, plus baked relief that keeps its size everywhere |

## Code problems, and what fixes them

| Problem | Where | Fix |
| --- | --- | --- |
| Long method | `update`, 330 lines | One function for each mode and each body part |
| Type codes | An `if` chain on the mode, and more on pose names | A table of modes |
| Large class | `scorpion.ts`, 560 lines | One file for each body part |
| Inappropriate intimacy | 14 scratch vectors exported from `behaviour.ts` and shared with `main.ts` | Each function owns what it needs |
| Hidden coupling | Import order sets one shared random stream | A random stream for each module |
| Misplaced code | The lights live in `cricket.ts` | `environment.ts` |
| Duplicate knowledge | Ground height was worked out once for the feet and again, separately, for the picture | One baked map |
| Dead code | `TS`, `vW`, `hop`, `tergites`, `randDir`, unused parameters | Delete |

## Work

| Area | Change |
| --- | --- |
| Scorpion | Carapace with ocular mound and furrows, toothed chelicerae, seven granular back plates, combs, keeled tail, bulbous sting, toothed pincers, four-part legs with spurs and claws, sensory hairs |
| Cricket | Sculpted head, saddle, veined wings, banded abdomen, spined hind legs |
| Ground | Clay with curled plates, a second generation of fine cracks and grain, reaching the horizon instead of ending at a square edge |
| Setting | Sandstone slab, stones, gravel, dead twigs, dry grass, loose flakes that get kicked about |
| Light | Moon, stars, Milky Way and distant mesas; high-dynamic-range reflections, contact shading, soft glow |
| Safety | Pixel cap and automatic quality levels |

## Results

Measured on an 8 GB Apple M1 on battery power, in headless Chrome, in a 1440 x 900 window on a double-density display. Each time is the middle of nine runs of 20 frames.

| | Before | After, default quality (`high`) |
| --- | --- | --- |
| Wandering | 18.9 ms | 11.4 ms |
| Close-up | 18.4 ms | 10.5 ms |
| Stinging | 17.8 ms | 12.1 ms |
| Draw calls | 487 to 581 | 39 to 41 |
| Triangles, shadows included | 0.7 million | 1.2 to 1.3 million |
| Pixels drawn | 5.2 million | 2 million |

Every budget is met except that stinging, at 12.1 ms, sits just over the 12 ms line. A frame has 16.7 ms at 60 frames a second. The texture budget is worked out from sizes rather than measured. JavaScript memory settled at about 45 MB.

The pixel cap accounts for a good part of the gain, so on a double-density display the picture is drawn at about 1.2 times the window size rather than twice. `?quality=ultra` draws more: 15 to 17 ms a frame before the last trim of triangles.

### Checked

- Twenty seconds in real time: 1,200 frames, middle and slowest both 16.7 to 16.8 ms, none dropped.
- Five simulated minutes, 11 hunts: planted feet never moved, every hunt finished, the body never touched the ground, and it stayed clear of the slab. A leg at full stretch can fall up to 0.06 units (about 2% of the body's length) short of its foothold.
- `lowest`, `medium`, `high` and `ultra`; both finishes; a phone-shaped window; reduced motion; unknown options in the address; drag, scroll and pinch.
- Types, unused code, and the production build, with no errors in the console.

### Not checked

- Real phones, Windows or Linux, and browsers other than Chrome.
- 8 GB machines slower than an M1. The automatic quality levels are there for them, but were only tried by hand.
- Hours of continuous running.

## Undoing it

`docs/original-source.zip` holds the original source and settings.
