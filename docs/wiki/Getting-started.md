# Getting started

## Run the game

**Online:** https://artyrix.github.io/Antimatter-Project/, nothing to install.

**Locally:**

The game is static HTML and JavaScript. It only needs a local web server, because browsers block ES modules opened from `file://`.

```bash
git clone https://github.com/Artyrix/Antimatter-Project.git
cd Antimatter-Project
python3 serve.py            # http://127.0.0.1:8480/
```

`./lancer.sh` does the same on Linux and opens the browser. Any static server works. You need a recent browser with WebGL 2.

The save lives in `localStorage` and is written every 10 seconds and when you close the tab. When you come back, up to **12 hours** of offline production is credited.

## The screen

![Main screen](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/hero.jpg)

- **Top centre: the antimatter box.** It shows your AM total and income per second. Temporary bonuses appear as chips in its top-right corner, with a bar showing the time left. Notifications slide down just below it.
- **Top left: particle tanks.** Electrons (e⁻), protons (p⁺) and deuterons (d⁺). Some modules produce them and some recipes consume them.
- **Top right: research points (PR).** They pay for research.
- **Left rail:** *Scène* (the 3D view), *Recherche* (the research tree), *Hauts faits* (achievements) and *Modules*. In phase II you also get *Flux*, *Chantier* (shipyard) and *Étoile* (star).
- **Right: the Production panel.** Every production method grouped by place (Berceau, the Moon, the star…). Each row shows the income, the share of the total and the next tier. The ×1 / ×10 / ×100 / Max buttons set how many you buy at once.
- **Bottom left: phase objectives.** A short checklist that follows the real order of play.
- **Floating tools (pins).** Each module can be pinned on the 3D view as a small floating window. Drag it anywhere. A pin is the exact same tool as the module's page, with no gameplay difference.

## Your first minutes

1. **Click the planet.** Each shot creates a little antimatter. Clicks stay useful all game, because research ties them to a percentage of your income.
2. **Buy orbital lasers.** They are the first automatic production. Open their tool and follow the absorption peak (see [[Orbital lasers|Orbital-lasers]]).
3. **Build a lunar lab** to start earning research points, then open the research tree.
4. Follow the **objectives** at the bottom left. Each new module comes with a short guide step: "you just unlocked this, here's how it works".

## Developer mode

Open `http://127.0.0.1:8480/#dev` to play on a separate save. A `dev` object then appears in the console: `dev.give(1e9)`, `dev.all(10)`, `dev.view('system')`, `dev.state`.
