from kit import *
def pente(r, a): return (r * math.cos(math.radians(a)), r * math.sin(math.radians(a)))
def tuile(nom, cel, lum, acc):
    k = Kit(nom, tile=2.2); r = 2.0; H = [pente(r, 60 * i) for i in range(6)]
    # Face solaire = +Z, dos (radiateur) = -Z. Quatre états : ossature, à moitié couverte, presque finie, finie.
    def os_(full):
        k.torus(r * .955, .05, mat='metal', n=6, sq=(.15, .22))
        for i in k.ring(6, r * .97): k.prism(6, .15, .3, mat='dark', b=.02); k.cyl(.05, .34, mat='steel', n=10)
        for i in range(3): k.push(R(60 * i)); k.box((r * 1.8, .09, .12), (0, 0, -.02), 'metal', b=.015); k.pop()
        k.torus(r * .47, .03, mat='metal', n=6, sq=(.09, .12)); k.prism(6, .3, .24, mat='hull', b=.03); k.cyl(.12, .3, mat='dark')
        for i in k.ring(6, r * .8, 30): k.push(R(90)); k.box((r * .8, .05, .07), (0, r * .04, -.03), 'steel', b=0); k.pop()
        for i in k.ring(6, r * .84, 30): k.box((.12, .5, .16), (0, 0, 0), acc, b=.02)
    def cellules(n):
        for i in range(n):
            k.push(R(60 * (i % 6) + 30))
            c, s = math.cos(math.radians(30)), .5; q = r * .86; g = .05
            tri = [(.34, -.34 * .577 + g / 2), (q * c - .02, -q * s + g), (q * c - .02, q * s - g), (.34, .34 * .577 - g / 2)]
            k.plate(tri, .035, (0, 0, .1), cel, b=0, label='cellules'); k.plate([(x * .985 + .006, y * .95) for x, y in tri], .03, (0, 0, .078), 'white', b=0); k.pop()
    def dos(n):
        for i in range(n):
            k.push(R(60 * i + 30), T(0, 0, -.1)); q = r * .84; c = math.cos(math.radians(30))
            k.plate([(.36, -.17), (q * c, -q * .5 + .06), (q * c, q * .5 - .06), (.36, .17)], .04, (0, 0, 0), 'dark', b=0)
            for j in range(5): x = .55 + j * .2; k.box((.03, x * 1.0, .09), (x, 0, -.05), 'radiator', b=0)
            k.box((.035, .95, .03), (1.37, 0, -.035), lum, b=0); k.pop()
        k.push(R(180, 'X'), T(0, 0, .1)); k.prism(6, .33, .1, mat='hull', b=.02); k.torus(.2, .02, (0, 0, .06), lum, n=24, m=6); k.greeble(.3, .3, 3, .6, .05); k.pop()
    for e, (n, m) in enumerate(((0, 0), (3, 0), (5, 3), (6, 6))):
        k.node(f'etat{e + 1}', Matrix.Identity(4)); os_(1); cellules(n); dos(m) if m else None
        if e == 3:
            for i in k.ring(6, r * .9): k.lamp((0, 0, .15), .025, lum)
    k.finish(ao=.8)
def continu(): tuile('tuile_continue', 'solar', 'l_cyan', 'steel')
def eruption(): tuile('tuile_eruption', 'solarb', 'l_orange', 'copper')
def leger():
    """Version allégée des deux tuiles, pour couvrir la sphère (des milliers d'exemplaires)."""
    k = Kit('tuiles_sphere', tile=1.0); r = 1.0
    for nm, cel, lum in (('continue', 'solar', 'l_cyan'), ('eruption', 'solarb', 'l_orange'), ('ossature', None, None)):
        k.node(nm, Matrix.Identity(4)); k.lathe([(r * .9, .03), (r * .985, .03), (r * .985, -.05), (r * .9, -.05), (r * .9, .03)], 'metal', n=6, flat=True, uv='box')
        for i in range(3): k.push(R(60 * i)); k.box((r * 1.8, .035, .035), (0, 0, .012 if cel else 0), 'steel', b=0); k.pop()
        if cel:
            k.plate([pente(r * .91, 60 * i) for i in range(6)], .015, (0, 0, .015), cel, b=0); k.plate([pente(r * .91, 60 * i) for i in range(6)], .015, (0, 0, -.02), 'dark', b=0)
            for s in (-1, 1): k.box((1.25, .03, .012), (0, s * .33, -.034), lum, b=0)
            for j in range(-2, 3): k.box((.02, .5, .035), (j * .2, 0, -.045), 'radiator', b=0)
    for p, cel in (('c', 'solar'), ('e', 'solarb')):   # tuiles en cours de soudure
        for e, n in ((1, 2), (2, 4)):
            k.node(f'{p}{e}', Matrix.Identity(4)); k.lathe([(r * .9, .03), (r * .985, .03), (r * .985, -.05), (r * .9, -.05), (r * .9, .03)], 'metal', n=6, flat=True, uv='box')
            for i in range(3): k.push(R(60 * i)); k.box((r * 1.8, .035, .035), (0, 0, 0), 'steel', b=0); k.pop()
            for i in range(n): k.plate([(0, 0), pente(r * .91, 60 * i), pente(r * .91, 60 * i + 60)], .015, (0, 0, .015), cel, b=0); k.plate([(0, 0), pente(r * .91, 60 * i), pente(r * .91, 60 * i + 60)], .015, (0, 0, -.015), 'dark', b=0)
    k.finish(ao=2.4)
M = [continu, eruption, leger]
