from kit import *

def laser():
    k = Kit('station_laser', tile=4)
    # Axe de tir = +Z. Télescope laser : tube à anneaux, miroir de sortie, bloc de gain au centre, deux grandes ailes doubles.
    k.lathe([(0, -2.6), (1.0, -2.6), (1.15, -2.4), (1.15, -.5), (1.3, -.3), (1.3, .5), (1.05, .8), (1.05, 1.0)], 'hull', label='bloc de gain')
    k.torus(1.16, .05, (0, 0, -1.5), 'gold', sq=(.1, 1.3)); k.torus(1.31, .05, (0, 0, .1), 'red', sq=(.08, .2))
    k.lathe([(1.05, 1.0), (.95, 1.1), (.95, 4.2), (1.12, 4.35), (1.12, 5.2), (1.0, 5.3), (.92, 5.2), (.88, 4.4), (0, 4.35)], 'white', label='tube'); k.cyl(.87, .06, (0, 0, 4.5), 'mirror', b=0); k.cyl(.3, .22, (0, 0, 4.62), 'dark'); k.cyl(.2, .04, (0, 0, 4.75), 'l_red', b=0); k.torus(.84, .025, (0, 0, 4.6), 'l_red', m=6)
    for i in k.ring(3): k.box((.62, .05, .16), (.58, 0, 4.66), 'black', b=.01)
    for z in (1.4, 1.9, 2.4, 2.9, 3.4, 3.9): k.torus(1.0, .09, (0, 0, z), 'copper', sq=(.16, .24)); 
    for i in k.ring(6, 1.12): k.rod((0, 0, .7), (0, 0, 4.35), .045, 'metal', 8); k.box((.16, .3, .5), (0, 0, .95), 'dark', b=.04)
    for i in k.ring(3, 1.02, 15): k.pipe([(.25, 0, -.4), (.35, 0, .6), (.16, 0, 1.3), (.12, 0, 3.6), (0, 0, 4.2)], .05, 'black', 8)
    for i in range(3): 
        k.lathe([(1.12, 5.2 - .02), (1.2, 5.2), (1.2, 5.35), (1.08, 5.35)], 'dark') if i == 0 else None
    with k.at(T(-1.15, 0, 5.3), R(-100, 'Y')): k.cyl(1.1, .07, (1.1, 0, 0), 'white'); k.cyl(1.0, .03, (1.1, 0, -.05), 'gold', b=0); k.cyl(.09, .7, mat='steel', ax=Y)  # couvercle ouvert
    # poutre et ailes
    for s in (0, 180):
        with k.at(R(s), T(1.25, 0, 0)):
            k.cyl(.35, .5, (.2, 0, 0), 'dark', ax=X); k.truss((.4, 0, 0), (3.2, 0, 0), .5, 6, .035); k.node(f'aile{s}', T(3.2, 0, 0), 'corps'); k.cyl(.26, .4, (3.3, 0, 0), 'steel', ax=X); k.rod((3.4, 0, 0), (3.6, 0, 0), .16, 'metal', 10)
            for q in (-1, 1):
                with k.at(T(3.6, q * 1.35, 0)): k.wing(6.4, 2.3, 5, yoke=.6, th=.05)
            k.box((.25, 3.2, .25), (3.7, 0, 0), 'metal'); k.node('corps')
    # radiateurs perpendiculaires
    for s in (90, 270):
        with k.at(R(s), T(1.2, 0, -1.4), R(90, 'X')): k.radiators(3.2, 1.7, 3, .06)
    # poupe : gyroscopes, réservoirs de liquide, antenne, amarrage
    for i in k.ring(4, .72, 45): k.tank(.4, 1.5, 'white', (0, 0, -3.1), bands=2)
    k.cyl(.45, 1.1, (0, 0, -3.0), 'dark'); k.push(T(0, 0, -3.5), R(180, 'X')); k.dock(.48); k.pop()
    for i in k.ring(8, 1.15, 22):
        with k.at(T(0, 0, -.9), R(90, 'Y'), R(90)): k.greeble(.6, .7, 5, .9) if i % 2 else None
    with k.at(R(45), T(1.2, 0, -2.2), R(60, 'Y')): k.rod((0, 0, 0), (0, 0, 1.2), .04); k.push(T(0, 0, 1.2)); k.dish(.75); k.pop()
    with k.at(R(225), T(1.2, 0, -2.2), R(60, 'Y')): k.rod((0, 0, 0), (0, 0, 1.6), .025); k.lamp((0, 0, 1.6), .06)
    for a in (45, 135, 225, 315):
        with k.at(R(a), T(1.15, 0, -.7)): k.rcs(.2)
    k.finish(ao=2)

def vide():
    k = Kit('extracteur_vide', tile=5)
    # Extracteur du vide : deux électrodes coniques face à face pincent un point de vide ; six bobines supraconductrices l'entourent, un grand anneau tourne autour.
    k.sphere(.42, mat='l_magenta', n=24)
    for s in (0, 180):
        with k.at(R(s, 'X')):
            k.lathe([(0, .75), (.05, .85), (.16, 1.5), (.42, 2.3), (.8, 2.8), (1.1, 3.0)], 'chrome', label='electrode')
            for i in range(7): z = 1.45 + i * .2; r = .16 + .64 * max(0, (z - 1.5) / 1.3) ** .8; k.torus(r + .06, .05, (0, 0, z), 'copper')
            k.lathe([(1.1, 2.95), (1.55, 3.0), (1.65, 3.15), (1.65, 4.1), (1.45, 4.35), (1.45, 5.6), (1.6, 5.75), (1.6, 6.4), (1.2, 6.6), (0, 6.6)], 'hull'); k.torus(1.66, .05, (0, 0, 3.6), 'l_magenta', sq=(.05, .09)); k.torus(1.46, .05, (0, 0, 5.0), 'gold', sq=(.12, .95)); k.torus(1.62, .05, (0, 0, 6.08), 'violet', sq=(.08, .24))
            for i in k.ring(12, 1.66): k.box((.14, .36, .75), (0, 0, 3.62), 'dark', b=.04) if i % 2 else k.box((.1, .5, .55), (0, 0, 3.62), 'white', b=.03)
    # cage à six bobines toroïdales
    for i in k.ring(6, 0, 30):
        P = [(1.55, 0, 3.3), (2.5, 0, 2.9), (3.1, 0, 1.6), (3.25, 0, 0), (3.1, 0, -1.6), (2.5, 0, -2.9), (1.55, 0, -3.3)]
        k.pipe(P, .24, 'white', 12, 5); k.pipe([(a - .3, .0, b * .94) for a, _, b in P[1:-1]], .07, 'copper', 8, 5)
        for a, _, b in P[1:-1]: k.push(T(a, 0, b), orient((b * .35, 0, 1) if abs(b) > .1 else Z, X)); k.torus(.27, .06, mat='violet', sq=(.12, .2), n=20); k.box((.3, .7, .3), mat='dark', b=.05); k.pop()
    for z in (-1.75, 1.75): k.torus(3.15, .1, (0, 0, z), 'metal')
    # anneau tournant
    k.node('anneau', Matrix.Identity(4), 'corps'); k.torus(5.2, .3, mat='hull', sq=(.7, .95)); k.torus(4.82, .05, mat='l_magenta', sq=(.06, .12))
    for i in k.ring(12, 5.2): k.box((1.05, .8, 1.3), mat='dark', b=.1); k.box((.2, .5, .5), (-.52, 0, 0), 'copper', b=.05); k.box((.6, .3, 1.5), mat='white', b=.05); k.lamp((.3, 0, .72), .07, 'l_violet')
    for i in k.ring(12, 5.58, 15): k.push(R(90, 'Y'), R(90)); k.greeble(1.3, .7, 5, 1.1); k.pop()
    for i in k.ring(3, 0, 15): 
        for z in (-.28, .28): k.rod((3.3, 0, z * 3), (4.9, 0, z), .07, 'metal', 8)
    k.node('corps')
    k.torus(3.5, .1, (0, 0, .62), 'steel', sq=(.14, .2)); k.torus(3.5, .1, (0, 0, -.62), 'steel', sq=(.14, .2))
    # pièges à antimatière en couronne, service, panneaux et radiateurs
    for s in (0, 180):
        with k.at(R(s, 'X'), T(0, 0, 6.6)):
            for i in k.ring(6, .95): k.tank(.36, 1.7, 'white', (0, 0, .65), bands=2, band='violet'); k.cyl(.1, .1, (0, 0, 1.55), 'l_violet', b=0)
            k.cyl(.5, 1.9, (0, 0, .8), 'dark')
            if s: k.push(T(0, 0, 1.7)); k.dock(.62); k.pop()
            else: k.rod((0, 0, 1.7), (0, 0, 3.0), .06); k.lamp((0, 0, 3.0), .1, 'l_magenta')
    for s in (0, 180):
        with k.at(R(s), T(1.5, 0, 5.4)): k.truss((0, 0, 0), (1.6, 0, 0), .5, 3, .04); k.push(T(1.6, 0, 0)); k.wing(7.5, 2.6, 5, yoke=.7, th=.06); k.pop()
        with k.at(R(s), T(1.5, 0, -5.4)): k.truss((0, 0, 0), (1.0, 0, 0), .5, 2, .04); k.push(T(1.0, 0, 0), R(90, 'X')); k.radiators(5, 2.4, 4, .07); k.pop()
    k.finish(ao=2.4)

def moissonneur():
    k = Kit('moissonneur_gaz', tile=6)
    # Moissonneur de gaz : grande trompe annelée vers la planète (-Z), couronne de sphères de stockage, séparateur au centre.
    k.lathe([(1.0, .6), (1.05, -.5), (1.35, -2.0), (2.1, -3.6), (3.4, -4.9), (3.55, -5.0), (3.5, -4.75), (2.0, -3.3), (1.2, -1.9), (.9, -.5), (0, -.4)], 'white', label='trompe')
    for z, r in ((-1.2, 1.25), (-2.0, 1.42), (-2.8, 1.78), (-3.5, 2.12), (-4.2, 2.75)): k.torus(r, .1, (0, 0, z), 'amber' if z < -4 else 'metal', sq=(.18, .16))
    for i in k.ring(12): k.pipe([(1.25, 0, -.8), (1.6, 0, -2.0), (2.35, 0, -3.6), (3.5, 0, -4.85)], .07, 'metal', 6)
    k.torus(3.5, .12, (0, 0, -4.95), 'dark'); k.cyl(1.0, .05, (0, 0, -.9), 'l_amber', b=0)
    k.lathe([(1.0, .5), (1.7, .7), (1.8, .9), (1.8, 2.3), (1.55, 2.6), (1.1, 2.8), (1.1, 3.5), (0, 3.5)], 'hull'); k.torus(1.82, .05, (0, 0, 1.6), 'gold', sq=(.1, .7))
    for i in k.ring(8, 3.1): 
        if i % 4: k.sphere(1.0, (0, 0, 1.5), 'white'); k.torus(1.0, .05, (0, 0, 1.5), 'steel', sq=(.1, .22)); k.cyl(.2, .25, (0, 0, 2.55), 'metal'); k.pipe([(0, 0, 2.6), (-.7, 0, 2.95), (-1.7, 0, 2.7)], .1, 'copper', 8); k.rod((-1.0, 0, 1.5), (-1.4, 0, 1.5), .22, 'metal', 10)
    k.torus(3.1, .1, (0, 0, .42), 'metal'); k.torus(3.1, .1, (0, 0, 2.58), 'metal')
    for s in (0, 180):
        with k.at(R(s), T(1.8, 0, 1.5)): k.truss((0, 0, 0), (3.0, 0, 0), .8, 4, .06); k.push(T(3.0, 0, 0)); k.cyl(.35, .6, mat='steel', ax=X); k.wing(8, 3, 5, yoke=.8, th=.07); k.pop()
    for i in k.ring(4, .62, 45): k.tank(.42, 1.4, 'gold', (0, 0, 4.0), bands=1)
    k.push(T(0, 0, 3.5)); k.cyl(.3, 1.8, (0, 0, .6), 'dark'); k.push(T(0, 0, 1.5)); k.dock(.5); k.pop(); k.pop()
    for i in k.ring(4, 1.8, 45): k.push(T(0, 0, 1.0), R(90, 'Y'), R(90)); k.greeble(1.2, .5, 7, 1.2); k.pop(); k.push(T(0, 0, 2.2)); k.rcs(.28); k.pop()
    with k.at(R(20), T(1.0, 0, 3.2), R(50, 'Y')): k.rod((0, 0, 0), (0, 0, 1.6), .05); k.push(T(0, 0, 1.6)); k.dish(.9); k.pop()
    k.finish(ao=2.4)

def anneau():
    k = Kit('anneau_accelerateur', tile=5)
    # Accélérateur orbital : anneau complet de 24 aimants, tube à vide, quatre stations et un détecteur.
    R0 = 14; k.torus(R0, .22, mat='chrome', n=144); k.torus(R0, .05, (0, 0, .62), 'l_violet', n=144, m=6)
    for z in (-1, 1): k.torus(R0 + .75, .07, (0, 0, z * .5), 'metal', n=144, m=6); k.torus(R0 - .75, .07, (0, 0, z * .5), 'metal', n=144, m=6)
    for i in range(48):
        with k.at(R(360 * (i + .5) / 48), T(R0, 0, 0), R(90, 'X')):
            if i % 12 == 5: continue
            if i % 2: k.prism(8, .52, 1.25, mat='violet', b=.05, phase=22.5); k.box((.5, .16, .9), (0, .52, 0), 'white', b=.03); k.torus(.53, .04, (0, 0, .5), 'steel', n=16, m=6); k.torus(.53, .04, (0, 0, -.5), 'steel', n=16, m=6); k.box((1.6, .12, .16), mat='metal', b=.02)
            else: k.cyl(.36, .8, mat='copper'); k.box((1.7, .9, .12), mat='dark', b=.03); k.pipe([(.35, 0, -.4), (.62, .1, 0), (.35, 0, .4)], .05, 'steel', 6)
    for j in range(4):
        with k.at(R(90 * j + 41.25), T(R0, 0, 0)):
            k.prism(8, 1.15, 2.0, mat='hull', b=.12, ax=Y, phase=22.5); k.prism(8, 1.22, .5, mat='gold', b=.05, ax=Y, phase=22.5)
            k.cyl(.6, 1.2, (1.5, 0, 0), 'dark', ax=X); k.push(T(2.1, 0, 0), R(90, 'Y')); k.dock(.5) if j else k.dish(1.2); k.pop()
            for s in (-1, 1): k.push(T(.2, 0, s * 1.05), R(-90 * s, 'Y'), R(90, 'X')); k.radiators(2.6, 1.5, 2, .06) if j % 2 else k.wing(4.2, 1.7, 4, yoke=.5, th=.05); k.pop()
            k.lamp((.6, .9, 1.0), .08, 'l_violet')
    k.finish(ao=2)
def segment():
    k = Kit('segment_accelerateur', tile=3)
    # Un segment de l'accélérateur orbital (2,2 de long, axe Z) : aimant, bobines, rails ; répété 360 fois autour de la planète.
    k.cyl(.2, 2.2, mat='chrome', b=0, n=8); k.prism(8, .56, 1.1, mat='violet', b=.05, phase=22.5); k.box((.5, .3, .9), (0, .55, 0), 'white', b=.03); k.cyl(.4, .3, (0, 0, .8), 'copper', n=12); k.cyl(.4, .3, (0, 0, -.8), 'copper', n=12)
    for s in (-1, 1): k.box((.09, .09, 2.2), (s * .75, 0, 0), 'metal', b=0); k.box((.05, .05, 2.2), (s * .3, -.62, 0), 'l_violet', b=0)
    k.box((1.6, .1, .14), mat='metal', b=0)
    k.finish(ao=2)
M = [segment, laser, vide, moissonneur, anneau]
