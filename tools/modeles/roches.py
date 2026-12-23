from kit import *
from mathutils import noise
def roche(nom, mat, seed, etir, creux, cailloux=0, cristaux=None):
    k = Kit(nom, tile=.9); r = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4 if MODE else 6, radius=1)
    C = [(Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized(), .08 + .42 * r.random() ** 2.6) for _ in range(creux)]; o = Vector((seed * 7.1, 0, 0))
    CUT = [(Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized(), r.uniform(.72, .92)) for _ in range(9)]
    for v in bm.verts:
        d = v.co.normalized(); h = 1 + .34 * noise.fractal(d * 1.1 + o, 1, 2, 3) + .09 * noise.ridged_multi_fractal(d * 2.6 + o, 1, 2, 4, 1, 2) + .035 * noise.fractal(d * 9 + o, 1, 2, 3)
        for c, q in CUT: t = d.dot(c); h = min(h, (q + .12 * noise.noise(d * 3 + o)) / t + .02) if t > .5 else h
        for c, R0 in C:
            a = d.angle(c) / R0
            if a < 1.6: h += R0 * (.30 * (a * a - 1) if a < 1 else 0) + R0 * .13 * math.exp(-((a - 1) * 3.6) ** 2)
        v.co = Vector((d.x * etir[0], d.y * etir[1], d.z * etir[2])) * h
    k.add(bm, mat, label='roche')
    if not k.parts: raise SystemExit('roche ecartee : ' + nom)
    bm = bmesh.new(); bm.from_mesh(k.parts[0][0].data); S = [(v.co.copy(), v.normal.copy()) for v in bm.verts]; bm.free()
    for _ in range(cailloux):
        p, n = r.choice(S); s = r.uniform(.015, .07); b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=2, radius=s); q = Vector((r.random() * 40, 0, 0))
        for v in b.verts: v.co *= 1 + .6 * noise.noise(v.co / s + q)
        k.add(b, mat, Matrix.Translation(p + n * s * .3), label='bloc', flat=True)
    if cristaux:
        for _ in range(cristaux[1]):
            p, n = r.choice(S)
            for j in range(r.randint(5, 9)):
                d = (n + Vector((r.gauss(0, .45), r.gauss(0, .45), r.gauss(0, .45)))).normalized(); L = r.uniform(.07, .26); w = L * r.uniform(.12, .2)
                k.lathe([(w, 0), (w * 1.05, L * .7), (0, L)], cristaux[0], p + d * L * -.15, d, n=6, flat=True, label='cristal')
    k.finish(ao=.7)
def metal(): roche('asteroide_metal', 'iron', 3, (1.2, .85, .8), 26, 50)
def silicium(): roche('asteroide_silicium', 'rock', 8, (1.0, 1.1, .78), 34, 60, ('mirror', 9))
def terres(): roche('asteroide_terres_rares', 'earth', 14, (1.35, .8, .85), 24, 60, ('cr_vert', 11))
def glace(): roche('asteroide_glace', 'ice', 21, (1.05, .95, .9), 20, 40, ('cr_glace', 10))
M = [metal, silicium, terres, glace]
