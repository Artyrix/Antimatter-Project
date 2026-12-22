# Vacuum extraction

*In game: Extraction du vide*

![Vacuum extraction tool in action](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/gif-vacuum.gif)

The vacuum is never empty: pairs of particles keep popping in and out of existence. An extreme field between two plates pulls them apart before they recombine.

## How it works

Three **waves** (*ondes*) excite the vacuum between the plates. Together they make an energy **spectrum** (the middle chart). Each particle (e⁻, p⁺, d⁺) resonates in its own **band** of that spectrum:

- Energy that falls in a particle's band produces that particle.
- Energy that falls between bands is **lost**.
- The waves are **coupled**: each slider also shifts the other two a little. The cursor value and the actual position are shown separately (*CURSEUR 50 · POSITION 34*).

The top screen shows the particles produced, with live shares (e⁻ 94 %, p⁺ 3 %…). The figures below show **captured energy** and production.

## What you are aiming for

- **Captured energy** sets production: yield goes from ×0.5 to ×1.1.
- **The shares** decide which tanks fill up. Accelerator and collider recipes and probes each need different particles, so you steer the spectrum towards what you lack.

## The chamber is fixed

Each save has its own **chamber**, with band positions and couplings drawn once. Nothing changes over time: **the same settings always give the same result.** Once you find a good mix for e⁻, write it down. Move the sliders whenever you like; there is no confirm button.

There is never a perfect setting. Some energy always leaks into the other bands.

## Automation

**Vacuum priority** (*Priorité de l'extraction du vide*) lets a crew search for settings that favour the particle you choose.


## The module page

![Vacuum extraction module page](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/mod-vide.jpg)

Every module page has the same layout. On the left: **Principle**, **Settings** and the module's **Automation** block. In the middle: the tool itself, the same as the pin. On the right: live **figures**, a **journal** of notable events, and charts of **production** and **tuning** over the last two minutes.
