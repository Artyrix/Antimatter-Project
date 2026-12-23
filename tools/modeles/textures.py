#!/usr/bin/env python3
# Textures PBR répétables communes à tous les modèles : <nom>_c (couleur), <nom>_n (relief), <nom>_orm (occlusion, rugosité, métal).
import numpy as np, os, sys
from scipy.ndimage import gaussian_filter
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../modeles/tex')
N = 1024
rng = np.random.default_rng(7)

def noise(beta, seed, n=N, lo=1, aniso=(1, 1)):
    """Bruit fractal répétable (spectre en 1/f^beta), ramené à 0..1."""
    r = np.random.default_rng(seed)
    fx, fy = np.meshgrid(np.fft.fftfreq(n) * n * aniso[0], np.fft.fftfreq(n) * n * aniso[1])
    f = np.hypot(fx, fy); f[0, 0] = 1
    a = f ** (-beta / 2); a[f < lo] = 0; a[0, 0] = 0
    z = np.fft.ifft2(np.fft.fft2(r.standard_normal((n, n))) * a).real
    z = (z - z.mean()) / z.std()
    return np.clip(z * 0.18 + 0.5, 0, 1)

def normal(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5

def save(name, c, h, k, rough, metal, ao=None, size=N, q=88):
    c = np.broadcast_to(np.asarray(c, float), (N, N, 3)) if np.ndim(c) < 3 else c
    orm = np.dstack([np.ones((N, N)) if ao is None else ao, np.broadcast_to(rough, (N, N)), np.broadcast_to(metal, (N, N))])
    for suf, a, qq in (('c', c, q), ('n', normal(h, k), 92), ('orm', orm, q)):
        im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
        if size != N: im = im.resize((size, size), Image.LANCZOS)
        im.save(f'{OUT}/{name}_{suf}.jpg', quality=78 if name in ('rock','ice','iron','earth','moon') else qq, subsampling=2 if name in ('rock','ice','iron','earth','moon') else 0)
    print(name)

def split(x, y, w, h, out, mn, r):
    if (w <= mn * 2 and h <= mn * 2) or (max(w, h) < mn * 4 and r.random() < 0.28): out.append((x, y, w, h)); return
    if w > h * (0.8 + 0.4 * r.random()):
        c = int(np.clip(round(w * r.choice([0.33, 0.5, 0.5, 0.66]) / 16) * 16, mn, w - mn)) if w >= 2 * mn else 0
        if not c: out.append((x, y, w, h)); return
        split(x, y, c, h, out, mn, r); split(x + c, y, w - c, h, out, mn, r)
    else:
        c = int(np.clip(round(h * r.choice([0.33, 0.5, 0.5, 0.66]) / 16) * 16, mn, h - mn)) if h >= 2 * mn else 0
        if not c: out.append((x, y, w, h)); return
        split(x, y, w, c, out, mn, r); split(x, y + c, w, h - c, out, mn, r)

def panels(name, base, var, metal, rough, seed, mn=96, tint=None):
    """Tôles : découpe irrégulière, joints creux, rivets, trappes, salissures légères."""
    r = np.random.default_rng(seed); P = []; split(0, 0, N, N, P, mn, r)
    tone = np.zeros((N, N)); rr = np.zeros((N, N)); col = np.ones((N, N, 3)) * base
    hi = Image.new('L', (N, N), 160); d = ImageDraw.Draw(hi)
    gr = Image.new('L', (N, N), 0); dg = ImageDraw.Draw(gr)
    for (x, y, w, h) in P:
        t = r.normal(0, var); tone[y:y + h, x:x + w] = t; rr[y:y + h, x:x + w] = r.normal(0, 0.05)
        if tint is not None and r.random() < 0.10: col[y:y + h, x:x + w] = tint
        lv = 160 + int(r.integers(-8, 9))
        d.rectangle([x, y, x + w - 1, y + h - 1], fill=lv)
        for a in range(3): dg.rectangle([x + a - 1, y + a - 1, x + w - a, y + h - a], outline=255 - a * 90)
        # rivets le long des bords
        st = 22
        for px in range(x + 14, x + w - 10, st):
            for py in (y + 10, y + h - 11): d.ellipse([px - 2, py - 2, px + 2, py + 2], fill=lv + 34)
        for py in range(y + 14, y + h - 10, st):
            for px in (x + 10, x + w - 11): d.ellipse([px - 2, py - 2, px + 2, py + 2], fill=lv + 34)
        k = r.random()
        if w > 150 and h > 120 and k < 0.45:   # trappe vissée
            a, b = int(w * .28), int(h * .28); q = [x + a, y + b, x + w - a, y + h - b]
            d.rounded_rectangle(q, 10, fill=lv + 22); dg.rounded_rectangle(q, 10, outline=200, width=3)
        elif w > 110 and h > 110 and k < 0.62:  # grille d'aération
            for g in range(y + 34, y + h - 30, 12): d.rectangle([x + 28, g, x + w - 28, g + 5], fill=lv - 70); dg.rectangle([x + 28, g, x + w - 28, g + 5], fill=170)
    H = np.asarray(hi.filter(ImageFilter.GaussianBlur(0.9)), float) / 255; G = np.asarray(gr.filter(ImageFilter.GaussianBlur(0.8)), float) / 255
    H = H - G * 0.45
    wide = np.asarray(Image.fromarray((G * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)), float) / 255
    n1, n2, st = noise(2.2, seed + 1), noise(1.1, seed + 2), noise(1.8, seed + 3, aniso=(1, .12))
    c = col * (1 + tone + (n1 - .5) * .16 + (n2 - .5) * .05 - np.clip(st - .55, 0, 1) * .35)[..., None]
    c = c * (1 - G * .62 - wide * .22)[..., None]
    save(name, c, H + n2 * .02, 5, np.clip(rough + rr + (n1 - .5) * .28 + G * .3, .15, 1), np.clip(metal - G * .3, 0, 1), 1 - G * .7)

def gold():
    # Isolant multicouche : feuille froissée, facettes nettes (différence des deux plus proches germes, répétable)
    from scipy.spatial import cKDTree
    yy, xx = np.mgrid[0:N, 0:N]; P = np.c_[xx.ravel(), yy.ravel()].astype(float); h = np.zeros((N, N))
    for cnt, amp, s in ((70, 1, 1), (260, .5, 2), (1100, .2, 3)):
        p = np.random.default_rng(s).random((cnt, 2)) * N
        q = np.concatenate([p + [a, b] for a in (-N, 0, N) for b in (-N, 0, N)])
        g = np.random.default_rng(s + 9).normal(0, 1, (cnt, 2)); g = np.tile(g, (9, 1))
        _, i = cKDTree(q).query(P, workers=8); d = P - q[i]
        h += amp * ((d * g[i]).sum(1) / N * np.sqrt(cnt)).reshape(N, N) * .12
    h = gaussian_filter(h, 1.6, mode="wrap")
    seam = np.zeros((N, N)); 
    for s in range(0, N, 256): seam[s:s + 4] = 1; seam[:, s:s + 4] = 1
    n = noise(2, 31)
    save('gold', np.array([1.0, .74, .32]) * (0.92 + (n - .5) * .3 - seam * .4)[..., None], h - seam * .05, 9, .24 + n * .16 + seam * .3, 1 - seam * .4)

def solar(name, cell, hi, bus, metalc):
    c = np.zeros((N, N, 3)); h = np.zeros((N, N)); ro = np.full((N, N), .36); n = 8; w = N // n
    r = np.random.default_rng(5); me = np.full((N, N), .35)
    for j in range(n):
        for i in range(n):
            t = r.random(); g = np.linspace(0, 1, w)[None, :, None] * .35 + t * .65
            c[j * w:j * w + w, i * w:i * w + w] = cell + (hi - cell) * g
    yy, xx = np.mgrid[0:N, 0:N]; X, Y = xx % w, yy % w
    cut = (np.minimum(X, w - 1 - X) + np.minimum(Y, w - 1 - Y)) < 12       # coins coupés des cellules
    gap = (np.minimum(X, w - 1 - X) < 3) | (np.minimum(Y, w - 1 - Y) < 3)
    fine = (Y % 8 == 0); bb = (np.abs(X - w / 3) < 1.6) | (np.abs(X - 2 * w / 3) < 1.6)
    c[fine] = c[fine] * .75 + bus * .25; c[bb] = bus * .85; ro[bb] = .4; me[bb] = .9
    c[gap | cut] = metalc; ro[gap | cut] = .5; h[~(gap | cut)] = 1; h[bb] = 1.2
    save(name, c, gaussian_filter(h, 1, mode="wrap"), 1.2, ro, me)

def radiator():
    yy, xx = np.mgrid[0:N, 0:N]; X = xx % 64; t = np.exp(-((X - 32) / 9.) ** 2); g = ((yy % 512) < 5) | (X < 2)
    n = noise(2, 41)
    save('radiator', np.array([.78, .8, .82]) * (0.92 + (n - .5) * .22 - g * .5)[..., None] * (1 - .12 * (1 - t))[..., None], t * .5 - g * .3, 5, .42 + n * .15, .25)

def metal(name, c, ro, seed):
    n, b, f = noise(2, seed), noise(1.2, seed + 1, aniso=(1, .06)), noise(.8, seed + 2)
    save(name, np.array(c) * (0.9 + (n - .5) * .3 + (b - .5) * .16)[..., None], b * .1 + f * .06, 2, ro + (n - .5) * .3 + (b - .5) * .12, .95, size=512)

def hazard():
    yy, xx = np.mgrid[0:N, 0:N]; s = ((xx + yy) % 256) < 128; n, w = noise(2, 51), noise(1.3, 52)
    c = np.where(s[..., None], [.86, .52, .06], [.035, .035, .04]) * (0.9 + (n - .5) * .3)[..., None]
    ch = np.clip((w - .72) * 9, 0, 1)[..., None]; c = c * (1 - ch) + np.array([.42, .42, .43]) * ch
    save('hazard', c, 1 - ch[..., 0] * .3, 2, .5 + (n - .5) * .2, .1 + ch[..., 0] * .7, size=512)

def rock(name, a, b, seed, ro=.95, me=0.):
    n1, n2, n3 = noise(2.6, seed), noise(1.7, seed + 1, lo=6), noise(1.0, seed + 2, lo=30); h = np.zeros((N, N)); r = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:N, 0:N]
    for _ in range(170):
        R = 5 + 60 * r.random() ** 5; x, y = r.random(2) * N
        dx, dy = np.abs(xx - x), np.abs(yy - y); d = np.hypot(np.minimum(dx, N - dx), np.minimum(dy, N - dy)) / R
        h += np.where(d < 1, (d * d - 1) * .35, .22 * np.exp(-((d - 1) * 4) ** 2)) * (R / 40)
    H = n1 * 1.2 + n2 * .9 + n3 * .35 + h; m = np.clip((n2 - .35) * 2 + h * .4, 0, 1)[..., None]
    save(name, (np.array(a) * (1 - m) + np.array(b) * m) * (0.75 + n3 * .5)[..., None], H, 7, ro + (n2 - .5) * .15, me * np.clip(1.6 * n2, 0, 1), np.clip(1 + h * .6, .4, 1))

T = {
 'hull': lambda: panels('hull', np.array([.72, .735, .755]), .05, .25, .46, 11, tint=np.array([.50, .52, .56])),
 'dark': lambda: panels('dark', np.array([.115, .125, .145]), .12, .55, .5, 23, tint=np.array([.2, .21, .23])),
 'white': lambda: panels('white', np.array([.79, .80, .81]), .018, 0., .4, 37, mn=300),
 'gold': gold,
 'solar': lambda: solar('solar', np.array([.018, .036, .115]), np.array([.045, .095, .26]), np.array([.62, .66, .72]), np.array([.17, .19, .23])),
 'solarb': lambda: solar('solarb', np.array([.075, .034, .016]), np.array([.2, .09, .035]), np.array([.72, .45, .25]), np.array([.2, .14, .09])),
 'radiator': radiator,
 'metal': lambda: metal('metal', [.55, .56, .58], .4, 61),
 'copper': lambda: metal('copper', [.78, .36, .17], .32, 71),
 'hazard': hazard,
 'rock': lambda: rock('rock', [.13, .115, .10], [.27, .235, .20], 81),
 'ice': lambda: rock('ice', [.33, .42, .5], [.75, .83, .9], 91, ro=.42),
 'iron': lambda: rock('iron', [.15, .12, .1], [.42, .35, .28], 101, ro=.58, me=.8),
 'moon': lambda: rock('moon', [.21, .21, .215], [.43, .425, .42], 131),
 'earth': lambda: rock('earth', [.17, .10, .07], [.36, .19, .12], 111),
 'pad': lambda: panels('pad', np.array([.33, .33, .335]), .05, 0., .86, 121, mn=200),
}
for k in (sys.argv[1:] or T): T[k]()
