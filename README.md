<div align="center">

# Antimatter Project

**An incremental game about producing antimatter, from one planet to the whole galaxy.**

Clicker-style progression. Every production method is a small, hands-on instrument you tune yourself.<br>
Pure HTML and JavaScript with a real-time 3D world in Three.js. No build step, no server logic, no dependencies to install.

![Antimatter Project: the home planet with pinned module tools](docs/media/hero.jpg)

[**▶ Play online**](https://artyrix.github.io/Antimatter-Project/) · [**Wiki**](../../wiki) · [Getting started](../../wiki/Getting-started) · [Mechanics](../../wiki/Home#mechanics) · [Architecture](../../wiki/Architecture)

</div>

---

> [!NOTE]
> The in-game text is in **French** for now. This README and the wiki are in English and explain everything you see on screen.

## What is it?

You start with a single blue planet and an empty counter. You shoot the planet to tear electron–positron pairs out of the vacuum. You build orbital lasers, magnetic traps, particle accelerators and lunar facilities. Then you leave the planet to colonise the solar system, enclose the star in a Dyson sphere and force a wormhole open.

Most incremental games give each building a "buy" button and nothing else. Here **each production method is also a small instrument**, and the way you play it changes your output:

| | |
|:---:|:---:|
| ![Laser frequency tuning](docs/media/gif-laser.gif) | ![Magnetic trap coils](docs/media/gif-traps.gif) |
| **Orbital lasers**: follow the planet's drifting absorption peak with the beam frequency. | **Magnetic traps**: centre three superconducting coils to confine the antiprotons. |
| ![Particle accelerator combos](docs/media/gif-accel.gif) | ![Vacuum extraction waves](docs/media/gif-vacuum.gif) |
| **Accelerators**: click when the two packets meet inside the collision zone, and chain combos. | **Vacuum extraction**: shape three coupled waves so the spectrum falls on the particle you want. |
| ![Lunar catapult trajectory](docs/media/gif-catapult.gif) | ![Dyson sphere plan](docs/media/p2-dyson.jpg) |
| **Lunar catapult**: drag the transfer orbit into the corridor, then compute the trajectory. | **Dyson sphere**: paint the plan of the sphere; your probes mine, haul and weld it tile by tile. |

Later on, research makes every instrument **automatable**: you assign a crew and it keeps playing the tool for you, a little less well than you would. Deciding what to automate and what to keep doing by hand is the heart of the mid-game.

## Features

- **A living 3D world.** A procedural home planet with oceans, biomes, clouds, city lights, aurorae and magnetic field lines. Laser stations, accelerator rings, a Moon with its own collider and catapult, asteroids passing by, and a whole solar system on one continuous map: move with WASD, zoom from the star down to a moon without a cut.
- **Nine hands-on modules in phase I:** lasers, magnetic traps, lunar labs, accelerators, vacuum extraction, lunar catapult, lunar collider, asteroid catchers and manual firing. Each one has its own mini-game, the same in a floating pin on the 3D view and on its **Modules** page.
- **A research tree with no overlaps**, sorted by category (Optics, Magnetism, Particles, Sky, Moon & research, Automation, Navigation, Colonies, Asteroid belt, Star & wormhole). Big research also needs a **minimum production rate**, so you can't rush it with saved-up points.
- **Automation on each module.** No separate automation page: each module card has its automation block, crews and upgrades.
- **Phase II, the solar system:** an orbital shipyard with three levels, exploration probes with a Minesweeper-like survey, colonies tuned to each world type, fleets of mining and construction probes you can follow in 3D, a Dyson sphere built tile by tile, solar flares, and megastructures powered by the star.
- **Phase III, the wormhole:** a seed fed by the ring around it, a storm, a collapse, a blast, then an open throat onto another system. Light, sky and even the ring bend around it.
- **A built-in guide** that introduces every new unlock in the real order of play ("you just unlocked this, here's how it works"), plus a phase objective list with progress bars.
- **80 achievements in 9 categories**, each giving +1 % production, with live progress bars.
- **Typed notifications** (unlock, success, achievement, sky event, warning…), each with its own colour, icon and soft sound. They stack under the antimatter counter.
- **Offline progress** up to 12 h, autosave in the browser.
- **A balancing simulator** (`tools/sim.mjs`) that plays the economy headless and prints the timeline of a full run.

<details>
<summary><b>More screenshots</b></summary>

| | |
|:---:|:---:|
| ![Modules page: lasers](docs/media/mod-laser.jpg) | ![Modules page: accelerators](docs/media/mod-accel.jpg) |
| The **Modules** page: principle, settings, automation, live figures, journal and history. | Accelerators with automation running (packet synchroniser). |
| ![Research tree](docs/media/tree.jpg) | ![Achievements](docs/media/feats.jpg) |
| The research tree, by category. | Achievements (*Hauts faits*). |
| ![Solar system](docs/media/p2-view.jpg) | ![Stellar shipyard](docs/media/p2-yard.jpg) |
| Phase II: the solar system and the asteroid belt. | The orbital shipyard. |
| ![Exploration survey](docs/media/p2-survey.jpg) | ![The star inside its Dyson sphere](docs/media/sun.jpg) |
| Exploring a new world: a Minesweeper-style survey. | The star, its flares and the Dyson sphere being built. |
| ![The wormhole seed](docs/media/wormhole.jpg) | ![The open wormhole](docs/media/wormhole-open.jpg) |
| The wormhole seed, fed by its ring. | The open wormhole. |

</details>

## Play it

**Online:** https://artyrix.github.io/Antimatter-Project/ (hosted on GitHub Pages, nothing to install).

**Locally:** the game is a static site. It only needs a local web server, because browsers refuse ES modules opened from `file://`.

```bash
git clone https://github.com/Artyrix/Antimatter-Project.git
cd Antimatter-Project
python3 serve.py          # then open http://127.0.0.1:8480/
```

On Linux, `./lancer.sh` starts the server if needed and opens your browser. Any static server works too (`npx serve`, `php -S`, nginx…).

- **Save:** in your browser's `localStorage`. The `⋯` menu has a reset button.
- **Music:** a background track plays through a hidden YouTube player, so it needs an internet connection. Everything else runs offline.
- **Browser:** any recent Firefox, Chrome or Edge with WebGL 2.

### Developer mode

Add `#dev` to the address (`http://127.0.0.1:8480/#dev`). The game then uses a separate save, never your real one, and exposes a `dev` object in the console:

```js
dev.give(1e9)          // add antimatter
dev.all(10)            // +10 of every building
dev.view('system')     // jump to a view: 'planet', 'system', 'porte'
dev.state              // the whole game state, editable live
```

## How it's built

- **No framework, no bundler.** Native ES modules loaded through an import map in `index.html`. The `?v=` query on each module busts the cache at every release.
- **Three.js r169**, vendored in `vendor/three` (MIT). **Rajdhani** font, vendored in `vendor/fonts` (SIL OFL).
- **Procedural worlds, real models.** Planets, star, sky, aurorae and wormhole are computed in the browser (`bake.js`, `shaders.js`, `astres.js`, `soleil.js`, `trou.js`). Stations, probes and megastructures are glTF models built with Blender scripts (`tools/modeles/`) and loaded on demand. Sounds are synthesised with the Web Audio API (`audio.js`).
- **One state object.** `game.js` holds the economy, ticks every 100 ms, saves every 10 s and credits offline time on load. `data.js` holds every number in the balance: phases, buildings, tiers, research, costs.

```
index.html           page skeleton + import map
style.css            the whole UI (sober, angular, no rounded corners)
serve.py / lancer.sh local server, no cache
src/
  data.js            phases, buildings, research tree, balancing constants
  game.js            state, economy, research, save/load, offline progress
  systems.js         module mini-games: lasers, traps, accelerators, catapult...
  vacuum.js          vacuum extraction: chamber, waves, spectrum
  automation.js      what each crew automates, and how well
  objectives.js      phase objectives and their progress bars
  guide.js           the step-by-step guide shown on each unlock
  feats.js           80 achievements and their categories
  ui.js              every panel, page, pin, toast and canvas tool
  scene.js ...       3D: planet, Moon, stations, aurorae, asteroids, system, galaxy
  survey.js          exploration Minesweeper
  space.js           shipyard, probe fleets, Dyson sphere, flares, megastructures
  sphere3d.js        the Dyson sphere in 3D, tile by tile
  astres.js          planets, moons, rings and atmospheres
  soleil.js          the star and its storms
  trou.js            the wormhole
  modeles3d.js       loads the 3D models and draws the fleets
  audio.js           synthesised sound effects
modeles/jeu/         3D models used by the game (glTF)
tools/
  sim.mjs            headless balancing simulator
  modeles/           Blender scripts that build the models
docs/media/          screenshots and GIFs used by this README and the wiki
```

The [Architecture](../../wiki/Architecture) page of the wiki goes into more detail.

## Balancing simulator

`tools/sim.mjs` imports the real game modules into Node and plays a full run: it buys whatever pays back fastest, researches in a sensible order and does the module chores a player would do. It prints a timeline:

```bash
node tools/sim.mjs 10          # simulate 10 hours of play
P1=1 node tools/sim.mjs 5      # stop at the end of phase I, log every 10 minutes
```

Current target pacing: phase I takes about **3 h 40**, with each new module holding the spotlight for roughly 40 minutes. Phase II takes another 5 h 30 or so, and the wormhole opens around 10 h.

## Status

Alpha. Phases I to III are playable. Phase IV (the galaxy, a 5,000-system strategic map) is being built.

## Credits

- Game design, code and procedural art: the Antimatter Project author.
- [Three.js](https://threejs.org/) (MIT license, see `vendor/three/LICENSE`).
- [Rajdhani](https://fonts.google.com/specimen/Rajdhani) by Indian Type Foundry (SIL Open Font License, see `vendor/fonts`).
