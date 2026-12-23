# Balancing simulator

`tools/sim.mjs` runs the real game modules (`data.js`, `game.js`, `systems.js`…) in Node with no browser, and plays a whole run:

- It **buys** whatever pays back fastest (payback no longer than `max(900 s, 60 % of the time left)`).
- It **researches** in a sensible order, skipping research whose production requirement isn't met yet.
- It does the **chores** a player would do: keep the laser on its peak, centre the coils, hold a combo, recompute trajectories, assign crews.
- It prints a **timeline**: when each module arrives, each phase ends, research and PR stock.

```bash
node tools/sim.mjs [hours] [clicks per second] [chore quality]
node tools/sim.mjs 10              # 10 hours
P1=1 node tools/sim.mjs 5          # stop at phase II, log every 10 minutes
ALLT=1 node tools/sim.mjs 3        # mark every research event
```

Balance constants can be overridden from the environment without editing the code:

| Variable | Meaning | Default |
|---|---|---|
| `KT` | research cost factor | 1 |
| `LAB` | lab output factor | 0.15 |
| `KU` | phase I tier cost factor | 4 |
| `NEED` | JSON of production requirements | see `data.js` |
| `COST` | JSON of per-research cost overrides | `{}` |
| `P2X` | phase II price and production scale | 30 |

The current targets: phase I about 3 h 40, phase II ends about 9 h 20, wormhole about 10 h.
