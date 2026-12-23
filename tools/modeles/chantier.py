from kit import *
def tuile(k, r, m, etat=3):
    """Tuile hexagonale en cours d'assemblage (ossature → finie)."""
    k.torus(r * .96, .05, mat='metal', n=6, sq=(r * .09, r * .09))
    for i in range(3): k.push(R(60 * i)); k.box((r * 1.8, r * .05, r * .05), mat='steel', b=0); k.pop()
    if etat >= 3: k.prism(6, r * .9, r * .05, (0, 0, r * .03), m, b=0)
    elif etat:
        for i in range(etat * 2): k.push(R(60 * i + 30)); k.plate([(0, 0), (r * .78, -r * .44), (r * .78, r * .44)], r * .05, (r * .02, 0, r * .03), m, b=0); k.pop()

def chantier():
    k = Kit('chantier_spatial', tile=9)
    # ---- Niveau 1 : tour centrale, anneau d'habitat, tête de contrôle, quais d'exploration, ailes solaires (nœuds n1*)
    k.node('n1', Matrix.Identity(4)); 
    k.lathe([(0, -9.2), (1.2, -9.2), (1.6, -8.8), (1.6, -7.2), (2.2, -6.6), (2.2, -3.0), (1.8, -2.6), (1.8, 2.6), (2.3, 3.0), (2.3, 6.2), (1.7, 6.9), (1.7, 8.0), (0, 8.0)], 'hull', label='tour')
    for z, m, h in ((-4.8, 'gold', 1.5), (4.6, 'gold', 1.2), (-6.2, 'cyan', .25), (5.8, 'cyan', .25), (-3.4, 'dark', .4), (3.5, 'dark', .4)): k.torus(2.24 if z < 0 else 2.34, .1, (0, 0, z), m, sq=(.14, h))
    for i in k.ring(8, 1.8): k.push(R(90, 'Y'), R(90)); k.greeble(1.2, 2.2, 7, 2); k.pop()
    for i in k.ring(4, 2.3, 22): k.push(T(0, 0, 5.2), R(90, 'Y'), R(90)); k.windows(4, .22, .3, .42); k.pop(); k.push(T(-.1, 0, -5.9), R(90, 'Y'), R(90)); k.windows(4, .22, .3, .42); k.pop()
    # passerelle de contrôle
    k.lathe([(1.7, 8.0), (2.9, 8.5), (3.1, 8.8), (3.1, 9.4), (2.5, 9.9), (1.2, 10.2), (0, 10.2)], 'hull', label='passerelle'); k.torus(3.02, .1, (0, 0, 9.1), 'glass', sq=(.3, .4)); 
    for i in k.ring(24, 3.18): k.box((.06, .1, .46), (0, 0, 9.1), 'metal', b=0)
    for i in k.ring(6, 2.9, 10): k.push(T(.0, 0, 8.42), R(180, 'X')); k.cyl(.16, .1, mat='l_white', b=0); k.pop()
    k.cyl(.5, .6, (0, 0, 10.4), 'dark'); k.truss((0, 0, 10.6), (0, 0, 15), .55, 9, .04); k.lamp((0, 0, 15), .16, 'l_red')
    for z, r, a in ((11.6, 1.1, 20), (13.2, .7, 200)): k.push(R(a), T(.3, 0, z), R(70, 'Y')); k.rod((0, 0, 0), (0, 0, .6), .06); k.push(T(0, 0, .6)); k.dish(r); k.pop(); k.pop()
    # ports d'amarrage du bas, réservoirs
    for i in k.ring(6, 2.0, 30): k.tank(.75, 2.8, 'white', (0, 0, -8.6), bands=2)
    k.push(T(0, 0, -9.2), R(180, 'X')); k.cyl(1.0, 1.4, (0, 0, .6), 'dark'); k.push(T(0, 0, 1.3)); k.dock(.95); k.pop(); k.pop()
    # quais des sondes d'exploration
    for i in k.ring(4, 2.2, 45):
        with k.at(T(0, 0, -4.8)): k.truss((0, 0, 0), (3.2, 0, 0), .8, 4, .06); k.box((1.1, 1.5, .5), (3.7, 0, 0), 'white', b=.1); k.torus(.5, .06, (4.35, 0, 0), 'l_cyan', ax=X, m=6); k.push(T(4.25, 0, 0), R(90, 'Y')); k.dock(.45); k.pop(); k.box((.9, 1.56, .12), (3.7, 0, .12), 'cyan', b=.02)
    # ailes solaires
    for z, a in ((7.3, 0), (-7.8, 0)):
        for s in (0, 180):
            with k.at(T(0, 0, z), R(a + s), T(1.6, 0, 0)): k.truss((0, 0, 0), (4.4, 0, 0), .9, 5, .07); k.push(T(4.4, 0, 0)); k.cyl(.45, .8, mat='steel', ax=X); k.wing(13, 4.2, 7, yoke=1.2, th=.1); k.pop()
    for s in (90, 270):
        for z in (4.4,): k.push(T(0, 0, z), R(s), T(2.3, 0, 0), R(90, 'X')); k.radiators(7.5, 2.2, 5, .1); k.pop()
    # anneau d'habitat (tourne)
    k.node('n1_anneau', Matrix.Identity(4)); R1 = 9.5
    k.torus(R1, 1.0, mat='hull', n=112, m=16); k.torus(R1 + .98, .05, mat='cyan', sq=(.12, .3), n=112); k.torus(R1, .05, (0, 0, .98), 'dark', sq=(.6, .16), n=112); k.torus(R1, .05, (0, 0, -.98), 'dark', sq=(.6, .16), n=112)
    for i in k.ring(24, R1):
        k.torus(1.03, .08, ax=Y, mat='metal', sq=(.12, .22), n=20)
        with k.at(R(7.5), T(.13, 0, 0)):
            for a in (38, -38): k.push(R(-a, 'Y'), T(.93, 0, 0), R(90, 'Y'), R(90)); k.windows(5, .2, .26, .36); k.pop()
            if i % 3 == 0: k.push(T(-.13, .1, .98)); k.box((1.0, 1.4, .5), mat='white', b=.1); k.greeble(.8, 1.2, 5, 1.5, .25); k.pop()
    for i in k.ring(6):
        k.cyl(.48, 6.6, (5.2, 0, 0), 'white', ax=X); k.torus(.5, .06, (3.6, 0, 0), 'dark', ax=X, sq=(.1, .4)); k.torus(.5, .06, (6.8, 0, 0), 'cyan', ax=X, sq=(.08, .2)); k.box((.8, 1.4, 1.4), (8.5, 0, 0), 'hull', b=.15)
        for s in (-1, 1): k.rod((2.2, s * .5, .9), (8.6, s * .5, .7), .06); k.rod((2.2, s * .5, -.9), (8.6, s * .5, -.7), .06)
    k.lathe([(1.85, -1.3), (2.6, -1.1), (2.75, -.8), (2.75, .8), (2.6, 1.1), (1.85, 1.3)], 'dark', label='moyeu tournant'); k.torus(2.76, .05, mat='l_cyan', sq=(.06, .1))
    # ---- Niveau 2 : baie de minage — trois bras, silos, four de raffinage (nœud n2)
    k.node('n2', Matrix.Identity(4))
    k.torus(2.5, .3, (0, 0, -11.8), 'amber', sq=(.5, .6)); k.lathe([(1.5, -10.9), (2.3, -11.3), (2.3, -14.5), (1.6, -15.2), (0, -15.2)], 'dark', label='raffinerie')
    for i in k.ring(8, 2.3): k.box((.3, .5, 2.4), (0, 0, -13.1), 'metal', b=.06); 
    k.torus(2.33, .05, (0, 0, -12.2), 'l_orange', sq=(.06, .3)); k.cyl(1.0, .2, (0, 0, -15.3), 'l_orange', b=0); k.torus(1.25, .16, (0, 0, -15.3), 'burnt')
    for i in k.ring(3, 0, 30):
        k.truss((2.3, 0, -13), (13, 0, -13), 1.5, 9, .09, 'amber'); k.box((9.5, .7, .16), (7.6, 0, -13), 'dark', b=.03); k.pipe([(2.2, .45, -13.4), (6, .45, -13.3), (12, .45, -13.4)], .13, 'copper', 8)
        for x in (5.2, 8.0, 10.8):
            for s in (-1, 1): k.cyl(.95, 2.3, (x, s * 1.95, -13), 'hull'); k.torus(.97, .05, (x, s * 1.95, -12.4), 'hazard', sq=(.08, .3)); k.lathe([(.95, 0), (.3, -.8), (0, -.8)], 'metal', (x, s * 1.95, -14.15)); k.box((.4, .8, .3), (x, s * .95, -13), 'metal')
        k.box((2.4, 3.6, 2.2), (14, 0, -13), 'hull', b=.25); k.cyl(.95, .1, (15.2, 0, -13), 'black', ax=X); k.torus(1.0, .1, (15.2, 0, -13), 'metal', ax=X, sq=(.3, .1)); k.torus(1.0, .06, (15.24, 0, -13), 'l_amber', ax=X, n=36, m=6); k.box((2.0, 3.66, .3), (14, 0, -12.3), 'hazard', b=.04)
        for s in (-1, 1): k.rod((15, s * 1.6, -14), (17.4, s * 1.9, -14), .14, 'metal', 8); k.box((.7, .3, .9), (17.4, s * 1.9, -13.8), 'amber', b=.06); k.push(T(14, s * 1.4, -11.9)); k.cyl(.22, .1, mat='l_white', b=0); k.pop()
        k.push(T(14, 0, -11.9)); k.greeble(2, 2.4, 10, 2.2); k.pop()
    # ---- Niveau 3 : grand dock d'assemblage, tuiles sur la chaîne, ponts roulants (nœuds n3*)
    k.node('n3', Matrix.Identity(4))
    y0, L, w, h = 13.5, 26, 9, 7; zc = -2
    k.truss((0, 2, 2.2), (0, y0 + 1, 2.2), 1.4, 9, .09); k.truss((0, 2, -3.4), (0, y0 + 1, -5), 1.4, 9, .09); k.box((3, 3, 3), (0, y0 - .5, 1.6), 'hull', b=.3)
    for sx in (-1, 1):
        for sz in (-1, 1): k.truss((sx * w / 2, y0, zc + sz * h / 2), (sx * w / 2, y0 + L, zc + sz * h / 2), 1.0, 20, .075)
    for j in range(7):
        y = y0 + L * j / 6
        for sz in (-1, 1): k.box((w - .8, .5, .5), (0, y, zc + sz * h / 2), 'hull', b=.06)
        for sx in (-1, 1): k.box((.5, .5, h - .8), (sx * w / 2, y, zc), 'hull', b=.06); k.box((.9, 1.3, 1.3), (sx * w / 2, y, zc + h / 2), 'green', b=.12); k.box((.9, 1.3, 1.3), (sx * w / 2, y, zc - h / 2), 'dark', b=.12)
        if j < 6:
            for sx in (-1, 1): k.box((.12, 3.0, .16), (sx * (w / 2 - .5), y + L / 12, zc + h / 2 - .6), 'l_white', b=.02)
    for sx in (-1, 1):
        for j in range(3): k.box((.16, 5.5, 3.4), (sx * (w / 2 + .6), y0 + 5 + j * 8, zc), 'hull' if j != 1 else 'radiator', b=.04); k.push(T(sx * (w / 2 + .7), y0 + 5 + j * 8, zc), R(90 * sx, 'Y')); k.greeble(3, 5, 12, 2.4) if j != 1 else None; k.pop()
    for sx in (-1, 1): k.box((.35, L - 1, .3), (sx * 2.2, y0 + L / 2, zc - 1.6), 'steel', b=.05)
    for j, (e, m) in enumerate(((0, 'solar'), (1, 'solar'), (2, 'solarb'), (3, 'solar'))):
        with k.at(T(0, y0 + 4 + j * 6, zc - 1.1)): k.box((5, .5, .4), (0, 0, -.35), 'amber', b=.05); tuile(k, 2.75, m, e)
    k.box((w + .8, 1.2, .5), (0, y0 + L + .5, zc + h / 2), 'hazard', b=.06); k.box((w + .8, 1.2, .5), (0, y0 + L + .5, zc - h / 2), 'hazard', b=.06)
    for sx in (-1, 1): k.lamp((sx * w / 2, y0 + L + .5, zc + h / 2 + .4), .2, 'l_green')
    for n, y in ((1, 9.5), (2, 20)):
        k.node(f'n3_pont{n}', T(0, y0 + y, zc + 2.6), 'n3'); k.box((w - 1.4, .9, .6), (0, y0 + y, zc + 2.6), 'green', b=.08); k.box((1.4, 1.5, .7), (-1 + n, y0 + y, zc + 2.3), 'dark', b=.1)
        with k.at(T(-1 + n, y0 + y, zc + 1.9), R(180, 'X')): k.cyl(.2, 1.2, (0, 0, .5), 'chrome'); k.cyl(.42, .4, (0, 0, 1.2), 'white'); k.cyl(.12, .5, (0, 0, 1.6), 'steel', r2=.05); k.cyl(.06, .06, (0, 0, 1.88), 'l_ion', b=0)
    k.finish(ao=4.5)
M = [chantier]
