# Phase II: the solar system

![The solar system view](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/p2-view.jpg)

The expedition opens the solar system: five worlds around the star, an asteroid belt between Ferrum and Colosse, and three new pages on the left rail.

## System (*Système*)

![System page](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/p2-system.jpg)

A map and one tab per world, with its type, production and installations. Worlds have types (scorching, rocky, gas giant, icy), each with its constraints: *too hot for cold traps*, *no ground*, *no air*…

### Exploring a world: the survey

![Exploration survey being played](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/gif-survey.gif)

When an **exploration probe** arrives, you play a short **Minesweeper-style survey** on a 10×6 grid:

- You have **12 scans** (16 with research). Each click reveals a cell.
- Cells hide **deposits** (value 1 to 3), one **remarkable site** (✦) and **hazards** (⚠).
- An empty cell shows the **sum of the deposits next to it**, plus a red dot per neighbouring hazard.
- Hitting a hazard costs **2 extra scans**.

The total value found sets the world's **richness** (×0.6 to ×1.5). Finding the remarkable site gives a strong bonus specific to that world type (*Plaine de verre: solar furnaces ×1.6*, *Cratère riche: everything ×1.25*…). Each explored world makes the next exploration ten times more expensive.

### Colonies

An explored world can be colonised. Each world type has its own production methods and a doctrine branch in the research tree. Each colony also brings one more automation crew.

## Stellar shipyard (*Chantier stellaire*)

![Stellar shipyard](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/p2-yard.jpg)

You build probes here: exploration, Dyson swarm and mining. A build goes through a four-station **assembly line** (chassis, engine, payload, test). A cursor sweeps each station, and clicking **Place** (*Poser*) inside the green zone finishes the step. All four stations work at once, each on a different probe. Probes then wait in the hangar until you launch them.

One shipyard per world (the home planet first, then one per colony), each upgradable. Build speed is the sum of all shipyard levels.

## Asteroid belt (*Ceinture d'astéroïdes*)

![Asteroid belt page](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/p2-belt.jpg)

1. **Deposits** (*Gisements*): named asteroids, each with an ore (metal, ice or rare earths), a purity and a remaining amount.
2. Send a **mining probe**, or drill by hand (*Forer*). It comes back with **containers** of raw ore.
3. The **container yard** (*Aire de conteneurs*): drag containers into one of the two refinery inputs. Ctrl-click takes several of the same ore.
4. The **refinery** separates ore from rock by density. Set the **cut-off** slider between the light and heavy humps of the chart: ore and rock overlap, so a good cut keeps most of the ore and little rock.

Refined ores are used elsewhere: **metal** for shipyards (level 3 and up) and swarm repairs, **rare earths** for the lunar collider (×1.5), **ice** for colonies (×1.3).

## Dyson swarm (*Essaim de Dyson*)

![Placing Dyson swarm panels](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/gif-dyson.gif)

Each Dyson probe that reaches the star waits to be **placed** on the unfolded sphere, a 16×7 hex grid that wraps around left to right:

- Neighbouring panels form a **network**: **+10 % per neighbour**.
- Cells under **solar flares** (marked) give **×1.8**, but a flare can **damage** the panel. Repairing it costs metal.
- *Place on the best cell* (*Poser sur la meilleure case*) on the pin picks the best spot for you.

![Dyson module page](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/p2-dyson.jpg)
