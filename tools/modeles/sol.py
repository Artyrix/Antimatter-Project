from kit import *
def dalle(k, n, r, h=.5, mat='pad'):
    k.prism(n, r, h, (0, 0, -h / 2), mat.strip(), b=.08); k.prism(n, r * 1.06, h * .5, (0, 0, -h * .8), 'earth' if mat == 'pad' else 'moon', b=.12)
def terrain(k, R0, mat, amp=.35, z=-.45, trou=None):
    """Socle de terrain : disque bosselé, avec cailloux."""
    from mathutils import noise
    bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=False, segments=96, radius=R0); bm.clear(); N = 34; V = {}
    for i in range(N + 1):
        r = R0 * i / N
        for j in range(96 if i else 1):
            a = TAU * j / 96; x, y = r * math.cos(a), r * math.sin(a); f = min(1, max(0, (r - (trou or 0)) / (R0 * .3))); e = max(0, (r / R0 - .9) / .1)
            V[i, j] = bm.verts.new((x, y, z + amp * f * (noise.fractal(Vector((x, y, 3)) * .35, 1, 2, 4) + .25) - e * e * 1.1))
    for i in range(N):
        for j in range(96):
            q = [V[i, j if i else 0], V[i + 1, j], V[i + 1, (j + 1) % 96], V[i, (j + 1) % 96 if i else 0]]; bm.faces.new(q[1:] + q[:1] if i else [q[0], q[1], q[2]])
    k.add(bm, mat, label='terrain', tile=k.tile * 1.4); 
    k.lathe([(0, z - 2.0), (R0 * .55, z - 1.9), (R0 * .9, z - 1.5), (R0 * .985, z - 1.0)], mat, label='socle')
    for _ in range(46):
        a, r = k.rng.random() * TAU, R0 * k.rng.uniform(.55, .93); s = k.rng.uniform(.06, .3) * (1 if _ % 5 else 1.8); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=s)
        o = k.rng.random() * 50
        for v in bm.verts: v.co *= 1 + .5 * noise.noise(v.co / s * .9 + Vector((o, 0, 0))); v.co.z *= .7
        k.add(bm, mat, T(r * math.cos(a), r * math.sin(a), z + .05), label='caillou', flat=True)

def piege():
    k = Kit('piege_magnetique', tile=5)
    # Piège magnétique : colonne de Penning sous une couronne supraconductrice tenue par six pylônes, réservoirs de froid autour.
    terrain(k, 9.5, 'earth', trou=6); dalle(k, 6, 5.8); k.prism(6, 4.0, .25, (0, 0, .12), 'dark', b=.05); k.torus(3.6, .05, (0, 0, .26), 'l_blue', sq=(.1, .05)); k.torus(5.35, .1, (0, 0, .01), 'hazard', n=6, sq=(.5, .03))
    k.lathe([(1.3, .2), (1.3, .5), (.95, .8), (.95, 2.2), (.7, 2.5), (.7, 2.7), (0, 2.7)], 'hull'); k.torus(.97, .05, (0, 0, 1.5), 'gold', sq=(.1, .9))
    k.lathe([(.55, 2.7), (.55, 5.4)], 'glass', label='chambre'); k.cyl(.12, 2.7, (0, 0, 4.05), 'l_blue', b=0)
    for z in (2.85, 3.25, 3.65, 4.05, 4.45, 4.85, 5.25): k.torus(.62, .07, (0, 0, z), 'copper', sq=(.16, .16))
    k.lathe([(0, 5.4), (.75, 5.4), (.8, 5.6), (.5, 6.4), (.15, 7.2), (0, 7.2)], 'hull'); k.rod((0, 0, 7.2), (0, 0, 8.6), .04, 'steel'); k.lamp((0, 0, 8.6), .09, 'l_blue')
    k.node('couronne', T(0, 0, 5.0), 'corps'); k.torus(3.1, .42, (0, 0, 5.0), 'white', m=20); k.torus(3.1, .05, (0, 0, 5.43), 'blue', sq=(.4, .08))
    for i in k.ring(18, 3.1, 10): k.torus(.45, .06, (0, 0, 5.0), 'copper' if i % 3 else 'dark', ax=Y, sq=(.12, .26), n=20)
    for i in k.ring(6, 2.66): k.box((.1, .5, .16), (0, 0, 5.0), 'l_blue', b=.02)
    k.node('corps')
    for i in k.ring(6):
        k.box((.9, .7, .5), (4.4, 0, .25), 'pad', b=.06); k.pipe([(4.4, 0, .4), (4.3, 0, 2.2), (3.9, 0, 4.0), (3.5, 0, 4.7)], .2, 'metal', 10, 4); k.rod((1.0, 0, 1.9), (3.9, 0, 3.9), .08, 'steel', 8); k.box((.7, .7, .6), (3.62, 0, 4.85), 'dark', b=.08); k.pipe([(4.6, .3, .4), (4.6, .3, 2.2), (4.1, .2, 4.3), (3.5, .1, 5.2)], .06, 'black', 6)
        k.push(R(30)); k.pop()
    for a in (30, 150, 270):
        with k.at(R(a), T(4.2, 0, 0)):
            for y in (-.75, .75): k.tank(.55, 2.3, 'white', (0, y, 1.35), band='blue'); k.cyl(.5, .3, (0, y, .3), 'dark'); k.pipe([(0, y, 2.5), (-.5, y * .8, 2.8), (-1.6, y * .3, 2.2), (-3.2, 0, 2.0)], .08, 'chrome', 8)
    for a in (90, 210, 330): k.push(R(a), T(4.2, 0, 0)); k.box((1.2, 2.0, 1.1), (0, 0, .55), 'hull', b=.08); k.push(T(0, 0, 1.1)); k.greeble(1, 1.7, 8, 1.7); k.pop(); k.box((.05, .7, .3), (.61, 0, .7), 'l_cyan', b=0); k.pop()
    k.finish(ao=2.2)

def detecteur():
    k = Kit('accelerateur_detecteur', tile=6)
    # Accélérateur au sol : le tunnel d'aimants traverse un grand détecteur en tonneau ouvert, à huit bobines toroïdales.
    terrain(k, 14, 'earth', trou=10); k.box((25, 9, .5), (0, 0, -.25), 'pad', b=.08); zc = 4.0; k.push(T(0, 0, zc), R(90, 'Y'))
    k.cyl(.16, 25, mat='chrome', b=0)
    k.lathe([(1.0, -2.2), (1.0, 2.2), (1.35, 2.2), (1.35, -2.2), (1.0, -2.2)], 'copper'); k.lathe([(1.5, -2.6), (1.5, 2.6), (2.05, 2.6), (2.05, -2.6), (1.5, -2.6)], 'violet')
    for z in (-2.62, 2.62):
        for i in k.ring(24, 1.77): k.box((.42, .3, .1), (0, 0, z), 'dark' if i % 2 else 'white', b=.02)
        for i in k.ring(16, 1.17): k.box((.26, .16, .1), (0, 0, z * .85), 'l_violet' if i % 4 == 0 else 'steel', b=.01)
    for i in k.ring(8, 0, 22.5):
        P = [(2.4, 0, -3.0), (3.5, 0, -3.0), (3.5, 0, 3.0), (2.4, 0, 3.0)]
        k.box((.42, .5, 5.6), (2.45, 0, 0), 'white', b=.1); k.box((.42, .5, 5.6), (3.6, 0, 0), 'white', b=.1)
        for s in (-1, 1): k.box((1.5, .5, .42), (3.02, 0, s * 2.75), 'white', b=.1)
        for z in (-1.4, 0, 1.4): k.box((.8, .2, .3), (3.02, 0, z), 'orange', b=.03)
        for z in (-2, -.7, .7, 2): k.box((.5, .6, .16), (3.6, 0, z), 'copper', b=.02)
        k.push(R(22.5)); k.box((.14, 2.2, 5.2), (3.3, 0, 0), 'dark', b=.03); k.box((.05, 1.8, .1), (3.4, 0, 1.6), 'l_violet', b=0); k.pop()
    # disques d'extrémité écartés
    for s in (-1, 1):
        with k.at(T(0, 0, s * 4.3), R(0 if s > 0 else 180, 'X')):
            k.torus(1.9, .2, mat='hull', sq=(3.0, .35), n=48); k.torus(3.42, .1, mat='steel', sq=(.14, .5), n=48)
            for i in k.ring(12): k.box((2.6, .5, .1), (1.95, 0, .2), 'violet' if i % 2 else 'dark', b=.02); k.box((.3, .3, .2), (3.1, 0, .25), 'copper', b=.03)
            k.torus(.5, .05, (0, 0, .24), 'l_violet', m=6)
    k.pop()
    # aimants de la ligne
    for x in (-10.6, -8.0, 8.0, 10.6):
        with k.at(T(x, 0, zc), R(90, 'Y')): k.cyl(.62, 2.1, mat='blue' if abs(x) > 9 else 'orange'); k.torus(.64, .05, (0, 0, .8), 'steel', sq=(.1, .16)); k.torus(.64, .05, (0, 0, -.8), 'steel', sq=(.1, .16)); k.cyl(.36, 2.5, mat='metal')
        for s in (-1, 1): k.box((.35, .5, 3.4), (x + s * .7, 0, 1.7), 'metal', b=.05); k.box((.7, 1.4, .25), (x + s * .7, 0, .12), 'dark', b=.04)
        k.pipe([(x - 1.2, .4, zc + .5), (x, .5, zc + .75), (x + 1.2, .4, zc + .5)], .07, 'copper', 6)
    for s in (-1, 1): k.pipe([(-12.4, s * .9, zc + .1), (-6, s * .9, zc + .1), (-5.2, s * 2.6, zc + 2.6), (-3, s * 2.9, zc + 3)], .1, 'chrome', 8, 4)
    # berceau, passerelles, armoires
    for x in (-2.2, 2.2):
        for s in (-1, 1): k.box((.7, .8, 1.7), (x, s * 2.9, .85), 'steel', b=.08); k.rod((x, s * 2.9, 1.6), (x, s * 2.1, 2.2), .25, 'metal', 10)
        k.box((.6, 6.4, .3), (x, 0, .3), 'dark', b=.05)
    for x in (-4.3, 4.3): k.box((.5, 5, .4), (x, 0, .25), 'amber', b=.05); k.box((.4, 1.6, .6), (x, 0, .7), 'metal', b=.05)
    for s in (-1, 1):
        for h in (1.9, 5.2):
            k.box((9, .7, .1), (0, s * 4.15, h), 'metal', b=.02); k.rail((-4.4, s * 4.45, h), (4.4, s * 4.45, h), (0, 0, .55), 'amber', 9)
        for x in (-4.4, -1.5, 1.5, 4.4): k.box((.16, .16, 5.8), (x, s * 4.45, 2.9), 'metal', b=.02)
        for j in range(5): k.box((.9, .7, 1.8), (6.2 + j * 1.05, s * 3.6, .9), 'hull', b=.05); k.box((.6, .02, .1), (6.2 + j * 1.05, s * 3.6 - .36 * s, 1.5), 'l_cyan' if j % 2 else 'l_green', b=0)
        for x in (-9, -7): k.tank(.6, 2.6, 'white', (x, s * 3.3, 1.5), band='violet')
    k.finish(ao=2.6)

def collisionneur():
    k = Kit('collisionneur_lunaire', tile=6)
    # Collisionneur lunaire : ligne d'aimants à même le régolithe, détecteur sphérique ouvert en pétales, le vide de la Lune sert de chambre.
    terrain(k, 13, 'moon', amp=.6, trou=6); dalle(k, 12, 5.2, mat='pad '); zc = 3.6
    k.sphere(.5, (0, 0, zc), 'l_amber', n=24); k.push(T(0, 0, zc))
    for ax in (X, Y): k.torus(1.25, .1, mat='copper', ax=ax, sq=(.16, .3), n=48)
    for i in k.ring(8, 0, 22.5):
        for h in (0, 1):
            pts = [(1.75 * math.cos(math.radians(a)), 0, (1 if h else -1) * 1.75 * math.sin(math.radians(a))) for a in range(14, 80, 10)]
            for a in range(16, 78, 12):
                e = math.radians(a); d = Vector((math.cos(e), 0, math.sin(e) * (1 if h else -1))); w = .95 * math.cos(e)
                if i in (0, 7) and h: continue      # deux pétales retirés : on voit le cœur
                k.push(Matrix.Translation(d * 2.35) @ orient(d, Y)); k.box((.42, w, .9), mat='white' if a % 24 == 16 else 'hull', b=.05); k.box((.24, w * .6, .25), (0, 0, .52), 'dark', b=.03); k.cyl(.07, .2, (0, 0, .7), 'l_amber' if a == 28 else 'copper', b=0); k.pop()
        k.push(R(22.5)); k.pipe([(2.1 * math.cos(math.radians(a)), 0, 2.1 * math.sin(math.radians(a))) for a in range(-78, 79, 12)] if i not in (7,) else [(2.1 * math.cos(math.radians(a)), 0, 2.1 * math.sin(math.radians(a))) for a in range(-78, 1, 12)], .1, 'metal', 8, 2); k.pop()
    k.torus(2.95, .12, mat='metal', sq=(.3, .4), n=64); k.pop()
    for i in k.ring(8, 3.5): k.pipe([(.6, 0, 0), (.4, 0, 1.8), (-.3, 0, zc - .2)], .15, 'steel', 8, 4); k.box((.9, .7, .3), (.6, 0, .1), 'dark', b=.05)
    for s in (0, 180):
        with k.at(R(s)):
            k.rod((.6, 0, zc), (12.2, 0, zc - 1.6), .13, 'chrome', 12)
            for j, x in enumerate((4.3, 6.4, 8.5, 10.6)):
                z = zc - 1.6 * (x - .6) / 11.6; k.push(T(x, 0, z), R(97.9, 'Y')); k.cyl(.52, 1.6, mat='gold' if j % 2 else 'amber'); k.torus(.53, .05, (0, 0, .62), 'steel', sq=(.12, .16)); k.torus(.53, .05, (0, 0, -.62), 'steel', sq=(.12, .16)); k.box((.3, .9, 1.0), (-.5, 0, 0), 'dark', b=.05); k.pop()
                for y in (-1, 1): k.rod((x, y * .3, z - .3), (x, y * .95, -.4), .09, 'metal', 8)
                k.box((.6, 2.3, .16), (x, 0, -.35), 'steel', b=.03)
            k.pipe([(3.2, .8, .1), (5, 1.6, -.2), (8, 1.4, -.1), (11, 1.8, -.2)], .09, 'black', 6, 4)
    for a in (90, 270):
        with k.at(R(a), T(6.6, 0, -.2)): k.box((2.2, 3.2, 1.5), (0, 0, .7), 'hull', b=.2, taper=(.85, .9)); k.push(T(0, 0, 1.45)); k.greeble(1.6, 2.6, 11, 2); k.pop(); k.box((.05, 1.0, .35), (-1.08, 0, .8), 'l_amber', b=0); k.box((2.0, 3.24, .2), (0, 0, .4), 'amber', b=.03); k.push(T(.5, -.7, 1.4), R(-55, 'Y')); k.wing(3.6, 2.2, 3, yoke=.5, th=.05); k.pop(); k.push(T(.4, 1.1, 1.5), R(25, 'Y')); k.dish(.7); k.pop()
    k.finish(ao=2.4)

def catapulte():
    k = Kit('catapulte_lunaire', tile=6)
    # Catapulte électromagnétique : rail à bobines qui se redresse, condensateurs de chaque côté, chariot et cargo (nœud « chariot »).
    from mathutils import noise
    L = 34; f = lambda x: 1.3 + 5.2 * max(0, (x + 6) / 23) ** 2.1; P = lambda x: Vector((x, 0, f(x))); D = lambda x: (P(x + .05) - P(x - .05)).normalized()
    bm = bmesh.new(); nx, ny = 90, 30; V = [[None] * (ny + 1) for _ in range(nx + 1)]
    for i in range(nx + 1):
        for j in range(ny + 1):
            x, y = -19 + 38 * i / nx, -7 + 14 * j / ny; e = max(0, abs(y) - 2.6) / 4.4; ed = max(0, max(abs(y) / 7, abs(x) / 19) - .93) / .07
            V[i][j] = bm.verts.new((x, y, -.4 + e * .9 * (noise.fractal(Vector((x, y, 9)) * .3, 1, 2, 4) + .2) - ed ** 2 * 1.2))
    for i in range(nx):
        for j in range(ny): bm.faces.new((V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1]))
    k.add(bm, 'moon', label='terrain', tile=8); k.box((37.4, 13.4, 1.2), (0, 0, -1.9), 'moon', b=.4)
    k.box((35, 4.4, .4), (0, 0, -.25), 'pad', b=.06)
    n = 46
    for i in range(n):
        x = -17 + L * i / (n - 1); p = P(x); d = D(x)
        with k.at(Matrix.Translation(p), Matrix.Rotation(-math.atan2(d.z, d.x), 4, 'Y'), R(90, 'Y')):
            if i % 2 == 0:
                k.torus(1.05, .1, mat='white' if i % 4 else 'orange', sq=(.4, .42), n=32); k.torus(.86, .04, mat='l_blue', sq=(.04, .1), n=32)
                for q in k.ring(4, 1.25, 45): k.box((.3, .4, .34), mat='dark', b=.05)
            else: k.torus(1.1, .1, mat='copper', sq=(.26, .2), n=32)
        if i % 4 == 0:
            for y in (-1, 1): k.rod((x, y * .9, p.z - .5), (x, y * 1.5, -.1), .13, 'metal', 8); k.box((.6, .6, .2), (x, y * 1.5, -.02), 'dark', b=.03)
            if p.z > 2.5: k.rod((x, -1.35, p.z * .4), (x, 1.35, p.z * .4), .08, 'metal'); k.rod((x, -1.0, p.z * .85 - .6), (x, 1.4, .3), .06); k.rod((x, 1.0, p.z * .85 - .6), (x, -1.4, .3), .06)
    xs = [-17 + L * i / 30 for i in range(31)]
    for a in (30, 150, 210, 330): c = Vector((0, math.cos(math.radians(a)) * .98, math.sin(math.radians(a)) * .98)); k.pipe([P(x) + c for x in xs], .07, 'steel', 6, 1)
    for y in (-1, 1): k.pipe([P(x) + Vector((0, y * 1.45, -.5)) for x in xs], .06, 'black', 6, 1)
    for s in (-1, 1):
        for j in range(7):
            x = -14 + j * 3.1; k.box((2.3, 1.2, 1.3), (x, s * 3.4, .5), 'hull', b=.1)
            for q in (-.7, 0, .7): k.cyl(.27, 1.1, (x + q, s * 3.4, 1.6), 'white'); k.cyl(.12, .2, (x + q, s * 3.4, 2.2), 'copper')
            k.box((1.6, .04, .1), (x, s * 2.79, .8), 'l_blue', b=0); k.pipe([(x, s * 2.8, .3), (x, s * 2.1, .2), (x, s * 1.4, .7)], .07, 'orange', 6)
    k.box((3.4, 3.4, 2.8), (-17.0, -4.6, 1.0), 'hull', b=.25); k.push(T(-17, -4.6, 2.4)); k.greeble(2.8, 2.8, 14, 2.2); k.push(T(.8, .8, 0)); k.rod((0, 0, 0), (0, 0, 1.5), .06); k.push(T(0, 0, 1.5), R(35, 'X')); k.dish(.8); k.pop(); k.pop(); k.pop(); k.box((1.8, .06, .5), (-17, -2.88, 1.5), 'l_white', b=0)
    for j in range(3): k.push(T(9.5 + j * 2.9, 5.2, .2), R(-90)); k.push(T(-.1, 0, .9), R(-35, 'Y')); k.wing(2.6, 2.4, 2, yoke=.3, th=.05); k.pop(); k.rod((0, 0, -.6), (0, 0, .9), .1); k.pop()
    k.node('chariot', T(-15.5, 0, f(-15.5)), 'corps')
    with k.at(Matrix.Translation(P(-13.2)), R(90, 'Y')):
        k.lathe([(.62 * math.sin(a * math.pi / 24), .55 + .75 * math.cos(a * math.pi / 24)) for a in range(13)], 'burnt'); k.cyl(.62, 1.7, (0, 0, -.3), 'white'); k.torus(.63, .03, (0, 0, .2), 'orange', sq=(.05, .2))
        for i in k.ring(4, .66): k.box((.2, .22, 1.6), (0, 0, -.3), 'copper', b=.03)
    k.finish(ao=2.4)
M = [piege, detecteur, collisionneur, catapulte]
