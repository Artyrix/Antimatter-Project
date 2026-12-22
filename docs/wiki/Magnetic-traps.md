# Magnetic traps

*In game: Pièges magnétiques*

![Magnetic traps tool in action](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/gif-traps.gif)

The planet's magnetic field catches natural antiprotons and guides them along its field lines down to the aurorae. Superconducting traps under the aurorae catch them.

## How it works

A trap is three **coils** (*bobines*). Each slider shows how far its coil is from balance:

- *TROP FORT* (too strong) or *TROP FAIBLE* (too weak), plus a **centring** percentage per coil.
- The green band on each slider is the tolerance zone. The closer to the exact centre, the better: 100 % at the centre, about 78 % at the edge of the green band.
- The coils **drift** over time, and moving one disturbs the cloud.

**Confinement** is the average centring of the three coils. Yield goes from **×0.5** with poor confinement to **×1.1** with all three centred. The cloud picture shows it directly: a tight bright cloud means good confinement, a scattered one means losses.

## Tips

- Fix the worst coil first, since all three count equally.
- **Coil regulation** (*Régulation des bobines*) automates it.


## The module page

![Magnetic traps module page](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/mod-magneto.jpg)

Every module page has the same layout. On the left: **Principle**, **Settings** and the module's **Automation** block. In the middle: the tool itself, the same as the pin. On the right: live **figures**, a **journal** of notable events, and charts of **production** and **tuning** over the last two minutes.
