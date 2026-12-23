# Phase II: the solar system

![The solar system view](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/p2-view.jpg)

The expedition opens the solar system: five worlds around the star, an asteroid belt between Ferrum and Colosse, and three new pages on the left rail.

The map is continuous: move with **WASD** (ZQSD on a French keyboard), zoom with the wheel, click a body to centre it, double-click to fly there.

## Worlds

Worlds have types (scorching, rocky, gas giant, icy), each with its constraints: *too hot for cold traps*, *no ground*, *no air*… The **Flux** page shows what every place and building produces and consumes.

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

## Orbital shipyard (*Chantier spatial*)

![Orbital shipyard](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/p2-yard.jpg)

A station in orbit around the star, with three levels:

1. **Exploration**: exploration probes.
2. **Mining**: a fleet of mining probes, once two worlds are explored.
3. **Construction**: construction probes, once four worlds are explored.

Every probe is really there: you see it leave, work and come back.

## Asteroid belt

Mining probes fly to a free rock of the belt, drill it with a laser and bring back what your projects are missing: metal, silicon, rare earths or ice. A harvested rock disappears, and grows back after a quarter of an hour.

## Dyson sphere (*Étoile* page)

![Star page](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/p2-dyson.jpg)

Paint the plan of the sphere, and construction probes weld it tile by tile:

- **Continuous panels** (*Continu*) collect starlight all the time, but nothing during a flare.
- **Flare panels** (*Éruption*) collect nothing in normal times, and a huge peak of energy at each flare.

![The star inside its Dyson sphere](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/sun.jpg)

## Megastructures

They run on the energy of the sphere, and a slider sets how much power each one gets:

| Megastructure | Role |
|---|---|
| Stellar vacuum extractor (*Extracteur stellaire du vide*) | Turns energy into antimatter |
| Polar station (*Station polaire*) | Makes solar flares more frequent |
| Seed injector (*Injecteur du germe*) | Fills the wormhole seed with energy: the end of phase II |
