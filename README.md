# 3D Critters

Fourteen animated creatures for the browser, built with [Three.js](https://threejs.org) and TypeScript. Every model and texture is generated in code, so there are no asset files.

Each critter is a self-contained project in its own directory, with its own dependencies and README. Nothing is shared between them, so any directory can be copied out and used alone.

## The critters

| Project | What it shows |
| --- | --- |
| [Brazilian Treehopper](brazilian-treehopper/README.md) | An insect with a cluster of hollow globes on its head, creeping along a plant stem |
| [Bumblebee](bumblebee/README.md) | Working between open air and its nest, a mossy hollow with a brood clump and honey pots |
| [Butterfly](butterfly/README.md) | Iridescent, flexing wings visiting a purple coneflower |
| [Cockroach](cockroach/README.md) | Scuttling across worn ceramic tile |
| [Diatoms](diatoms/README.md) | Glass-shelled diatoms drifting in the sunlit upper ocean |
| [Dragon](dragon/README.md) | Circling and perching on a rock pinnacle above a sea of clouds |
| [Giraffe-Necked Weevil](giraffe-weevil/README.md) | Rolling a leaf into a cradle for its egg |
| [Hammerhead Worm](hammerhead-worm/README.md) | Hunting an earthworm in a rain-soaked garden bed at night |
| [Locust](locust/README.md) | Crossing sandy ground, with jumping hind legs and fan-folded hindwings |
| [Desert Scorpion](scorpion/README.md) | Hunting a cricket on a moonlit clay pan |
| [Orb-Weaver Spider](spider/README.md) | Catching moths in a web that ripples when touched |
| [Tardigrade](tardigrade/README.md) | Walking over a moss leaf, styled like dark-field microscopy |
| [Trilobite Beetle](trilobite-beetle/README.md) | Creeping along a rotting, mossy log |
| [Wasp](wasp/README.md) | Gathering wood fibre from a weathered fence |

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
