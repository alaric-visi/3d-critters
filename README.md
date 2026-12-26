# 3D Critters

Fourteen animated creatures for the browser, built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

Each critter is a self-contained project in its own directory, with its own dependencies and README. Nothing is shared between them, so any directory can be copied out and used alone.

## The critters

| Preview | Project | What it shows |
| --- | --- | --- |
| [<img src="brazilian-treehopper/docs/screenshots/treehopper.jpg" width="240" alt="Brazilian Treehopper">](brazilian-treehopper/README.md) | [Brazilian Treehopper](brazilian-treehopper/README.md) | An insect with a cluster of hollow globes on its head, creeping along a plant stem |
| [<img src="bumblebee/docs/screenshots/nest-and-bee.jpg" width="240" alt="Bumblebee">](bumblebee/README.md) | [Bumblebee](bumblebee/README.md) | Working between open air and its nest, a mossy hollow with a brood clump and honey pots |
| [<img src="butterfly/docs/screenshots/basking.jpg" width="240" alt="Butterfly">](butterfly/README.md) | [Butterfly](butterfly/README.md) | Iridescent, flexing wings visiting a purple coneflower |
| [<img src="cockroach/docs/screenshots/cockroach.jpg" width="240" alt="Cockroach">](cockroach/README.md) | [Cockroach](cockroach/README.md) | Scuttling across worn ceramic tile |
| [<img src="diatoms/docs/screenshots/opening.jpg" width="240" alt="Diatoms">](diatoms/README.md) | [Diatoms](diatoms/README.md) | Glass-shelled diatoms drifting in the sunlit upper ocean |
| [<img src="dragon/docs/screenshots/roar.jpg" width="240" alt="Dragon">](dragon/README.md) | [Dragon](dragon/README.md) | Circling and perching on a rock pinnacle above a sea of clouds |
| [<img src="giraffe-weevil/docs/screenshots/display.jpg" width="240" alt="Giraffe-Necked Weevil">](giraffe-weevil/README.md) | [Giraffe-Necked Weevil](giraffe-weevil/README.md) | Rolling a leaf into a cradle for its egg |
| [<img src="hammerhead-worm/docs/screenshots/opening.jpg" width="240" alt="Hammerhead Worm">](hammerhead-worm/README.md) | [Hammerhead Worm](hammerhead-worm/README.md) | Hunting an earthworm in a rain-soaked garden bed at night |
| [<img src="locust/docs/screenshots/locust.jpg" width="240" alt="Locust">](locust/README.md) | [Locust](locust/README.md) | Crossing sandy ground, with jumping hind legs and fan-folded hindwings |
| [<img src="scorpion/docs/screenshots/natural.jpg" width="240" alt="Desert Scorpion">](scorpion/README.md) | [Desert Scorpion](scorpion/README.md) | Hunting a cricket on a moonlit clay pan |
| [<img src="spider/docs/screenshots/natural.jpg" width="240" alt="Orb-Weaver Spider">](spider/README.md) | [Orb-Weaver Spider](spider/README.md) | Catching moths in a web that ripples when touched |
| [<img src="tardigrade/docs/screenshots/opening.jpg" width="240" alt="Tardigrade">](tardigrade/README.md) | [Tardigrade](tardigrade/README.md) | Walking over a moss leaf, styled like dark-field microscopy |
| [<img src="trilobite-beetle/docs/screenshots/opening.jpg" width="240" alt="Trilobite Beetle">](trilobite-beetle/README.md) | [Trilobite Beetle](trilobite-beetle/README.md) | Creeping along a rotting, mossy log |
| [<img src="wasp/docs/screenshots/opening.jpg" width="240" alt="Wasp">](wasp/README.md) | [Wasp](wasp/README.md) | Gathering wood fibre from a weathered fence |

## Getting started

Requires Node.js 18, 20 or 22+. There is no root `package.json`, so install and run from inside a critter's directory:

```bash
cd spider
npm install
npm run dev
```

Then open the address Vite prints, usually http://localhost:5173. In every scene, drag to look around and scroll or pinch to zoom.

Every project has the same commands:

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server with live reload |
| `npm run build` | Type-check, then build to `dist/` |
| `npm run preview` | Serve the built `dist/` locally |
| `npm run typecheck` | Type-check only |

## Before you edit

- **Import order in each `main.ts` matters.** Modules build the scene as they load and share one seeded random generator, so reordering them changes the result.
- **Three.js is pinned to 0.128.0**, the version the scenes were designed with. Later releases changed colour management, lighting and shader internals.

Each project's README describes its modules and anything specific to that critter.

## Original pages

[`archived-html-pages/`](archived-html-pages) holds the single-file HTML pages the projects were converted from, kept for reference. They open directly in a browser, but need an internet connection because they load Three.js from a CDN. Make changes in the TypeScript projects, not here.
