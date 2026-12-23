# Architecture

Plain HTML and native ES modules. No framework, no bundler, no build step.

## Loading

`index.html` declares an **import map** (`three`, and each `src/*.js` module with a `?v=<version>` query to bust the cache). `src/main.js` is the entry point. `serve.py` is a tiny no-cache static server.

## Modules

| File | Role |
|---|---|
| `data.js` | Every number: phases, buildings and their 5 tiers, research tree, balancing block (`BAL`, `P2X`). |
| `game.js` | The `state` object, economy (`compute()`, `rate()`), buying, research, phase gates, buffs, save/load, offline progress. Ticks every 100 ms. |
| `systems.js` | Pure functions for the module mini-games: laser peak, coils, accelerator packets, catapult trajectory, collider campaign, labs, shipyard and assembly line, probes. |
| `vacuum.js` | Vacuum extraction: seeded chamber, coupled waves, spectrum, particle shares, automation search. |
| `automation.js` | Automatable tasks, crews, upgrade levels. |
| `objectives.js`, `guide.js` | Phase objectives and the step-by-step guide. |
| `feats.js` | Achievements and categories. |
| `survey.js`, `space.js`, `sphere3d.js` | Phase II: exploration survey, shipyard, probe fleets, Dyson sphere, megastructures. |
| `astres.js`, `soleil.js`, `trou.js`, `modeles3d.js` | Planets, star, wormhole, and the glTF models of stations and probes. |
| `ui.js` | All 2D interface: panels, pages, pins, canvas tools, toasts. |
| `float.js` | Draggable floating windows (pins). |
| `audio.js`, `music.js` | Synthesised sound effects (Web Audio) and background music. |
| `scene.js`, `shaders.js`, `bake.js` | 3D rendering: camera and views, custom shaders, procedural planet textures baked at load. |
| `stations.js`, `aurora.js`, `lune.js`, `asteroid.js`, `orbits.js`, `events3d.js`, `probes3d.js` | 3D objects of phase I and II. |
| `megastructures.js`, `galaxy.js` | Dyson sphere, wormhole gate, galaxy map. |

## Design rules

- **Every module tool is one function** that draws into a canvas. It is used both by the floating pin and by the module page, so they can never differ.
- **Module logic is pure** (`systems.js`, `vacuum.js`…): functions of the state with no DOM access. The same code runs in the browser and in the [[Balancing simulator|Balancing-simulator]].
- **Procedural worlds, real models.** Planets, star, sky, wormhole and sounds are generated at runtime. Stations, probes and megastructures are glTF models (`modeles/jeu/`), built by Blender scripts (`tools/modeles/`) and loaded on demand.
- **The UI fits the window.** No page scrolls; large content goes into tabs.
