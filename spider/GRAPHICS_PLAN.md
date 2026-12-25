# Graphics upgrade plan

Goal: far more visible detail, above all in the spider and the way it moves, while still running smoothly on a computer with 8 GB of memory.

Status: done.

![Before on the left, after on the right](docs/screenshots/before-after.jpg)

## Principles

1. **One animal, one draw call.** The original used about 190 draw calls, most of them for small pieces of spider. All its rigid parts now share one mesh that the graphics chip poses, and all its hair is another. That pays for the detail.
2. **Cap the pixels.** On a double-density display the original drew 5.2 million pixels.
3. **Silk is light, not plastic.** A thread is a thin ribbon lit as a fibre, which fades out instead of flickering when it is thinner than a pixel.
4. **Movement comes from contact.** A foot holds one thread until it is lifted, pulls that thread towards it, and the body rides on the feet.
5. **Measure and adapt.** Quality steps down when frames run late, and back up when there is room.
6. **Keep the story.** Wait at the hub, feel the strike, run, wrap, bite and return stay in the same order at about the same pace.

## Budgets

| Resource | Budget |
| --- | --- |
| Time per frame at the default quality | under 10 ms on an 8 GB Apple M1 |
| Draw calls per frame, shadows included | under 40, from 190 |
| Triangles per frame, shadows included | under 1.3 million |
| Textures | under 64 MB including mipmaps |
| Pixels drawn | 2 million by default, 3.2 million at most |

## What was wrong with the spider

| Problem | Cause | Fix |
| --- | --- | --- |
| Looks like a beach ball stuck to a disc | The abdomen was a stretched sphere with stripes, the head another sphere | A sculpted abdomen with shoulders, pits and a garden spider's cross and leaf pattern; a carapace with a raised head and furrows |
| Legs are tubes with balls at the joints | Three straight lathes and a sphere | Five tapering, banded segments with soft joints, spines, hair and claws |
| Legs jitter to catch up | A foot stepped only once it was too far from home, and only if no other group was moving | A shared alternating gait: four feet hold while the other four step to threads chosen ahead |
| Feet miss the thread | The leg was shortened to fit, but the last segment was still aimed at the target | The body follows the feet, and every leg can reach |
| Body slides like a cursor | It moved at a fixed speed in any direction and stopped dead | Speed and turning build up and die away; the body sways over the feet that carry it |
| Body shakes with every ripple | It was tilted by the slope of the web at one point | It rides on the average of eight feet, with some weight |
| Abdomen passes through the moth while wrapping | It stopped 1.55 units away, but its abdomen reaches back 2.0 | It backs off to spinning distance |
| Nothing connects the silk to the legs | 40 one-pixel lines straight to the prey | Hind legs take turns drawing silk from the spinnerets and laying it on the prey |

## Code problems, and what fixes them

| Problem | Where | Fix |
| --- | --- | --- |
| Long method | `update`, 250 lines | One function for each mode and each body part |
| Type codes | Two `if` chains on modes | Tables of modes |
| Large class | `web.ts` holds the web, twigs, leaves, grass and background lights | One file for each |
| Inappropriate intimacy | 12 shared scratch vectors, some reused while still needed | Each function owns what it needs |
| Hidden coupling | Import order sets one shared random stream | A random stream for each module |
| Misplaced code | The lights live in `prey.ts` | `environment.ts` |
| Bug | The hub pluck re-rolls its side for each leg, so sometimes no leg moves | Choose the side once |
| Dead code | `TS`, `SPH_LO` duplicates, unused parameters | Delete |

## Work

| Area | Change |
| --- | --- |
| Spider | Carapace, eight eyes in sockets, jaws with fangs, feelers, breastplate, patterned abdomen, spinnerets, eight banded legs with spines and claws, thousands of hairs |
| Moth | Furry body, patterned wings with veins, feathered antennae, legs; a silk wrapping that covers it band by band |
| Web | Sagging threads with glue beads, dew that bends the light behind it, threads that pull towards each foot |
| Setting | Bark, serrated leaves with veins, swaying grass, an out-of-focus garden at night |
| Light | High-dynamic-range reflections, contact shading, soft glow |
| Safety | Pixel cap and automatic quality levels |

## Results

Measured on an 8 GB Apple M1 in headless Chrome, window 1440 × 900. Each time is the middle of nine runs of 20 frames.

| | Original | Now | Budget |
| --- | --- | --- | --- |
| Retina screen, whole web | 7.0 ms | 7.4 ms | 10 ms |
| Retina screen, close up | 9.7 ms | 7.2 ms | 10 ms |
| Retina screen, wrapping | 8.6 ms | 7.1 ms | 10 ms |
| Ordinary screen, whole web | 3.2 ms | 6.1 ms | 10 ms |
| Ordinary screen, close up | 4.7 ms | 5.8 ms | 10 ms |
| Ordinary screen, wrapping | 4.2 ms | 5.8 ms | 10 ms |
| Draw calls | 190 to 196 | 21 to 24 | 40 |
| Triangles | 0.45 million | 0.92 to 0.99 million | 1.3 million |
| JavaScript memory | 12 to 15 MB | 55 to 75 MB | none set |
| Pixels drawn on a Retina screen | 5.2 million | 2.0 million | 2 million |

- 60 frames a second needs 16.7 ms or less.
- On Retina screens the cap on pixels pays for the detail. The picture is drawn at a lower resolution than before; `?quality=ultra` draws 3.2 million pixels and takes about 10 ms.
- On ordinary screens each frame costs more than it did, but stays well inside the limit.
- `?quality=low` took 4.6 to 5.5 ms on the Retina screen.
- Running live for 25 seconds it held 60 frames a second: 99% of frames took 18.4 ms or less, and the longest took 27 ms.

## Checked

- Eight simulated minutes, 19 complete hunts and a twentieth under way: every hunt finished, planted feet never slid, every foot reached its place, and the abdomen never touched the prey.
- Splitting up the longest movement functions changed nothing: a minute of joint positions is identical before and after.
- All looked at in pictures: both finishes, a phone-shaped window, and each part of the hunt.
- Every quality level and unknown options run. Reduced motion keeps the spider at the hub with no moths.
- Dragging, scrolling and pinching.
- Type check, production build, and the built page served from a subfolder. Nothing in the console.

## Known limits

- The top of a hind leg can still dip slightly into the underside of the abdomen, by up to 0.18 units, mostly while wrapping and turning. In the first draft it was 0.4.
- In the fastest turns all eight feet can be off the web for a frame or so.
- Not tested on a real phone, on Windows, on Intel graphics, or in Safari and Firefox.
- Texture memory was not measured directly. Adding up their sizes gives about 30 MB, not counting the buffers the picture is drawn in.

## Undoing it

`docs/original-source.zip` holds the original source and settings. Unzip it over this folder, after removing `src/`, to go back.
