"""Boîte à outils de modélisation (Blender) : chaque appel pose une pièce biseautée, dépliée et texturée dans la scène."""
import bpy, bmesh, math, os, random, sys
from mathutils import Matrix, Vector, Euler, Quaternion
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../modeles'))
TAU = math.tau
# MODE=jeu : version détaillée du jeu (sans socle de terrain) ; MODE=leger : version des flottes (petites pièces retirées, moins de facettes).
MODE = os.environ.get('MODE', ''); LEGER = MODE == 'leger'
CIBLE = {'sonde_minage': 5000, 'sonde_construction': 4500, 'piege_magnetique': 4500, 'station_laser': 5500, 'accelerateur_detecteur': 5000}
GARDE = {'corps', 'anneau', 'coeur', 'continue', 'eruption', 'ossature', 'c1', 'c2', 'e1', 'e2'}
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
TEX = {'hull', 'dark', 'gold', 'solar', 'solarb', 'radiator', 'metal', 'copper', 'hazard', 'rock', 'ice', 'iron', 'earth', 'moon', 'pad', 'white'}
PLAIN = { # couleur, métal, rugosité, émission
 'black': ((.018, .019, .022), .2, .55, 0), 'rubber': ((.03, .03, .032), 0, .85, 0),
 'steel': ((.42, .43, .45), 1, .3, 0), 'chrome': ((.75, .76, .78), 1, .12, 0), 'burnt': ((.17, .14, .13), .9, .38, 0),
 'cyan': ((.05, .42, .55), .1, .42, 0), 'amber': ((.80, .36, .03), .1, .42, 0), 'green': ((.16, .46, .12), .1, .42, 0),
 'red': ((.55, .06, .04), .1, .42, 0), 'violet': ((.24, .13, .55), .15, .42, 0), 'orange': ((.75, .22, .04), .1, .42, 0), 'blue': ((.05, .13, .48), .15, .42, 0),
 'glass': ((.01, .016, .022), .6, .06, 0), 'mirror': ((.85, .87, .9), 1, .04, 0),
 'l_white': ((1, .94, .82), 0, .5, 4), 'l_cyan': ((.25, .85, 1), 0, .5, 5), 'l_amber': ((1, .5, .1), 0, .5, 5), 'l_green': ((.3, 1, .45), 0, .5, 4),
 'l_red': ((1, .1, .05), 0, .5, 5), 'l_violet': ((.55, .28, 1), 0, .5, 6), 'l_magenta': ((1, .3, .8), 0, .5, 6), 'l_blue': ((.22, .42, 1), 0, .5, 6), 'l_orange': ((1, .32, .06), 0, .5, 6),
 'cr_vert': ((.05, .42, .30), .3, .12, 0), 'cr_glace': ((.45, .72, .88), .1, .08, 0),
 'l_ion': ((.45, .72, 1), 0, .5, 7),
}

def material(name):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    if name in TEX:
        def img(s, cs):
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{ROOT}/tex/{name}_{s}.jpg', check_existing=True)
            t.image.colorspace_settings.name = cs; return t
        nt.links.new(img('c', 'sRGB').outputs[0], b.inputs['Base Color'])
        sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(img('orm', 'Non-Color').outputs[0], sep.inputs[0])
        nt.links.new(sep.outputs[1], b.inputs['Roughness']); nt.links.new(sep.outputs[2], b.inputs['Metallic'])
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(img('n', 'Non-Color').outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])
    else:
        c, me, ro, em = PLAIN[name]; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = me; b.inputs['Roughness'].default_value = ro
        m.diffuse_color = (*c, 1)
        if em: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = em; b.inputs['Base Color'].default_value = (0, 0, 0, 1)
    return m

def orient(d, up=Z):
    """Matrice qui amène l'axe Z sur la direction d."""
    return Vector(d).normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()
def T(x=0, y=0, z=0): return Matrix.Translation((x, y, z))
def R(deg, ax='Z'): return Matrix.Rotation(math.radians(deg), 4, ax)
def S(k): return Matrix.Diagonal((k, k, k, 1))

class Kit:
    def __init__(k, name, tile=4., bevel=1., seg=1.):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        k.name, k.tile, k.bv, k.sg = name, tile, bevel, seg
        k.M = Matrix.Identity(4); k.stack = []; k.rng = random.Random(name)
        k.nodes = {}; k.cur = None; k.parts = []; k.node('corps')
    # --- repères ---
    def push(k, *ms):
        k.stack.append(k.M.copy())
        for m in ms: k.M = k.M @ m
        return k
    def pop(k): k.M = k.stack.pop()
    def __enter__(k): return k
    def __exit__(k, *a): k.pop()
    def at(k, *ms): return k.push(*ms)
    def node(k, name, pivot=None, parent=None):
        """Partie mobile (articulation) : les pièces suivantes lui appartiennent ; pivot = repère courant."""
        if LEGER and name not in GARDE: name = 'corps'
        if name not in k.nodes:
            e = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(e); e.empty_display_size = .3
            if pivot is not None: e.matrix_world = k.M @ pivot
            if parent: mw = e.matrix_world.copy(); e.parent = k.nodes[parent]; e.matrix_parent_inverse = k.nodes[parent].matrix_world.inverted(); e.matrix_world = mw
            k.nodes[name] = e; bpy.context.view_layer.update()
        k.cur = name
        return k
    def ring(k, n, r=0, phase=0, axis='Z'):
        for i in range(n): k.push(R(phase + 360 * i / n, axis), T(r, 0, 0)); yield i; k.pop()
    # --- finalisation d'une pièce ---
    def add(k, bm, mat, M=None, uv='box', label='piece', flat=False, tile=None):
        W = k.M @ (M or Matrix.Identity(4)); t = tile or k.tile
        if MODE and (label in ('terrain', 'socle', 'caillou') or mat in ('earth', 'moon') and not k.name.startswith('asteroide')): bm.free(); return None
        if LEGER and k.name != 'tuiles_sphere':
            c = [v.co for v in bm.verts]; d = sorted(max(p[i] for p in c) - min(p[i] for p in c) for i in range(3))
            lum = mat.startswith('l_')
            if d[2] < k.tile * (.05 if lum else .13) or d[1] < k.tile * (.008 if lum else .017) or label in ('marquage', 'equipement', 'ailettes', 'rcs', 'charniere', 'diagonale', 'bloc'): bm.free(); return None
        L = bm.loops.layers.uv.verify(); bm.normal_update()
        o = Vector((k.rng.random(), k.rng.random()))
        if uv == 'box':
            for f in bm.faces:
                n = f.normal; a = max(range(3), key=lambda i: abs(n[i]) + (.001 if i == 2 else 0))
                for l in f.loops:
                    c = l.vert.co; l[L].uv = Vector(((c.y, c.z), (c.x, c.z), (c.x, c.y))[a]) / t + o
        elif uv == 'cyl':
            rm = max((v.co.xy.length for v in bm.verts), default=1); rep = max(1, round(TAU * rm / t))
            for f in bm.faces:
                if abs(f.normal.z) > .9:
                    for l in f.loops: l[L].uv = l.vert.co.xy / t + o
                    continue
                c = f.calc_center_median(); a0 = math.atan2(c.y, c.x)
                for l in f.loops:
                    p = l.vert.co; a = math.atan2(p.y, p.x) if p.xy.length > 1e-6 else a0
                    while a - a0 > math.pi: a -= TAU
                    while a - a0 < -math.pi: a += TAU
                    l[L].uv = (a / TAU * rep + o.x, (p.z + p.xy.length * (abs(f.normal.z))) / t + o.y)
        ca = math.cos(math.radians(38))
        for f in bm.faces: f.smooth = not flat
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.link_faces[0].normal.dot(e.link_faces[1].normal) < ca: e.smooth = False
        me = bpy.data.meshes.new(label); bm.to_mesh(me); bm.free(); me.materials.append(material(mat))
        ob = bpy.data.objects.new(label, me); bpy.context.scene.collection.objects.link(ob)
        ob.matrix_world = W; e = k.nodes[k.cur]; ob.parent = e; ob.matrix_parent_inverse = e.matrix_world.inverted()
        k.parts.append((ob, k.cur)); return ob
    # --- primitives ---
    def box(k, s, p=(0, 0, 0), mat='hull', b=None, rot=None, taper=None, label='caisson'):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            if taper and v.co.z > 0: v.co.x *= taper[0]; v.co.y *= taper[1]
            v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
        w = min(s) * .12 if b is None else b
        if LEGER: w = 0
        w = min(w * k.bv, min(s) * .45)
        if w > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=w, segments=1 if min(s) < .12 * k.tile else 2, profile=.6, affect='EDGES')
        return k.add(bm, mat, T(*p) @ (rot or Matrix.Identity(4)), label=label)
    def prism(k, n, r, h, p=(0, 0, 0), mat='hull', b=None, ax=Z, phase=0, r2=None, label='prisme'):
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
        w = min(r, h) * .08 if b is None else b
        if LEGER: w = 0
        if w > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=w, segments=2, profile=.6, affect='EDGES')
        return k.add(bm, mat, T(*p) @ orient(ax) @ R(phase), uv='box', label=label)
    def lathe(k, prof, mat='hull', p=(0, 0, 0), ax=Z, n=None, label='tour', uv='cyl', arc=360, flat=False):
        """Pièce de révolution : prof = [(rayon, hauteur)…]."""
        rm = max(a[0] for a in prof); n = n or k.nseg(rm); n = (n if n <= 12 else max(8, int(n * .3) // 2 * 2)) if LEGER else n; bm = bmesh.new(); full = arc >= 360; cols = []
        for i in range(n if full else n + 1):
            a = math.radians(arc) * i / n
            cols.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for r, z in prof])
        for i in range(n):
            A, B = cols[i], cols[(i + 1) % len(cols)]
            for j in range(len(prof) - 1): bm.faces.new((A[j], B[j], B[j + 1], A[j + 1]))
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5 * max(1, rm))
        bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges[:])
        return k.add(bm, mat, T(*p) @ orient(ax), uv=uv, label=label, flat=flat)
    def nseg(k, r):
        q = r / k.tile; return max(8, int((10 if q < .03 else 16 if q < .08 else 26 if q < .2 else 44 if q < .6 else 64 if q < 1.5 else 96) * k.sg) // 2 * 2)
    def cyl(k, r, h, p=(0, 0, 0), mat='hull', ax=Z, r2=None, b=None, n=None, label='cylindre'):
        """Cylindre centré en p, arêtes chanfreinées."""
        q = r if r2 is None else r2; w = min(r, q if q > 0 else r, h) * .1 if b is None else b; w = 0 if LEGER else w; H = h / 2
        prof = [(0, -H), (r - w, -H), (r, -H + w), (q, H - w), (max(0, q - w), H), (0, H)] if w else [(0, -H), (r, -H), (q, H), (0, H)]
        return k.lathe(prof, mat, p, ax, n, label)
    def rod(k, a, b, r, mat='metal', n=6, label='barre'):
        a, b = Vector(a), Vector(b); bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=False, segments=n, radius1=r, radius2=r, depth=(b - a).length)
        return k.add(bm, mat, Matrix.Translation((a + b) / 2) @ orient(b - a), uv='cyl', label=label)
    def torus(k, R0, r, p=(0, 0, 0), mat='metal', ax=Z, n=None, m=None, arc=360, sq=None, label='tore'):
        """Tore ; sq=(largeur, hauteur) : section rectangulaire chanfreinée."""
        if sq:
            a, b = sq[0] / 2, sq[1] / 2; c = min(a, b) * .25
            pr = [(R0 - a + c, -b), (R0 + a - c, -b), (R0 + a, -b + c), (R0 + a, b - c), (R0 + a - c, b), (R0 - a + c, b), (R0 - a, b - c), (R0 - a, -b + c), (R0 - a + c, -b)]
        else:
            m = 5 if LEGER else m or max(6, k.nseg(r) // 2 + 2); pr = [(R0 + r * math.cos(TAU * i / m), r * math.sin(TAU * i / m)) for i in range(m + 1)]
        return k.lathe(pr, mat, p, ax, n or max(24, k.nseg(R0)), label, arc=arc)
    def pipe(k, pts, r, mat='metal', n=6, sm=3, label='conduite'):
        """Conduite suivant des points, coudes adoucis (Catmull-Rom)."""
        P = [Vector(p) for p in pts]
        if LEGER: n, sm = 4 if n < 10 else 6, min(sm, 2)
        if sm > 1 and len(P) > 2:
            Q = []; E = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
            for i in range(1, len(E) - 2):
                a, b, c, d = E[i - 1:i + 3]
                for s in range(sm):
                    t = s / sm; Q.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
            P = Q + [P[-1]]
        bm = bmesh.new(); rings = []; q = None; pd = None
        for i, p in enumerate(P):
            d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            q = d.to_track_quat('Z', 'Y') if q is None else pd.rotation_difference(d) @ q; pd = d
            rings.append([bm.verts.new(p + q @ Vector((r * math.cos(TAU * j / n), r * math.sin(TAU * j / n), 0))) for j in range(n)])
        for a, b in zip(rings, rings[1:]):
            for j in range(n): bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        return k.add(bm, mat, uv='box', label=label)
    def sphere(k, r, p=(0, 0, 0), mat='hull', n=None, squash=1, label='sphere'):
        n = n or max(10, k.nseg(r)); h = n // 2; h = max(5, h // 3) if LEGER else h
        return k.lathe([(r * math.sin(math.pi * i / h), -r * squash * math.cos(math.pi * i / h)) for i in range(h + 1)], mat, p, n=n, label=label)
    def plate(k, pts, h, p=(0, 0, 0), mat='hull', b=None, rot=None, label='plaque'):
        """Contour 2D extrudé."""
        bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y, -h / 2)) for x, y in pts]); f.normal_update()
        if f.normal.z > 0: f.normal_flip()
        r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, h), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); w = h * .2 if b is None or LEGER and b else b
        if LEGER: w = 0
        if w: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=w, segments=1, affect='EDGES')
        return k.add(bm, mat, T(*p) @ (rot or Matrix.Identity(4)), label=label)
    def text(k, s, size, p, rot, mat='black', label='marquage'):
        c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.resolution_u = 2; c.extrude = size * .012
        o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); bm = bmesh.new(); bm.from_mesh(me)
        return k.add(bm, mat, T(*p) @ rot, label=label, flat=True)
    # --- ensembles ---
    def truss(k, a, b, w, bays, r, mat='metal', n=4, ends=True, skin=5):
        """Treillis : longerons, cadres, diagonales, nœuds."""
        a, b = Vector(a), Vector(b); L = (b - a).length; k.push(Matrix.Translation(a) @ orient(b - a)); h = w / 2 / math.cos(math.pi / n)
        C = [Vector((h * math.cos(TAU * (i + .5) / n), h * math.sin(TAU * (i + .5) / n), 0)) for i in range(n)]
        for c in C: k.rod(c, c + Z * L, r, mat, skin, 'longeron')
        for j in range(bays + 1):
            z = Z * (L * j / bays)
            for i in range(n):
                k.rod(C[i] + z, C[(i + 1) % n] + z, r * .7, mat, skin, 'cadre')
                if j < bays:
                    p, q = (i, (i + 1) % n) if j % 2 else ((i + 1) % n, i); k.rod(C[p] + z, C[q] + z + Z * (L / bays), r * .6, mat, 4, 'diagonale')
        k.pop()
    def wing(k, L, W, n, mat='solar', gap=.04, th=.03, yoke=.5, back='white', frame='metal'):
        """Aile solaire le long de +X : bras en Y, n volets articulés, cadres, raidisseurs et câbles au dos. Face active +Z."""
        k.rod((0, 0, 0), (yoke * .45, 0, 0), th * 1.3, frame, 8); pw = (L - yoke) / n
        for s in (-1, 1): k.rod((yoke * .45, 0, 0), (yoke, s * W * .32, 0), th * .8, frame, 6)
        for i in range(n):
            x = yoke + pw * i; g = gap * pw
            with k.at(T(x + pw / 2, 0, 0)):
                k.box((pw - g, W, th), mat=back, b=th * .25, label='volet')
                a, b = pw - g - th * 2.4, (W - th * 5) / 2
                for s in (-1, 1): k.box((a, b, th * .5), (0, s * (b / 2 + th * .6), th * .5), mat, b=0, label='cellules')
                for e in (-1, 1): k.box((th * .9, W * 1.005, th * 1.7), (e * (pw - g) / 2, 0, 0), frame, b=th * .2, label='cadre')
                for e in (-.33, .33): k.box((pw - g, th * 1.2, th * 1.4), (0, e * W, -th * 1.1), frame, b=th * .2, label='raidisseur')
                k.rod((-(pw - g) / 2, 0, -th * 1.2), ((pw - g) / 2, 0, -th * 1.2), th * .4, 'black', 5)
            if i:
                for e in (-.36, 0, .36): k.cyl(th * .9, W * .07, (x, e * W, -th * .3), 'steel', ax=Y, n=8, label='charniere')
    def radiators(k, L, W, n, th=.03, mat='radiator'):
        """Radiateur déployé le long de +X, face ±Z."""
        pw = L / n
        for i in range(n):
            with k.at(T(pw * (i + .5), 0, 0)):
                k.box((pw * .94, W, th), mat=mat, b=th * .3, label='radiateur')
                for s in (-1, 1): k.rod((-pw / 2, s * W * .5, 0), (pw / 2, s * W * .5, 0), th * 1.1, 'metal', 8, 'collecteur')
    def dish(k, r, depth=None, feed=True, mat='white', back='hull'):
        """Parabole tournée vers +Z, sommet à l'origine."""
        d = depth or r * .32; N = 9; f = [(r * i / N, d * (i / N) ** 2) for i in range(N + 1)]; t = r * .025
        k.lathe(f[::-1], mat, label='parabole'); k.lathe([(a, z - t) for a, z in f] + [(r + t * .4, d - t * .5), (r, d)], back, label='dos')
        k.torus(r * .55, t * .8, (0, 0, d * .3 - t * 2), 'metal')
        for i in k.ring(8): k.pipe([(r * .12, 0, -t * 2), (r * .5, 0, d * .22 - t * 2.4), (r * .97, 0, d * .92 - t * 1.6)], t * .6, 'metal', 5)
        if feed:
            z = d + r * .42
            for i in k.ring(3, phase=30): k.rod((r * .82, 0, d * .67), (r * .07, 0, z), t * .45, 'black', 5)
            k.cyl(r * .13, r * .05, (0, 0, z), 'gold', r2=r * .09); k.cyl(r * .05, r * .28, (0, 0, r * .14), 'metal', r2=r * .035)
    def bell(k, r, L, mat='burnt', glow='l_ion', ribs=5):
        """Tuyère : col à l'origine, sortie vers -Z."""
        f = [(r * (.3 + .7 * (i / 8) ** .55), -L * i / 8) for i in range(9)]; t = r * .05
        k.lathe([(a + t, z) for a, z in f][::-1] + [(r * .3, 0)], mat, label='tuyere'); k.lathe(f, 'black', label='interieur')
        k.torus(r + t * .4, t * .9, (0, 0, -L), 'steel', m=6)
        for i in range(1, ribs): z = i / ribs; k.torus(r * (.3 + .7 * z ** .55) + t, t * .7, (0, 0, -L * z), 'steel', m=5)
        k.cyl(r * .42, L * .3, (0, 0, L * .13), 'dark'); k.cyl(r * .29, L * .04, (0, 0, -L * .04), glow, b=0, n=14)
        for i in k.ring(3): k.pipe([(r * .38, 0, L * .22), (r * .75, 0, -L * .05), (r * .72, 0, -L * .28)], t, 'copper', 5)
    def ion(k, r, glow='l_ion'):
        """Propulseur ionique à grille : sortie vers -Z."""
        k.cyl(r * 1.05, r * .9, (0, 0, 0), 'metal', r2=r * .9); k.torus(r, r * .1, (0, 0, -r * .45), 'steel'); k.cyl(r * .88, r * .06, (0, 0, -r * .44), glow, b=0)
        for a in range(-3, 4):
            q = a / 4 * r * .88; w = math.sqrt(max(0, (r * .88) ** 2 - q * q)); k.rod((q, -w, -r * .49), (q, w, -r * .49), r * .025, 'black', 4); k.rod((-w, q, -r * .5), (w, q, -r * .5), r * .025, 'black', 4)
        k.pipe([(r * 1.05, 0, r * .3), (r * 1.4, 0, 0), (r * 1.25, 0, -r * .5)], r * .06, 'steel', 6)
    def rcs(k, s):
        """Bloc de quatre petits propulseurs d'attitude, posé sur +X."""
        k.box((s, s, s), (s * .5, 0, 0), 'white', b=s * .15)
        for d in ((0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)): k.cyl(s * .2, s * .55, Vector((s * .55, 0, 0)) + Vector(d) * s * .72, 'burnt', ax=d, r2=s * .34, b=0, n=10, label='rcs')
    def tank(k, r, L, mat='white', p=(0, 0, 0), ax=Z, bands=2, band='steel'):
        H = max(0, L / 2 - r); N = 6
        pr = [(r * math.sin(math.pi / 2 * i / N), -H - r * math.cos(math.pi / 2 * i / N)) for i in range(N + 1)]
        k.lathe(pr + [(a, -z) for a, z in pr[::-1]], mat, p, ax, label='reservoir')
        with k.at(T(*p), orient(ax)):
            for i in range(bands): k.torus(r * 1.01, r * .05, (0, 0, (H * 1.6 * ((i + .5) / bands - .5)) if H else 0), band, sq=(r * .07, r * .14))
            k.cyl(r * .16, r * .2, (0, 0, L / 2), 'steel')
    def dock(k, r):
        """Port d'amarrage vers +Z."""
        k.lathe([(r * 1.1, 0), (r * 1.1, r * .2), (r, r * .3), (r, r * .5), (r * .78, r * .5), (r * .72, r * .3), (0, r * .3)], 'metal', label='amarrage')
        for i in k.ring(3): k.plate([(-r * .1, -r * .22), (r * .1, -r * .12), (r * .1, r * .12), (-r * .1, r * .22)], r * .06, (r * .83, 0, r * .62), 'steel', rot=R(80, 'Y'))
        k.torus(r * .5, r * .035, (0, 0, r * .32), 'l_white', m=5)
        for i in k.ring(12): k.cyl(r * .05, r * .08, (r * .9, 0, r * .51), 'black', n=6, b=0)
    def greeble(k, w, h, n, sc=1., z=0, mats=('dark', 'metal', 'hull', 'white')):
        if LEGER: return
        return k.greeble_(w, h, n, sc, z, mats)
    def greeble_(k, w, h, n, sc, z, mats):
        """Petits équipements semés sur le plan XY (w × h), vers +Z."""
        r = k.rng; pl = []
        for _ in range(n * 6):
            if len(pl) >= n: break
            a, b = sc * r.uniform(.08, .32), sc * r.uniform(.08, .28); x, y = r.uniform(-w / 2 + a / 2, w / 2 - a / 2) if w > a else 0, r.uniform(-h / 2 + b / 2, h / 2 - b / 2) if h > b else 0
            if any(abs(x - q[0]) < (a + q[2]) / 2 + .01 * sc and abs(y - q[1]) < (b + q[3]) / 2 + .01 * sc for q in pl): continue
            pl.append((x, y, a, b)); t = sc * r.uniform(.04, .13); c = r.random(); m = r.choice(mats)
            if c < .66: k.box((a, b, t), (x, y, z + t / 2), m, b=min(a, b, t) * .15, label='equipement')
            elif c < .82: k.cyl(min(a, b) / 2, t, (x, y, z + t / 2), m, label='equipement')
            else:
                for e in (-1, 0, 1): k.box((a, b * .2, t * .8), (x, y + e * b * .33, z + t * .4), m, b=0, label='ailettes')
        for (x, y, a, b), (x2, y2, *_r) in list(zip(pl, pl[1:]))[::2]: k.pipe([(x, y, z + sc * .02), (x2, y, z + sc * .035), (x2, y2, z + sc * .02)], sc * .012, r.choice(('black', 'copper', 'steel')), 5, 2)
    def lamp(k, p, r, mat='l_red'): k.cyl(r * 1.3, r * .7, p, 'black', b=0, n=8); k.sphere(r, Vector(p) + Vector((0, 0, r * .4)), mat, n=8, label='feu')
    def rail(k, a, b, h, mat='amber', n=3):
        """Main courante."""
        a, b = Vector(a), Vector(b); u = Vector(h); k.rod(a + u, b + u, u.length * .12, mat, 5)
        for i in range(n): q = a.lerp(b, i / (n - 1)); k.rod(q, q + u * 1.04, u.length * .1, mat, 5)
    def windows(k, n, w, h, st, mat='l_white'):
        """Rangée de hublots le long de X, face +Z."""
        for i in range(n): x = (i - (n - 1) / 2) * st; k.box((w * 1.35, h * 1.35, h * .22), (x, 0, 0), 'metal', b=h * .06); k.box((w, h, h * .26), (x, 0, 0), mat if k.rng.random() < .8 else 'glass', b=0)
    def arm(k, name, segs, r, parent=None, mat='white', acc='amber'):
        """Bras articulé (chaque coude est un nœud animable). segs = [(longueur, angle°)…] ; laisse le repère au bout : appeler pop ensuite."""
        k.push(); par = parent or k.cur
        k.cyl(r * 1.9, r * 1.2, (0, 0, r * .5), 'dark')
        for i, (L, a) in enumerate(segs):
            nm = f'{name}_{i + 1}'; k.node(nm, Matrix.Identity(4), par); par = nm; k.M = k.M @ R(a, 'Y')
            k.cyl(r * 1.5, r * 3.2, mat='dark', ax=Y); k.cyl(r * 1.55, r * .5, (0, r * 1.2, 0), acc, ax=Y); k.cyl(r * .7, r * 3.8, mat='steel', ax=Y)
            q = r * (1 - .14 * i); k.lathe([(q * 1.15, r), (q * 1.15, r * 1.8), (q, r * 2.1), (q * .88, L - r * 2), (q * 1.1, L - r * 1.7), (q * 1.1, L - r)], mat, label='segment')
            k.pipe([(q * 1.3, 0, r * 1.2), (q * 1.45, 0, L * .5), (q * 1.3, 0, L - r)], r * .16, 'black', 5); k.rod((-q * 1.3, 0, r), (-q * 1.05, 0, L * .62), r * .3, 'chrome', 6)
            k.M = k.M @ T(0, 0, L)
        k.cyl(r * 1.05, r * 1.1, mat='dark')
    def crawl(k, p, s=1): pass
    # --- fin : fusion par nœud, occlusion ambiante, fichiers ---
    def finish(k, ao=None, samples=12):
        sc = bpy.context.scene; bpy.context.view_layer.update()
        os.makedirs(f'{ROOT}/blend', exist_ok=True)
        for im in bpy.data.images:
            if im.filepath: im.filepath = f'//../tex/{os.path.basename(im.filepath)}'
        bpy.context.preferences.filepaths.save_version = 0
        if not MODE: bpy.ops.wm.save_as_mainfile(filepath=f'{ROOT}/blend/{k.name}.blend', compress=True)   # pièces séparées, éditables
        out = []; tris = 0
        for nm, e in k.nodes.items():
            obs = [o for o, c in k.parts if c == nm]
            if not obs: continue
            bm = bmesh.new(); mats = []; inv = e.matrix_world.inverted()
            for o in obs:
                m = o.data.materials[0]
                if m not in mats: mats.append(m)
                i = mats.index(m); n0 = len(bm.faces); me = o.data; me.transform(inv @ o.matrix_world)
                if (inv @ o.matrix_world).determinant() < 0: me.flip_normals()
                bm.from_mesh(me); bm.faces.ensure_lookup_table()
                for f in bm.faces[n0:]: f.material_index = i
            if ao and not LEGER:   # grandes faces découpées pour que l'occlusion y ait du détail
                for _ in range(3):
                    es = [x for x in bm.edges if x.calc_length() > ao * .45 and any(f.calc_area() > (ao * .3) ** 2 for f in x.link_faces)]
                    if not es or len(bm.faces) > 90000: break
                    bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=True)
            bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
            me = bpy.data.meshes.new(nm); bm.to_mesh(me); bm.free()
            while len(me.uv_layers) > 1: me.uv_layers.remove(me.uv_layers[-1])
            for m in mats: me.materials.append(m)
            ob = bpy.data.objects.new(nm + '_m', me); sc.collection.objects.link(ob); ob.parent = e; ob.matrix_parent_inverse = Matrix.Identity(4)
            me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color_index = 0; me.color_attributes.render_color_index = 0
            if LEGER and k.name in CIBLE:   # flottes nombreuses : maillage encore simplifié
                me.calc_loop_triangles(); r = CIBLE[k.name] / max(1, len(me.loop_triangles))
                if r < 1: q = ob.modifiers.new('d', 'DECIMATE'); q.ratio = r
            w = ob.modifiers.new('n', 'WEIGHTED_NORMAL'); w.keep_sharp = True; out.append(ob); me.calc_loop_triangles(); tris += len(me.loop_triangles)
        for o, _ in k.parts: bpy.data.objects.remove(o)
        sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = 4
        sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = ao or k.tile
        bpy.ops.object.select_all(action='DESELECT')
        for o in out: o.select_set(True)
        bpy.context.view_layer.objects.active = out[0]; bpy.context.view_layer.update()
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        for o in out:
            c = o.data.color_attributes[0]; glow = [bool(m.name.startswith('l_')) for m in o.data.materials]
            for d in c.data: a = d.color[0]; a = .16 + .84 * min(1, a * 1.12) ** 1.15; d.color = (a, a, a, 1)
        for o in list(bpy.data.objects):
            if o.type == 'EMPTY' and not o.children: bpy.data.objects.remove(o)
        dst = f'{ROOT}/{k.name}' if not MODE else os.environ['SORTIE']; os.makedirs(dst, exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=f'{dst}/{k.name}{"_l" if LEGER else ""}.gltf', export_format='GLTF_SEPARATE', export_keep_originals=True, export_apply=True, export_vertex_color='ACTIVE',
            export_yup=True, export_animations=False, export_image_format='AUTO', export_tangents=False, export_attributes=False)
        print(f'OK {k.name} triangles={tris} noeuds={len(out)} pieces={len(k.parts)}')
