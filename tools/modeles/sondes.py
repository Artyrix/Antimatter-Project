from kit import *

def exploration():
    k = Kit('sonde_exploration', tile=2.4)
    # Repère : avant = +Z. Bus hexagonal en isolant doré, grande antenne à l'avant, propulsion ionique à l'arrière.
    k.prism(6, 1.05, 1.5, (0, 0, 0), 'gold', b=.05); k.prism(6, 1.12, .12, (0, 0, .78), 'hull', b=.03); k.prism(6, 1.12, .12, (0, 0, -.78), 'hull', b=.03)
    for i in k.ring(6, .93, 30):
        with k.at(R(90, 'Y'), R(90)):
            if i % 2: k.box((.72, 1.0, .06), (0, 0, 0), 'hull', b=.02); k.greeble(.6, .9, 9, .9, .03)
            else: k.box((.66, .9, .05), (0, 0, 0), 'radiator', b=.015); k.box((.7, .06, .09), (0, .47, 0), 'cyan', b=.01); k.box((.7, .06, .09), (0, -.47, 0), 'cyan', b=.01)
    for i in k.ring(6, 1.07): k.rod((0, 0, -.8), (0, 0, .8), .035, 'metal', 8)
    for i in k.ring(6, .8): k.rod((.2, 0, .8), (-.3, .1, 1.45), .025, 'metal'); k.rod((.2, 0, .8), (-.3, -.1, 1.45), .025, 'metal')
    k.cyl(.52, .12, (0, 0, 1.45), 'dark')
    with k.at(T(0, 0, 1.55)): k.dish(1.9)
    # moteurs
    k.cyl(.75, .35, (0, 0, -1.0), 'dark', r2=.9); k.tank(.42, 1.0, 'white', (0, 0, -1.35), bands=1)
    for i in k.ring(4, .62, 45):
        with k.at(T(0, 0, -1.5)): k.ion(.27)
        k.rod((0, 0, -1.35), (.1, 0, -.95), .05, 'metal')
    # ailes solaires fines
    for s in (0, 180):
        with k.at(R(s), T(1.05, 0, -.1), R(8, 'X')): k.cyl(.12, .3, (0.05, 0, 0), 'steel', ax=X); k.wing(5.2, 1.35, 4, yoke=.9)
    # perche du magnétomètre et générateur isotopique
    k.truss((0, 1, .1), (0, 7.2, .5), .17, 22, .011, 'metal', 3)
    for y in (4.6, 7.2): k.box((.16, .22, .16), (0, y, .1 + .4 * (y - 1) / 6.2), 'gold', b=.03)
    k.truss((0, -.95, -.2), (0, -2.0, -.5), .28, 4, .018)
    with k.at(T(0, -2.0, -.5), orient((0, -1, -.28))):
        k.cyl(.2, 1.3, (0, 0, .7), 'dark')
        for i in k.ring(8, .3): k.box((.24, .015, 1.15), (0, 0, .7), 'black', b=0)
        k.cyl(.26, .06, (0, 0, 1.36), 'steel'); k.cyl(.26, .06, (0, 0, .04), 'steel')
    # plateforme scientifique orientable : caméras, spectromètre
    with k.at(T(.75, .75, .55), orient((1, .9, .55))):
        k.rod((0, 0, 0), (0, 0, .9), .05, 'metal', 8); k.node('plateforme', T(0, 0, .9), 'corps'); k.push(T(0, 0, .95)); k.box((.8, .5, .16), mat='hull'); k.cyl(.12, .3, (0, 0, -.12), 'dark')
        with k.at(R(-60, 'Y')):
            for y, r, L in ((-.12, .15, .75), (.2, .09, .5)): k.cyl(r, L, (.12, y, .3), 'white'); k.cyl(r * .85, .02, (.12, y, .3 + L / 2), 'glass', b=0); k.torus(r, .018, (.12, y, .3 + L / 2), 'black')
        k.box((.22, .3, .26), (-.26, 0, .2), 'gold'); k.pop(); k.node('corps')
    for a in (30, 150, 270):
        with k.at(R(a), T(1.1, 0, -.6)): k.rcs(.15)
    k.pipe([(-.5, -.8, .7), (-1.0, -1.4, 1.2), (-1.3, -2.8, 2.2), (-1.4, -3.6, 2.7)], .014, 'steel', 5)
    k.lamp((.55, -.4, .84), .045, 'l_cyan'); k.lamp((-.55, .4, .84), .045, 'l_cyan')
    k.finish(ao=1.2)

def minage():
    k = Kit('sonde_minage', tile=3)
    # Châssis industriel : poutre centrale, quatre bennes, tête laser et trois pinces à l'avant, propulsion lourde à l'arrière.
    k.box((1.1, 1.1, 5.2), mat='dark', b=.1); k.truss((0, 0, -2.6), (0, 0, 2.7), 1.5, 6, .055, 'amber')
    for z in (-1.35, 1.25):
        for i in k.ring(4, 0, 45):
            with k.at(T(1.45, 0, z)):
                k.lathe([(0, -1.15), (.5, -1.15), (.78, -.85), (.78, .95), (.7, 1.05), (0, 1.05)], 'hull', n=8, flat=True, label='benne')
                k.lathe([(.74, .92), (.84, .92), (.84, 1.1), (.55, 1.22), (0, 1.22)], 'amber', n=8, flat=True, label='couvercle'); k.cyl(.18, .12, (0, 0, 1.27), 'steel'); k.torus(.8, .05, (0, 0, .1), 'steel', n=8, sq=(.1, .16)); k.torus(.8, .05, (0, 0, -.7), 'steel', n=8, sq=(.1, .16))
                for a in range(8):
                    with k.at(R(a * 45 + 22.5)): k.box((.05, .1, 1.7), (.75, 0, .05), 'metal', b=.01)
            k.box((.5, .22, .22), (.72, 0, z), 'metal')
    k.prism(8, 1.25, .5, (0, 0, 2.8), 'hull', b=.06, phase=22.5); k.torus(1.22, .06, (0, 0, 3.0), 'hazard', sq=(.1, .26), n=32)
    # tête laser
    k.cyl(.62, .5, (0, 0, 3.2), 'dark'); k.node('foreuse', T(0, 0, 3.4), 'corps'); k.sphere(.52, (0, 0, 3.45), 'steel')
    k.lathe([(.4, 3.6), (.42, 4.3), (.34, 4.45), (.34, 5.0), (.24, 5.15), (.24, 5.45), (.17, 5.45), (.15, 5.2), (0, 5.15)], 'white', label='canon')
    for z in (3.95, 4.15, 4.6, 4.75, 4.9): k.torus(.4 if z < 4.4 else .35, .045, (0, 0, z), 'copper')
    k.cyl(.15, .03, (0, 0, 5.22), 'l_amber', b=0)
    for i in k.ring(3, .52): k.rod((0, 0, 3.7), (-.18, 0, 5.1), .045, 'black', 6)
    k.node('corps')
    # pinces articulées
    for i in range(3):
        with k.at(R(120 * i + 90), T(1.05, 0, 3.0), R(42, 'Y')):
            k.arm(f'pince{i + 1}', [(1.7, 0), (1.5, -52)], .13)
            for a in (-28, 28):
                with k.at(R(a, 'Y')): k.box((.1, .22, .8), (0, 0, .4), 'steel', taper=(.5, .5)); k.box((.09, .16, .35), (-.07 * (1 if a > 0 else -1), 0, .84), 'burnt', rot=R(-a, 'Y'), taper=(.2, .4))
            k.pop(); k.node('corps')
    # projecteurs, cabine de capteurs
    for i in k.ring(3, 1.15, 30):
        with k.at(T(0, 0, 3.12), R(15, 'Y')): k.cyl(.16, .24, mat='black'); k.cyl(.13, .02, (0, 0, .125), 'l_white', b=0)
    k.box((.7, .5, .6), (0, 1.0, 2.35), 'white', b=.1); k.box((.52, .06, .22), (0, 1.25, 2.45), 'glass', b=.02); k.lamp((0, 1.0, 2.68), .06, 'l_amber')
    # arrière
    k.prism(8, 1.5, .55, (0, 0, -2.85), 'hull', b=.07, phase=22.5); k.cyl(1.1, .4, (0, 0, -3.25), 'dark', r2=1.3)
    for i in k.ring(4, .8): 
        with k.at(T(0, 0, -3.65)): k.bell(.52, .95)
    with k.at(T(0, 0, -3.6)): k.bell(.34, .6)
    for i in k.ring(4, 1.75): k.tank(.36, 1.7, 'gold', (0, 0, -2.3)); k.rod((-.3, 0, -2.6), (-.8, 0, -2.7), .06)
    for s in (0, 180):
        with k.at(R(s + 45), T(2.25, 0, .0), R(90, 'X')): k.radiators(2.0, 2.2, 3, .05)
    for i in k.ring(4, 1.55, 22):
        with k.at(T(0, 0, 2.75)): k.rcs(.2)
    with k.at(T(0, -.72, 2.45), R(90, 'X')): k.text('MIN-24', .28, (0, .32, .38), R(0), 'white')
    k.finish(ao=1.6)

def hexa(k, r, h, mat, **q): return k.prism(6, r, h, mat=mat, **q)

def construction():
    k = Kit('sonde_construction', tile=3)
    # Plateau porteur : trois tuiles arrimées, cabine à l'avant, deux bras soudeurs, quatre moteurs latéraux.
    k.box((2.2, .5, 5.4), (0, 0, -.2), 'dark', b=.1)
    for s in (-1, 1): k.box((.28, .7, 5.7), (s * 1.15, 0, -.2), 'hull', b=.08); k.box((.05, .16, 4.4), (s * 1.3, .1, -.2), 'green', b=.02); k.rail((s * 1.15, .36, -2.6), (s * 1.15, .36, 1.6), (0, .16, 0), 'steel', 8)
    with k.at(T(0, -.27, -.2), R(90, 'X')): k.greeble(1.8, 4.8, 34, 1.6)
    # pile de tuiles
    for j, m in enumerate(('solar', 'solar', 'solarb')):
        with k.at(T(0, .5 + j * .24, -.7), R(-90, 'X')): hexa(k, 1.55, .11, 'metal', b=.02); hexa(k, 1.42, .03, m, p=(0, 0, .06), b=0); k.torus(1.5, .04, (0, 0, .06), 'steel', n=6, sq=(.1, .06)); 
    for i in range(6):
        a = TAU * i / 6; x, z = 1.62 * math.cos(a), -.7 + 1.62 * math.sin(a)
        if abs(z + .7) < 1.5: k.box((.14, 1.0, .14), (x, .7, z), 'green', b=.03); k.box((.34, .08, .16), (x * .93, 1.2, -.7 + (z + .7) * .95), 'steel', b=.02)
    # cabine
    k.box((1.7, 1.15, 1.3), (0, .25, 2.75), 'hull', b=.2, taper=(.72, .7)); k.box((1.0, .34, .1), (0, .45, 3.36), 'glass', b=.03); k.box((1.25, .1, .3), (0, .86, 2.75), 'green', b=.03)
    for s in (-1, 1): k.cyl(.14, .14, (s * .42, -.02, 3.4), 'black'); k.cyl(.115, .02, (s * .42, -.02, 3.475), 'l_white', b=0)
    with k.at(T(-.4, .9, 2.4), R(-90, 'X')): k.dish(.32); k.lamp((-.75, .1, 0), .05, 'l_green')
    # bras soudeurs
    for s in (-1, 1):
        with k.at(T(s * 1.2, .35, 1.7), R(-90, 'X'), R(-90 + s * 25)):
            k.arm(f'bras{"G" if s < 0 else "D"}', [(1.7, 22), (1.7, 62), (.7, 45)], .12, acc='green')
            k.cyl(.17, .35, (0, 0, .15), 'white'); k.cyl(.07, .5, (0, 0, .5), 'steel', r2=.03); k.cyl(.035, .04, (0, 0, .76), 'l_ion', b=0); k.torus(.13, .025, (0, 0, .36), 'copper')
            for a in (0, 180):
                with k.at(R(a)): k.rod((.13, 0, .2), (.16, 0, .6), .025, 'black')
            k.pop(); k.node('corps')
    # propulsion en nacelles
    for sx in (-1, 1):
        for z in (-2.3, .9):
            k.box((.7, .16, .5), (sx * 1.6, -.05, z), 'metal'); 
            with k.at(T(sx * 2.0, -.05, z)): k.lathe([(0, .75), (.2, .72), (.34, .45), (.36, -.3), (.3, -.5)], 'hull', label='nacelle'); k.torus(.36, .03, (0, 0, .1), 'green', sq=(.05, .14)); k.push(T(0, 0, -.45)); k.bell(.3, .5); k.pop()
    k.tank(.42, 1.9, 'gold', (-.5, -.6, -1.4)); k.tank(.42, 1.9, 'gold', (.5, -.6, -1.4)); k.tank(.3, 1.3, 'white', (0, -.55, .5))
    for s in (0, 180):
        with k.at(T(0, -.1, -2.9), R(s), T(1.2, 0, 0), R(90, 'X')): k.wing(3.6, 1.1, 3, yoke=.6)
    k.cyl(.5, .4, (0, 0, -3.0), 'dark'); 
    for a in (45, 135, 225, 315):
        with k.at(T(0, .1, 2.2), R(a), T(.95, 0, 0)): k.rcs(.17)
    k.finish(ao=1.5)

def capteur():
    k = Kit('capteur_asteroides', tile=2.6)
    # Remorqueur : filet tendu dans un grand cadre articulé à l'avant, corps compact, quatre moteurs ioniques.
    k.prism(8, .8, 2.2, mat='hull', b=.06, phase=22.5); k.prism(8, .84, .5, (0, 0, .2), 'gold', b=.03, phase=22.5); k.prism(8, .95, .2, (0, 0, 1.1), 'dark', phase=22.5); k.torus(.86, .04, (0, 0, .75), 'hazard', sq=(.06, .22), n=8)
    R0 = 2.7; z0 = 2.7; N = 12
    P = lambda a, r, z: Vector((r * math.cos(a), r * math.sin(a), z))
    for i in range(N):
        a, b = TAU * i / N, TAU * (i + 1) / N; k.rod(P(a, R0, z0), P(b, R0, z0), .06, 'white', 8); k.sphere(.1, P(a, R0, z0), 'steel', n=8)
        k.rod(P(a, R0 + .22, z0 - .3), P(b, R0 + .22, z0 - .3), .035, 'metal'); k.rod(P(a, R0, z0), P(a, R0 + .22, z0 - .3), .03); k.rod(P(a, R0 + .22, z0 - .3), P(b, R0, z0), .02)
        if i % 2 == 0: k.rod(P(a, .85, 1.1), P(a, 1.9, 1.75), .06, 'metal', 8); k.rod(P(a, 1.9, 1.75), P(a, R0, z0), .045, 'metal', 8); k.sphere(.09, P(a, 1.9, 1.75), 'amber', n=14); k.rod(P(a, .9, .6), P(a, 1.6, 1.52), .025, 'chrome')
    dz = lambda r: z0 - 1.15 * (1 - (r / R0) ** 2)     # poche du filet
    for i in range(24): a = TAU * i / 24; k.pipe([P(a, R0 * f, dz(R0 * f)) for f in (.12, .4, .7, 1)], .012, 'chrome', 4, 2)
    for f in (.12, .27, .42, .57, .72, .87): k.torus(R0 * f, .011, (0, 0, dz(R0 * f)), 'chrome', m=4, n=48)
    k.cyl(.32, .1, (0, 0, dz(0) + .01), 'amber')
    for i in k.ring(4, .5, 45):
        with k.at(T(0, 0, -1.35)): k.ion(.3, 'l_amber'); k.cyl(.12, .3, (0, 0, .35), 'metal')
    for i in k.ring(4, .95): k.tank(.24, 1.1, 'white', (0, 0, -.55), bands=1)
    for s in (0, 180):
        with k.at(R(s + 22.5), T(.8, 0, -.1), R(90, 'X')): k.wing(3.0, 1.1, 3, yoke=.5)
    with k.at(T(0, .78, .0), R(-90, 'X')): k.greeble(.5, 1.2, 7, .8); k.push(T(0, .5, .1)); k.dish(.4); k.pop()
    k.lamp((0, -.55, 1.2), .07, 'l_amber'); k.lamp((0, .55, 1.2), .07, 'l_amber')
    for i in k.ring(4, .8, 90):
        with k.at(T(0, 0, -.95)): k.rcs(.14)
    k.finish(ao=1.3)

def cargo():
    k = Kit('cargo_lunaire', tile=2)
    # Capsule de fret : bouclier thermique, conteneur à pièges magnétiques, patins de catapulte.
    k.lathe([(1.12 * math.sin(a * math.pi / 36), .62 + 1.13 * math.cos(a * math.pi / 36)) for a in range(19)], 'burnt', label='ogive')
    k.lathe([(1.08, .62), (1.12, .58), (1.12, -1.2), (1.05, -1.3), (.8, -1.3)], 'white', label='coque'); k.torus(1.13, .03, (0, 0, .3), 'orange', sq=(.05, .2)); k.torus(1.13, .03, (0, 0, -.95), 'dark', sq=(.05, .16)); k.cyl(.82, .1, (0, 0, -1.3), 'dark')
    for i in k.ring(6, 1.12, 30):
        k.box((.08, .5, 1.0), (0, 0, -.35), 'hull', b=.03); k.box((.1, .3, .07), (.02, 0, .05), 'l_blue', b=.01)
        for z in (-.7, -.55, -.4, -.25): k.box((.1, .34, .05), (.02, 0, z), 'black', b=.01)
    for i in k.ring(4, 1.12): k.box((.26, .2, 1.9), (.08, 0, -.3), 'metal', b=.04); k.box((.14, .28, .3), (.2, 0, .45), 'copper', b=.03); k.box((.14, .28, .3), (.2, 0, -.95), 'copper', b=.03)
    for i in k.ring(4, .52, 45):
        with k.at(T(0, 0, -1.45)): k.bell(.2, .32)
    k.cyl(.26, .2, (0, 0, -1.4), 'steel'); k.torus(.2, .03, (0, 0, -1.5), 'l_red', m=6)
    for i in k.ring(4, 1.13, 15):
        with k.at(T(0, 0, .5)): k.rcs(.1)
    k.finish(ao=.8)
M = [exploration, minage, construction, capteur, cargo]
