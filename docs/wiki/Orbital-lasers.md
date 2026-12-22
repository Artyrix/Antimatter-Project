# Orbital lasers

*In game: Lasers orbitaux*

![Orbital lasers tool in action](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/gif-laser.gif)

Orbital stations fire straight down at the planet. The beam rips electron–positron pairs out of the vacuum.

## How it works

The planet's atmosphere has an **absorption peak**, a wavelength where the beam couples best. The peak **drifts** all the time with day, night and weather. It is the sum of two slow waves, so it never repeats exactly.

- The chart shows the absorption curve and your current frequency (dotted line).
- Drag the **frequency slider** (*Fréquence des lasers*) to keep the line on the peak.
- The header turns green and reads *SUR LE PIC* (on the peak) when you are close.

**Yield** (*rendement*) goes from **×0.7** when you are far off to **×1.3** right on the peak. The curve is Gaussian, so you don't need to be exact, just close.

## Tips

- The peak moves slowly. A glance every minute or so is enough early on.
- **Frequency servo** (*Asservissement de fréquence*, Automation category) lets a crew follow the peak. It tracks a little behind the peak, so it never quite reaches ×1.3. The automation upgrade narrows the gap.

## Tiers

Frequency doubling, dye laser, excimer, extreme UV, X-ray free-electron laser. The beam colour changes on the 3D view at each tier.


## The module page

![Orbital lasers module page](https://raw.githubusercontent.com/Artyrix/Antimatter-Project/main/docs/media/mod-laser.jpg)

Every module page has the same layout. On the left: **Principle**, **Settings** and the module's **Automation** block. In the middle: the tool itself, the same as the pin. On the right: live **figures**, a **journal** of notable events, and charts of **production** and **tuning** over the last two minutes.
