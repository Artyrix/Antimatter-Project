# Lunar catapult

*In game: Catapulte lunaire*

![Lunar catapult tool in action](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/gif-catapult.gif)

Lunar mines dig up metal and targets, and an electromagnetic rail fires them at the planet. With no air and no magnetic field, the Moon is the ideal launch site.

## How it works: the trajectory

The tool is a top-down view: the planet in the centre, the Moon on its orbit (dotted circle), and a green **capture corridor** that turns with the planet.

1. **Drag the white handle.** It is the **periapsis** of the cargo's transfer orbit, the point closest to the planet. The trajectory is the conic that leaves the Moon and passes through that point.
2. The header says whether the orbit goes through the corridor: *COULOIR 97 %* (corridor) means the quality of the pass, *HORS COULOIR* means it misses, *IMPOSSIBLE* means no valid orbit.
3. Click **Compute the trajectory** (*Calculer la trajectoire*). Computing takes a few seconds (6 s, or 2 s with research).
4. The computed trajectory then stays **valid for a while** (60 s, then 150 s with ephemerides research), because the Moon and the corridor keep moving. After that you recompute.

**Yield** goes from **×0.6** with no valid computation to **×1.2** with a perfect one.

## Cargo holds

Each catapult has 6 holds (8 with research). Fill them with:

| Cargo | Effect |
|---|---|
| Regolith (*Régolithe*) | The usual load: antimatter for the planet |
| Helium-3 | +10 % accelerator production per hold |
| Lunar ice (*Glace lunaire*) | Delivers deuterons (d⁺) to your tanks |

## Automation

**Trajectory pilot** (*Pilote de trajectoire*) lets a crew aim and compute on its own. It settles for a 65–75 % pass (85 % with the upgrade).


## The module page

![Lunar catapult module page](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/mod-catapulte.jpg)

Every module page has the same layout. On the left: **Principle**, **Settings** and the module's **Automation** block. In the middle: the tool itself, the same as the pin. On the right: live **figures**, a **journal** of notable events, and charts of **production** and **tuning** over the last two minutes.
