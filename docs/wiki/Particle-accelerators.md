# Particle accelerators

*In game: Accélérateurs de particules*

![Particle accelerators tool in action](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/gif-accel.gif)

Protons sent at nearly the speed of light hit a target. About one collision in a million produces an antiproton.

## How it works

Two packets leave in opposite directions around the ring. They are symmetric around a **collision point** drawn at random (the circle drawn on the ring).

- **Click inside the ring** when both packets enter the collision zone. That's a hit: the **combo** goes up by one, the beam gets faster, and a new collision point is drawn.
- A missed pass or a click at the wrong moment is a **miss** (*raté*, the three squares at the top right). Three misses in a row **lose the beam** and reset the combo to zero.
- Each combo step gives **+10 % production**. The combo caps at 40, which is ×5. The packets also speed up by 6 % per step, so high combos are hard to hold.

## Recipes (*Faisceau*)

| Recipe | Yield | Consumes |
|---|---|---|
| Hydrogen on copper (*Hydrogène sur cuivre*) | ×1 | nothing |
| Electrons on tungsten (*Électrons sur tungstène*) | ×1.3 | 0.6 e⁻/s per accelerator |
| Deuterons on gold (*Deutérons sur or*) | ×1.6 | 0.6 d⁺/s per accelerator |
| Heavy ions on lead (*Ions lourds sur plomb*) | ×2.2 | heavy ions (later research) |

The better recipes need research (quantum electrodynamics) and particles from [[Vacuum extraction|Vacuum-extraction]]. If the tank runs dry, you fall back to the base yield.

## Automation

**Packet synchroniser** (*Synchroniseur de paquets*) lets a crew click for you. It holds a combo of ×6, or ×12 with the upgrade. A skilled player can do better. **Recipe choice** (*Choix des recettes*) picks the best recipe you can afford in particles.


## The module page

![Particle accelerators module page](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/mod-accel.jpg)

Every module page has the same layout. On the left: **Principle**, **Settings** and the module's **Automation** block. In the middle: the tool itself, the same as the pin. On the right: live **figures**, a **journal** of notable events, and charts of **production** and **tuning** over the last two minutes.
