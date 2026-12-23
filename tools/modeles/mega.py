from kit import *

def extracteur():
    k = Kit('extracteur_stellaire', tile=9)
    # Extracteur stellaire (étoile vers -Z) : bouclier thermique facetté, trois mâts, entonnoir d'anneaux magnétiques qui se resserre vers la chambre du vide.
    k.lathe([(0, -9.0), (6.0, -8.6), (6.3, -8.35), (6.2, -8.1), (0, -8.4)], 'gold', n=12, flat=True, label='bouclier')
    k.lathe([(0, -8.0), (5.6, -7.75), (5.6, -7.6), (0, -7.8)], 'white', n=12, flat=True)
    for i in k.ring(12): k.rod((1.2, 0, -7.7), (5.9, 0, -7.65), .09, 'metal', 8); k.box((.7, .5, .35), (5.9, 0, -7.75), 'dark', b=.06)
    for r in (2.4, 4.2): k.torus(r, .09, (0, 0, -7.55), 'metal', n=48)
    for i in k.ring(6, 5.0, 15): k.tank(.38, 1.5, 'white', (0, 0, -6.9), bands=1, band='violet')
    for i in k.ring(3, 0, 30): k.truss((5.3, 0, -7.6), (3.3, 0, 7.2), .8, 16, .055); k.pipe([(5.0, .5, -7.4), (4.2, .5, -1), (3.1, .4, 6.8)], .1, 'copper', 8)
    # anneaux magnétiques (tournent en sens alternés)
    for j, (z, r) in enumerate(((-5.2, 3.9), (-3.2, 3.3), (-1.3, 2.75), (.5, 2.25), (2.1, 1.85))):
        k.node(f'bobine{j + 1}', T(0, 0, z), 'corps'); k.torus(r, .2, (0, 0, z), 'hull', sq=(.5, .62)); k.torus(r - .27, .04, (0, 0, z), 'l_violet', sq=(.05, .1)); k.torus(r, .05, (0, 0, z + .36), 'copper', sq=(.24, .12)); k.torus(r, .05, (0, 0, z - .36), 'copper', sq=(.24, .12))
        for i in k.ring(12 if j < 3 else 8, r): k.box((.66, .42, .84), (0, 0, z), 'dark' if i % 2 else 'violet', b=.06)
        k.node('corps')
        for i in k.ring(3, 0, 30): x = 5.3 - 2.0 * (z + 7.6) / 14.8; k.rod((r + .3, 0, z), (x - .3, 0, z), .1, 'steel', 8)
    # chambre du vide
    k.sphere(1.0, (0, 0, 4.6), 'l_violet', n=28)
    for i in k.ring(6, 0, 30): k.pipe([(.55, 0, 3.3), (1.35, 0, 3.7), (1.6, 0, 4.6), (1.35, 0, 5.5), (.55, 0, 5.9)], .13, 'white', 10, 4)
    k.torus(1.55, .1, (0, 0, 4.6), 'copper', sq=(.2, .24)); k.cyl(.75, .4, (0, 0, 3.2), 'dark'); k.torus(3.4, .2, (0, 0, 7.2), 'hull', sq=(.7, .7)); 
    k.lathe([(0, 5.8), (.9, 5.8), (1.9, 6.6), (2.1, 6.9), (2.1, 8.8), (1.7, 9.3), (1.2, 9.5), (1.2, 10.4), (0, 10.4)], 'hull'); k.torus(2.12, .05, (0, 0, 7.6), 'violet', sq=(.1, .5)); k.torus(2.12, .05, (0, 0, 8.4), 'l_violet', sq=(.06, .12))
    for i in k.ring(6): k.rod((2.0, 0, 7.3), (3.3, 0, 7.2), .12, 'metal', 8)
    for i in k.ring(8, 2.1, 22): k.push(T(0, 0, 8.0), R(90, 'Y'), R(90)); k.greeble(1.2, .5, 5, 1.6); k.pop()
    for i in k.ring(4, .7, 45): k.tank(.5, 2.2, 'white', (0, 0, 11.0), band='violet')
    k.cyl(.4, 2.6, (0, 0, 11.2), 'dark'); k.rod((0, 0, 12.4), (0, 0, 14.4), .07); k.lamp((0, 0, 14.4), .13, 'l_violet')
    for i in k.ring(3, 2.1, 90): k.push(T(0, 0, 8.6), R(90, 'X')); k.radiators(6.5, 2.4, 5, .09); k.pop()
    k.finish(ao=4)

def polaire():
    k = Kit('station_polaire', tile=9)
    # Station polaire (étoile vers -Z) : couronne de six griffes magnétiques recourbées, bobine centrale, bouclier annulaire.
    k.torus(6, .5, mat='hull', sq=(1.5, 1.3)); k.torus(6, .05, (0, 0, .7), 'orange', sq=(.7, .12)); k.torus(6.77, .05, mat='l_orange', sq=(.06, .14)); k.lathe([(4.9, -.8), (7.6, -1.5), (7.7, -1.35), (4.9, -.55)], 'gold', label='bouclier')
    for i in k.ring(6):
        P = [(6.0, 0, .4), (7.6, 0, .9), (8.7, 0, -.4), (8.7, 0, -2.6), (7.4, 0, -4.8), (5.4, 0, -6.3)]
        for j, (a, b) in enumerate(zip(P, P[1:])):
            v = Vector(b) - Vector(a); w = 1.25 - j * .17; k.push(Matrix.Translation((Vector(a) + Vector(b)) / 2) @ orient(v, X)); L = v.length
            k.box((w, w, L * .96), mat='hull' if j % 2 else 'dark', b=.12); k.box((w * 1.12, w * .5, L * .5), mat='metal', b=.06); k.torus(w * .72, .1, (0, 0, L * .3), 'copper', sq=(.2, .26)); k.torus(w * .72, .1, (0, 0, -L * .3), 'copper', sq=(.2, .26)); k.pop()
        for p in P[1:-1]: k.cyl(.62, 1.35, p, 'steel', ax=Y); k.cyl(.3, 1.5, p, 'orange', ax=Y)
        with k.at(Matrix.Translation(P[-1]), orient(Vector(P[-1]) - Vector(P[-2]))): k.lathe([(.42, -.1), (.3, .6), (.08, 1.7), (0, 1.75)], 'burnt', label='pointe'); k.torus(.34, .07, (0, 0, .5), 'l_orange', m=6)
        k.pipe([(6, .5, .8), (7.8, .5, 1.5), (9.3, .5, -.4), (9.3, .5, -2.8), (7.9, .5, -5.2)], .1, 'black', 6)
        k.push(T(6, 0, .65), R(90)); k.pop(); k.push(R(30), T(6, 0, .72)); k.box((1.5, 2.2, .5), (0, 0, .2), 'white', b=.1); k.greeble(1.2, 1.9, 7, 2, .45); k.pop()
        k.push(R(30)); k.truss((2.3, 0, 0), (5.3, 0, 0), .8, 4, .07); k.rod((2.0, 0, 3.6), (5.4, 0, .5), .1, 'metal', 8); k.pop()
    # bobine centrale (tourne)
    k.lathe([(0, -3.2), (.7, -3.0), (1.5, -1.8), (2.0, -1.4), (2.0, 1.4), (1.6, 1.9), (1.6, 4.4), (2.2, 4.9), (2.2, 6.3), (1.5, 6.9), (0, 6.9)], 'dark'); k.torus(1.62, .05, (0, 0, 3.1), 'gold', sq=(.12, 1.6)); k.torus(2.22, .05, (0, 0, 5.6), 'orange', sq=(.08, .4)); k.cyl(.45, .3, (0, 0, -3.1), 'l_orange')
    k.node('rotor', Matrix.Identity(4), 'corps')
    for z in (-.95, -.3, .35, 1.0): k.torus(2.25, .22, (0, 0, z), 'copper', sq=(.5, .42))
    for i in k.ring(8, 2.4): k.box((.3, .4, 2.6), mat='white', b=.06); k.box((.1, .12, 1.8), (.17, 0, 0), 'l_orange', b=.02)
    k.node('corps')
    for i in k.ring(4, 1.0, 45): k.tank(.6, 2.4, 'white', (0, 0, 7.6), band='orange')
    k.cyl(.45, 3, (0, 0, 7.8), 'dark'); k.push(T(0, 0, 9.3)); k.dock(.7); k.pop()
    for i in k.ring(3, 2.2, 30): k.push(T(0, 0, 5.6), R(90, 'X')); k.radiators(6, 2.4, 5, .09); k.pop()
    for i in k.ring(3, 2.2, 90): k.push(T(0, 0, 5.7), R(35, 'Y')); k.rod((0, 0, 0), (0, 0, 2.2), .07); k.push(T(0, 0, 2.2)); k.dish(1.0) if i == 0 else k.lamp((0, 0, 0), .14, 'l_orange'); k.pop(); k.pop()
    k.finish(ao=4)

def injecteur():
    k = Kit('injecteur_germe', tile=9)
    # Injecteur du germe : trois lances convergent vers le germe tenu dans trois anneaux gyroscopiques ; derrière, l'accumulateur d'énergie.
    k.node('coeur', Matrix.Identity(4)); k.sphere(.62, mat='l_violet', n=32); k.node('corps'); k.torus(.8, .08, mat='black', n=64, sq=(.1, .5)); k.torus(.98, .05, mat='l_violet', n=64); k.torus(.98, .03, mat='l_ion', ax=X, n=64)
    for j, (r, ax, c) in enumerate(((2.0, X, 'violet'), (2.6, Y, 'white'), (3.25, (1, 1, .6), 'hull'))):
        k.node(f'gyro{j + 1}', Matrix.Identity(4), 'corps'); k.push(orient(ax)); k.torus(r, .15, mat=c, sq=(.24, .5), n=80); k.torus(r - .13, .03, mat='l_violet', sq=(.03, .1), n=80)
        for i in k.ring(8, r): k.box((.4, .5, .62), mat='dark', b=.06); k.cyl(.08, .16, (-.24, 0, 0), 'l_ion', ax=X, b=0)
        k.pop(); k.node('corps')
    # berceau et lances
    k.torus(4.6, .3, mat='hull', sq=(.9, 1.1), n=80); k.torus(4.13, .04, mat='l_violet', sq=(.05, .12), n=80)
    for i in k.ring(12, 4.6): k.box((1.05, .5, 1.25), mat='dark' if i % 2 else 'white', b=.08)
    for i in k.ring(3, 0, 90):
        with k.at(T(5.0, 0, 0), R(90, 'Y')):
            k.lathe([(.12, -1.35), (.2, -1.1), (.45, -.4), (.8, 0), (.95, .3), (.95, 3.2), (1.25, 3.5), (1.25, 5.0), (.9, 5.4), (.9, 7.6), (0, 7.6)], 'hull', label='lance'); k.cyl(.11, .06, (0, 0, -1.36), 'l_ion', b=0)
            for z in (.7, 1.2, 1.7, 2.2, 2.7): k.torus(1.02, .1, (0, 0, z), 'copper', sq=(.22, .28))
            k.torus(1.27, .04, (0, 0, 4.25), 'violet', sq=(.08, .6)); k.torus(.93, .04, (0, 0, 6.5), 'gold', sq=(.1, 1.4)); k.torus(.75, .05, (0, 0, -.02), 'l_violet', m=6)
            for q in k.ring(4, 1.0, 45): k.rod((0, 0, .3), (.2, 0, 3.6), .07, 'metal', 8); k.tank(.34, 1.8, 'white', (.25, 0, 6.3), band='violet'); k.push(T(.27, 0, 4.25), R(90, 'Y'), R(90)); k.greeble(1, .8, 5, 1.7); k.pop()
            k.push(T(0, 0, 7.6)); k.cyl(.55, .8, (0, 0, .3), 'dark'); k.torus(.5, .06, (0, 0, .72), 'l_violet', m=6); k.pop()
        for s in (-1, 1): k.push(T(9.6, 0, 0), R(-90 * s, 'Y'), T(1.0, 0, 0)); k.truss((0, 0, 0), (1.4, 0, 0), .6, 2, .05); k.push(T(1.4, 0, 0)); k.radiators(5.0, 2.6, 4, .09) if s > 0 else k.wing(6.5, 2.8, 5, yoke=.7, th=.08); k.pop(); k.pop()
    # accumulateur, derrière (+Z), tenu par six bras
    for i in k.ring(6, 0, 30): k.pipe([(4.6, 0, .5), (4.4, 0, 2.6), (3.0, 0, 4.4), (1.8, 0, 5.2)], .17, 'metal', 10, 4); k.pipe([(4.2, 0, .6), (4.0, 0, 2.5), (2.8, 0, 4.0)], .07, 'copper', 6, 4)
    k.lathe([(0, 4.2), (.5, 4.3), (1.9, 4.9), (2.2, 5.3), (2.2, 8.6), (1.8, 9.1), (0, 9.1)], 'hull'); k.cyl(.4, .12, (0, 0, 4.2), 'l_ion', b=0)
    for z in (5.9, 6.9, 7.9): k.torus(2.25, .05, (0, 0, z), 'l_violet', sq=(.08, .14)); k.torus(2.28, .1, (0, 0, z + .4), 'dark', sq=(.24, .3))
    for i in k.ring(8, 2.7): k.tank(.45, 3.0, 'white', (0, 0, 7.0), band='violet'); k.rod((-.5, 0, 7), (0, 0, 7), .15)
    k.push(T(0, 0, 9.1)); k.cyl(.9, .8, (0, 0, .3), 'dark'); k.push(T(0, 0, .7)); k.dock(.8); k.pop(); k.pop()
    k.finish(ao=4)

def porte():
    k = Kit('anneau_trou_de_ver', tile=6)
    # Anneau du trou de ver : 24 segments à émetteurs tournés vers le centre, double ossature, quatre centrales.
    R0 = 19; k.torus(R0, .3, mat='chrome', sq=(.5, .7), n=192); k.torus(R0 - .75, .05, mat='l_blue', sq=(.06, .16), n=192)
    for z in (-1, 1): k.torus(R0 + 1.0, .1, (0, 0, z * .95), 'metal', n=144, m=8); k.torus(R0 - .55, .08, (0, 0, z * .75), 'metal', n=144, m=8)
    for i in k.ring(48, R0):
        if i % 2 == 0:
            k.box((1.5, 1.7, 1.7), mat='hull' if i % 4 else 'white', b=.16); k.box((.5, 1.1, 1.1), (-.8, 0, 0), 'dark', b=.1); k.push(T(-1.05, 0, 0), R(-90, 'Y')); k.lathe([(.42, 0), (.34, .25), (.12, .95), (0, 1.0)], 'burnt', label='emetteur'); k.torus(.36, .05, (0, 0, .2), 'l_blue', m=6); k.torus(.24, .04, (0, 0, .55), 'copper', m=6); k.pop()
            for s in (-1, 1): k.push(T(0, 0, s * .85), R(0 if s > 0 else 180, 'X')); k.greeble(1.2, 1.4, 6, 1.7); k.pop()
            k.push(T(.75, 0, 0), R(90, 'Y')); k.box((1.2, 1.2, .3), (0, 0, .1), 'dark', b=.05); k.box((.5, .1, .06), (0, 0, .27), 'l_cyan', b=0); k.pop()
        else:
            k.torus(.72, .16, ax=Y, mat='copper', sq=(.3, .7)); k.box((.4, .5, 2.1), (.8, 0, 0), 'metal', b=.05); k.rod((.9, -.9, .95), (.9, .9, -.95), .06); k.rod((.9, .9, .95), (.9, -.9, -.95), .06)
    for i in k.ring(4, R0 + 1.4, 45):
        k.prism(8, 1.5, 3.4, (.9, 0, 0), 'hull', b=.18, ax=Y, phase=22.5); k.prism(8, 1.58, .7, (.9, 0, 0), 'gold', b=.05, ax=Y, phase=22.5); k.cyl(.8, 1.4, (2.7, 0, 0), 'dark', ax=X); k.push(T(3.4, 0, 0), R(90, 'Y')); k.dock(.65); k.pop()
        for s in (-1, 1): k.push(T(.9, 0, s * 1.45), R(-90 * s, 'Y')); k.truss((0, 0, 0), (1.5, 0, 0), .6, 3, .05); k.push(T(1.5, 0, 0)); k.radiators(4.2, 2.8, 3, .09); k.pop(); k.pop(); k.tank(.5, 2.4, 'white', (1.0, s * 2.2, 0), ax=Z)
        k.lamp((1.8, 1.2, 1.3), .12, 'l_red')
    k.finish(ao=2.6)
M = [extracteur, polaire, injecteur, porte]
