# Authors every Mi Quang item prop from code inside Blender and exports GLB packs.
#
#   "$BLENDER" --background --factory-startup --python-exit-code 1 \
#     --python tools/miquang-claude-props-build.py -- --out public/assets/miquang/claude --tmp <scratch dir>
#
# No external geometry or image enters this file. Textures are painted with numpy;
# label text is rasterised from Blender's bundled Inter font (SIL OFL).
# Units are metres, Blender +Z up, item origin at its foot, item front towards -Y
# (glTF +Z after export). Each item gets lod0 (quality high/medium) and lod1 (low).
import bpy, bmesh, blf, imbuf
import hashlib, json, math, os, random, sys
from math import cos, sin, pi, tau, sqrt
import numpy as np
from mathutils import Matrix, Vector, noise as mnoise

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.abspath(arg('--out', os.path.join(ROOT, 'public/assets/miquang/claude')))
TMP = os.path.abspath(arg('--tmp', '/tmp/miquang-claude-props'))
ONLY = arg('--only')
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)

# ---------------------------------------------------------------- texture maths
def rng(seed): return np.random.default_rng(seed)
def smooth(t): return t * t * (3 - 2 * t)
def clamp01(a): return np.clip(a, 0, 1)
def sstep(a, b, x): return smooth(clamp01((x - a) / (b - a + 1e-9)))
def vnoise(h, w, cy, cx, seed):
    g = rng(seed).random((cy + 2, cx + 2))
    v, u = np.mgrid[0:h, 0:w].astype(float)
    u = u / w * cx; v = v / h * cy
    iu = u.astype(int); iv = v.astype(int)
    fu = smooth(u - iu); fv = smooth(v - iv)
    return (g[iv, iu] * (1 - fu) + g[iv, iu + 1] * fu) * (1 - fv) + (g[iv + 1, iu] * (1 - fu) + g[iv + 1, iu + 1] * fu) * fv
def fbm(h, w, cy, cx, seed, oct=4, gain=.5):
    out = np.zeros((h, w)); a = 1.0; total = 0.0
    for i in range(oct):
        out += a * vnoise(h, w, max(1, int(cy)), max(1, int(cx)), seed + i * 37)
        total += a; a *= gain; cy *= 2; cx *= 2
    return out / total
def grids(w, h):
    v, u = np.mgrid[0:h, 0:w].astype(float)
    return (u + .5) / w, (v + .5) / h
def col(h):
    return np.array([(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255])
def fill(w, h, c): return np.ones((h, w, 3)) * col(c)
def mix(c, other, m):
    m = np.asarray(m)
    other = col(other) if isinstance(other, int) else other
    return c * (1 - m[..., None]) + other * m[..., None]
def bands(x, stops):
    xs = [s[0] for s in stops]
    return np.stack([np.interp(x, xs, [col(s[1])[k] for s in stops]) for k in range(3)], -1)
def out(c, h=None, r=.6, m=0., ns=1.0):
    H, W = c.shape[:2]
    return dict(c=clamp01(c), h=np.zeros((H, W)) if h is None else h,
                r=(np.ones((H, W)) * r) if np.isscalar(r) else r,
                m=(np.ones((H, W)) * m) if np.isscalar(m) else m, ns=ns)
def speckle(w, h, n, seed, rmin, rmax, aspect=1.0):
    """Mask of n soft ellipses, returned with a per-pixel random id."""
    R = rng(seed); mask = np.zeros((h, w))
    for _ in range(n):
        cx, cy = R.random() * w, R.random() * h
        r = rmin + R.random() * (rmax - rmin); a = R.random() * pi
        rad = int(r * max(aspect, 1)) + 2
        x0, x1, y0, y1 = max(0, int(cx) - rad), min(w, int(cx) + rad + 1), max(0, int(cy) - rad), min(h, int(cy) + rad + 1)
        if x1 <= x0 or y1 <= y0: continue
        yy, xx = np.mgrid[y0:y1, x0:x1].astype(float)
        dx, dy = xx - cx, yy - cy
        px = (dx * cos(a) + dy * sin(a)) / aspect; py = -dx * sin(a) + dy * cos(a)
        mask[y0:y1, x0:x1] = np.maximum(mask[y0:y1, x0:x1], sstep(1.0, .55, np.sqrt(px * px + py * py) / r))
    return mask

_font = blf.load(os.path.join(bpy.utils.system_resource('DATAFILES'), 'fonts', 'Inter.woff2'))
def _text_line(w, h, line):
    text, size, cx, cy = line
    ib = imbuf.new((w, h))
    with blf.bind_imbuf(_font, ib):
        blf.color(_font, 1, 1, 1, 1)
        blf.size(_font, size)
        tw, th = blf.dimensions(_font, text)
        blf.position(_font, cx * w - tw / 2, cy * h - th / 2, 0)
        blf.draw_buffer(_font, text)
    p = os.path.join(TMP, '_text.png')
    imbuf.write(ib, filepath=p)
    im = bpy.data.images.load(p, check_existing=False)
    a = np.empty(w * h * 4, dtype=np.float32); im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[..., 0].astype(float)
def text_cov(w, h, lines, margin=4):
    """lines: (text, pixel size, cx 0-1, cy 0-1). Returns a coverage array, row 0 at the bottom.
    Raises if a line is clipped by the tile edge or touches another line."""
    covs, boxes = [], []
    for line in lines:
        cov = _text_line(w, h, line)
        ys, xs = np.where(cov > .2)
        if not len(xs): raise RuntimeError(f'text not drawn: {line[0]}')
        box = (xs.min(), xs.max(), ys.min(), ys.max())
        if box[0] < margin or box[1] >= w - margin or box[2] < margin or box[3] >= h - margin:
            raise RuntimeError(f'text clipped by tile edge: {line[0]} {box} in {w}x{h}')
        for other, b in zip(lines, boxes):
            if not (box[1] + margin < b[0] or b[1] + margin < box[0] or box[3] + margin < b[2] or b[3] + margin < box[2]):
                raise RuntimeError(f'text overlaps: {line[0]} / {other[0]}')
        covs.append(cov); boxes.append(box)
    return np.maximum.reduce(covs)

# ---------------------------------------------------------------- painters
def p_solid(c, r=.6, m=0., amp=.06, cells=10, hamp=.25, seed=1, ns=1.0):
    def f(w, h):
        n = fbm(h, w, cells, cells, seed, 4)
        return out(fill(w, h, c) * (1 - amp + 2 * amp * n)[..., None], h=n * hamp, r=clamp01(r + (n - .5) * .12), m=m, ns=ns)
    return f
def p_noodle(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 40, 3, 11, 3); m = fbm(h, w, 6, 6, 12, 3)
    c = bands(n, [(0, 0xc9902a), (.45, 0xe7b23f), (1, 0xf5d07a)])
    c = mix(c, 0xb97d22, sstep(.62, .85, m) * .35)
    edge = sstep(.42, .5, np.abs(u - .5))
    c = mix(c, 0xfae2a2, edge * .5)
    return out(c, h=n * .25 - edge * .4, r=.34 + .12 * m)
def p_broth(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 6, 6, 21, 4)
    c = bands(n, [(0, 0xa8591a), (.5, 0xcc7a22), (1, 0xe6a23a)])
    oil = speckle(w, h, 70, 22, 2.5, 11)
    c = mix(c, 0xd9481a, oil * .55)
    rim = sstep(.25, .5, np.hypot(u - .5, v - .5)); c = mix(c, 0x7a3d14, rim * .3)
    return out(c, h=oil * .35, r=.14 + .1 * (1 - oil) * n, ns=.6)
def p_pork(w, h):
    u, v = grids(w, h)
    warp = (fbm(h, w, 5, 9, 31, 3) - .5) * .09
    x = v + warp
    fine = fbm(h, w, 60, 12, 33, 3)
    stops = [(0, 0xa84f45), (.14, 0xb65c50), (.2, 0xeed8c2), (.29, 0xefdcc8), (.35, 0xb5594d), (.5, 0xa6483f),
             (.56, 0xf0dcc6), (.63, 0xf3e3cf), (.69, 0xbe6455), (.8, 0xb1544a), (.85, 0xf2e2cf), (.96, 0xf6e9d7), (.985, 0xd6a877), (1, 0xbf8a58)]
    c = bands(x, stops) * (0.88 + .24 * fine)[..., None]
    fat = np.maximum(sstep(.17, .2, x) * sstep(.32, .29, x), sstep(.54, .56, x) * sstep(.66, .63, x))
    fat = np.maximum(fat, sstep(.83, .86, x))
    return out(c, h=fat * .55 + fine * .12, r=.42 - fat * .16 + fine * .1, ns=1.1)
def p_shrimp_body(w, h):
    u, v = grids(w, h)
    N = 7
    seg = np.abs(((v * N) % 1) - .5) * 2
    plate = sstep(.0, .14, 1 - seg)
    fine = fbm(h, w, 40, 40, 41, 3)
    c = bands(u, [(0, 0xf6c3a0), (.35, 0xf0946a), (.8, 0xe2592f), (1, 0xb73b1e)])
    c = c * (.9 + .2 * fine)[..., None]
    c = mix(c, 0x8a2a14, (1 - plate) * .6)
    return out(c, h=plate * .9 + fine * .08, r=.3 + fine * .1, ns=1.6)
def p_shrimp_head(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 8, 8, 43, 4)
    c = bands(u + (n - .5) * .3, [(0, 0xf1b48d), (.5, 0xe86f3e), (1, 0xbd3c1e)])
    return out(c, h=n * .4, r=.3)
def p_fan(w, h):
    u, v = grids(w, h)
    rib = (np.sin(u * 22) * .5 + .5)
    c = bands(v, [(0, 0xe9814f), (.55, 0xd2502a), (.85, 0x9c2c18), (1, 0x5c1a12)])
    return out(c * (.85 + .25 * rib)[..., None], h=rib * .4, r=.36)
def p_leaf(seed, low, mid, high):
    def f(w, h):
        u, v = grids(w, h)
        d = np.abs(u - .5) * 2
        n = fbm(h, w, 8, 8, seed, 4)
        vein_side = np.abs(((v + d * .22) * 9) % 1 - .5) * 2
        vein = sstep(.12, .02, vein_side) * sstep(1.0, .75, d)
        mid_rib = sstep(.05, .012, d)
        c = bands(n, [(0, low), (.5, mid), (1, high)])
        c = mix(c, 0xb6d786, np.maximum(vein * .35, mid_rib * .75))
        c = mix(c, 0x24461d, sstep(.82, 1, d) * .35)
        return out(c, h=-mid_rib * .5 + vein * .35 + n * .2, r=.42 + .1 * n, ns=1.1)
    return f
def p_banana(w, h):
    u, v = grids(w, h)
    d = np.abs(u - .5) * 2
    n = fbm(h, w, 6, 80, 51, 3)
    lines = np.sin(u * 150) * .5 + .5
    c = bands(n, [(0, 0x2d6426), (.6, 0x467f33), (1, 0x6d9a45)])
    c = c * (.86 + .22 * lines)[..., None]
    c = mix(c, 0xa6c26a, sstep(.035, .012, d))
    return out(c, h=lines * .22, r=.42, ns=.8)
def p_stem(c1, c2, seed=61):
    def f(w, h):
        u, v = grids(w, h)
        n = fbm(h, w, 4, 20, seed, 3)
        return out(mix(fill(w, h, c1), c2, n), h=n * .2, r=.55)
    return f
def p_kernel(w, h):
    n = fbm(h, w, 12, 12, 71, 4); l = fbm(h, w, 30, 4, 72, 3)
    c = bands(n, [(0, 0x6e2f1c), (.5, 0x96492a), (1, 0xbb6f42)]) * (.9 + .2 * l)[..., None]
    return out(c, h=l * .22, r=.38 + n * .16)
def p_shell(w, h):
    n = fbm(h, w, 16, 16, 73, 3)
    net = 1 - np.abs(fbm(h, w, 14, 14, 74, 2) * 2 - 1) * 6
    net = sstep(.2, .85, net)
    c = bands(n, [(0, 0xa9834f), (.5, 0xc8a56c), (1, 0xdcc08a)])
    c = mix(c, 0x7e5f37, net * .55)
    return out(c, h=-net * .7 + n * .15, r=.8, ns=1.6)
def p_news(w, h):
    u, v = grids(w, h)
    c = fill(w, h, 0xd9d1bd) * (.92 + .1 * fbm(h, w, 7, 7, 81, 3))[..., None]
    col_u = (u * 4) % 1
    line = sstep(.45, .1, np.abs((v * 42) % 1 - .5) * 2) * sstep(.04, .08, col_u) * sstep(.96, .92, col_u)
    words = sstep(.33, .45, vnoise(h, w, 42, 200, 82))
    c = mix(c, 0x4a4843, line * words * .75)
    c = mix(c, 0x2e2c2a, sstep(.82, .84, v) * sstep(.95, .93, v) * .7 * sstep(.25, .4, vnoise(h, w, 2, 26, 83)))
    n = fbm(h, w, 10, 10, 84, 4)
    return out(c, h=n * .5, r=.86)
def p_kraft(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 40, 8, 85, 3)
    c = bands(n, [(0, 0x8e6a42), (.5, 0xa98258), (1, 0xbf9a70)])
    band = sstep(.3, .315, v) * sstep(.42, .405, v)
    c = mix(c, 0x9e2e22, band * .85)
    return out(c, h=fbm(h, w, 9, 9, 86, 4) * .6, r=.88)
def p_cracker(w, h):
    n = fbm(h, w, 10, 10, 91, 4); bub = speckle(w, h, 150, 92, 4, 15 * w / 512)
    c = bands(n, [(0, 0xc8a15e), (.55, 0xe0c388), (1, 0xf0dcae)])
    char = speckle(w, h, 90, 93, 2, 9 * w / 512) * sstep(.25, .6, n)
    c = mix(c, 0x7a4a1e, np.maximum(char, bub * .25) * .75)
    black = speckle(w, h, int(520 * (w / 512) ** 2), 94, 2.4 * w / 512, 3.6 * w / 512, aspect=1.8)
    white = speckle(w, h, int(260 * (w / 512) ** 2), 95, 2.4 * w / 512, 3.6 * w / 512, aspect=1.8)
    c = mix(c, 0x1d1712, black * .96); c = mix(c, 0xf4ecd6, white * .92)
    return out(c, h=bub * .9 + (black + white) * .6 + n * .2, r=.62, ns=1.4)
PLEATS = 12
def p_bun(w, h):
    u, v = grids(w, h)
    cr = np.abs(np.cos(PLEATS * tau * u * .5))
    amp = sstep(.26, .62, v)
    crease = sstep(.2, .015, cr) * amp
    n = fbm(h, w, 9, 18, 96, 3)
    c = fill(w, h, 0xf7f2e7) * (.97 + .05 * n)[..., None]
    c = mix(c, 0x8f7f62, crease * .95)
    c = mix(c, 0xe6dcc5, sstep(.12, 0, v) * .6)
    return out(c, h=(1 - crease) * .5 * amp + n * .12, r=.68, ns=1.4)
def p_bowl(motif=0x24509e, seed=101, flower=6):
    def f(w, h):
        u, v = grids(w, h)
        n = fbm(h, w, 7, 7, seed, 3)
        c = fill(w, h, 0xefebe0) * (.97 + .05 * n)[..., None]
        band = lambda a, b: sstep(a - .006, a + .006, v) * sstep(b + .006, b - .006, v)
        ink = np.maximum.reduce([band(.455, .475), band(.495, .53), band(.14, .155), band(.8, .812)])
        # brushed repeated flower sprays between the two outer lines
        cu = (u * flower) % 1 - .5; cv = (v - .31) / .13
        r = np.hypot(cu * 1.7, cv); ang = np.arctan2(cv, cu * 1.7)
        petals = sstep(.72, .62, r / (.72 + .2 * np.cos(ang * 5))) * sstep(.16, .24, r)
        vine = sstep(.03, .012, np.abs(cv - .55 * np.sin(u * flower * tau))) * sstep(.25, .35, np.abs(cu))
        ink = np.maximum.reduce([ink, petals * .9, vine * .8])
        brush = .72 + .28 * fbm(h, w, 40, 40, seed + 4, 2)
        c = mix(c, motif, ink * brush)
        return out(c, h=n * .05, r=.2 + n * .08, ns=.4)
    return f
def p_plate(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 6, 6, 111, 3)
    c = fill(w, h, 0xeeeade) * (.97 + .05 * n)[..., None]
    ink = np.maximum(sstep(.47, .49, v) * sstep(.53, .51, v), sstep(.62, .63, v) * sstep(.645, .635, v))
    c = mix(c, 0x24509e, ink)
    return out(c, r=.2 + n * .06, ns=.3)
def p_amber(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 5, 5, 121, 3)
    c = bands(v + (n - .5) * .1, [(0, 0x3a1606), (.7, 0x5e2708), (.82, 0x8a4310), (1, 0x7a3a10)])
    return out(c, h=n * .05, r=.14)
def p_fishlabel(w, h):
    u, v = grids(w, h)
    c = fill(w, h, 0xe9dfbf)
    c = mix(c, 0xb0261c, sstep(.84, .86, v)); c = mix(c, 0xb0261c, sstep(.16, .14, v))
    t = text_cov(w, h, [('NƯỚC', int(h * .18), .5, .72), ('MẮM', int(h * .18), .5, .47), ('cá cơm', int(h * .08), .5, .26)])
    c = mix(c, 0x7a1810, t)
    return out(c, r=.55)
def p_jar_powder(hexc, seed):
    def f(w, h):
        n = fbm(h, w, 24, 24, seed, 3)
        return out(fill(w, h, hexc) * (.88 + .24 * n)[..., None], h=n * .6, r=.92)
    return f
def p_sachet(c1, c2, text):
    def f(w, h):
        u, v = grids(w, h)
        c = fill(w, h, c1)
        c = mix(c, c2, sstep(.26, .24, v) + sstep(.74, .76, v))
        t = text_cov(w, h, [(text, int(h * .24), .5, .5)])
        c = mix(c, 0xfff4d8, t)
        return out(c, h=fbm(h, w, 8, 8, 131, 3) * .5, r=.34)
    return f
def p_twine(w, h):
    u, v = grids(w, h)
    s = np.sin((u * 2 + v * 24) * tau) * .5 + .5
    c = bands(s, [(0, 0x6f5532), (1, 0xc2a26e)])
    return out(c, h=s * .8, r=.9, ns=1.2)
def p_redstring(w, h):
    u, v = grids(w, h)
    s = np.sin((u * 2 + v * 24) * tau) * .5 + .5
    return out(bands(s, [(0, 0x7d1712), (1, 0xd63a2c)]), h=s * .7, r=.75)
def p_board(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 6, 40, 141, 4)
    return out(bands(n, [(0, 0x6f4a2a), (.5, 0x92673d), (1, 0xb18552)]), h=n * .4, r=.7)
def p_label_water(w, h):
    u, v = grids(w, h)
    wave = np.sin(u * tau * 5 + 1.1) * .018
    c = bands(v + wave, [(0, 0x0e4a8e), (.135, 0x1a74c4), (.145, 0xf2f7fa), (.865, 0xf2f7fa), (.875, 0x2a8ad0), (1, 0x0f55a0)])
    t = text_cov(w, h, [('NƯỚC', int(h * .19), .5, .695), ('UỐNG', int(h * .19), .5, .465), ('500 ml', int(h * .08), .5, .24),
                        ('NƯỚC UỐNG', int(h * .085), .2, .5), ('NƯỚC UỐNG', int(h * .085), .8, .5)])
    c = mix(c, 0x0f4d97, t)
    return out(c, h=fbm(h, w, 5, 12, 151, 2) * .1, r=.36, ns=.5)
def p_cap(w, h):
    u, v = grids(w, h)
    rib = np.sin(u * tau * 22) * .5 + .5
    c = bands(rib, [(0, 0x114a93), (1, 0x2a79cc)])
    return out(c, h=rib, r=.38, ns=1.0)
def p_note(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 7, 14, 161, 4)
    c = bands(n, [(0, 0x8fb4a1), (.5, 0xb2cdb9), (1, 0xd0e2cf)])
    # guilloche ribbons: a made-up currency look without copying a real banknote
    g = np.sin((u * 2.0 + .05 * np.sin(v * 40)) * 90) * np.sin((v + .04 * np.sin(u * 30)) * 70)
    c = mix(c, 0x3f7a66, sstep(.55, .95, g) * .45)
    frame = np.minimum.reduce([u, 1 - u, v * 2, (1 - v) * 2])
    c = mix(c, 0x24594b, sstep(.05, .03, frame) * sstep(.015, .03, frame) * .9)
    cx, cy = (u - .74) * 2, v - .5
    r = np.hypot(cx, cy); a = np.arctan2(cy, cx)
    emblem = sstep(.33, .31, r) * (np.cos(a * 12) * .5 + .5) * sstep(.08, .12, r)
    c = mix(c, 0x1f5a48, np.maximum(emblem * .85, sstep(.34, .33, r) * sstep(.31, .32, r)))
    t = text_cov(w, h, [('5.000', int(h * .38), .3, .58), ('CHILL NIGHT', int(h * .13), .3, .26), ('5', int(h * .22), .94, .84)])
    c = mix(c, 0x173f35, t)
    return out(c, h=n * .3, r=.78)
def p_coin(w, h):
    u, v = grids(w, h)
    r = np.hypot(u - .5, v - .5) * 2
    n = fbm(h, w, 10, 10, 171, 3)
    ring = sstep(.82, .84, r) * sstep(.95, .93, r)
    star = sstep(.5, .45, r * (1 + .28 * np.cos(np.arctan2(v - .5, u - .5) * 5)))
    c = fill(w, h, 0xb99a56) * (.85 + .25 * n)[..., None]
    c = mix(c, 0x8d6f33, np.maximum(ring, star) * .9)
    return out(c, h=ring + star * .7, r=.38, m=.45, ns=1.4)
def p_alu(w, h):
    u, v = grids(w, h)
    dents = speckle(w, h, 120, 181, 4, 16 * w / 512)
    n = fbm(h, w, 6, 30, 182, 4)
    c = fill(w, h, 0xbcc0c2) * (.84 + .28 * n)[..., None]
    soot = sstep(.34, .06, v + (fbm(h, w, 5, 18, 183, 3) - .5) * .25)
    c = mix(c, 0x241f1b, soot * .9)
    return out(c, h=-dents * .5 + n * .1, r=.46 + soot * .35 + (n - .5) * .16, m=.4 - soot * .3, ns=.9)
def p_lid(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 40, 4, 185, 3)
    c = fill(w, h, 0xc3c7c8) * (.85 + .26 * n)[..., None]
    c = mix(c, 0x6a665e, sstep(.05, 0, np.abs(v - .82)) * .4)
    return out(c, h=n * .08, r=.4 + (n - .5) * .14, m=.4, ns=.6)
def p_bark(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 6, 26, 191, 4)
    d = 1 - np.abs(fbm(h, w, 5, 14, 192, 3) * 2 - 1) * 5
    d = sstep(.35, .95, d)
    c = bands(n, [(0, 0x4a3524), (.5, 0x725338), (1, 0xa2805a)])
    c = mix(c, 0x2a1d13, d * .7)
    c = mix(c, 0x60704a, sstep(.66, .78, fbm(h, w, 8, 8, 193, 3)) * .28)
    return out(c, h=(1 - d) * .8 + n * .3, r=.92, ns=2.0)
def p_endgrain(w, h):
    u, v = grids(w, h)
    x, y = u - .5, v - .5
    n = fbm(h, w, 7, 7, 195, 3)
    r = np.hypot(x, y) * 2 + (n - .5) * .22
    a = np.arctan2(y, x)
    rings = np.sin(r * 44) * .5 + .5
    c = bands(rings, [(0, 0x9a7144), (1, 0xd1ab78)])
    crack = sstep(.06, .012, np.abs(np.sin(a * 2.5 + 1.1))) * sstep(.1, .3, r)
    c = mix(c, 0x3c2819, crack * .8)
    return out(c, h=rings * .3 - crack, r=.86, ns=1.6)
def p_split(w, h):
    n = fbm(h, w, 6, 60, 197, 4)
    c = bands(n, [(0, 0x9a7145), (.5, 0xbf9662), (1, 0xdcbb8a)])
    return out(c, h=n * .9, r=.84, ns=1.8)
def p_rope(w, h):
    u, v = grids(w, h)
    s = np.sin((u * 2 + v * 30) * tau) * .5 + .5
    return out(bands(s, [(0, 0x5a4a2c), (1, 0xb09d6e)]), h=s, r=.92, ns=1.4)
def p_charcoal(w, h):
    n = fbm(h, w, 14, 14, 201, 5)
    d = 1 - np.abs(fbm(h, w, 10, 34, 202, 3) * 2 - 1) * 5
    d = sstep(.4, .95, d)
    c = bands(n, [(0, 0x24211e), (.5, 0x3d3935), (1, 0x68635c)])
    c = mix(c, 0x12100e, d * .75)
    ash = sstep(.7, .82, fbm(h, w, 12, 12, 203, 3))
    c = mix(c, 0x8a857c, ash * .45)
    return out(c, h=(1 - d) * .8 + n * .5, r=.6 - d * .2, ns=2.2)
def p_clay(w, h, mouth=False):
    u, v = grids(w, h)
    n = fbm(h, w, 7, 7, 211, 5); m = fbm(h, w, 22, 22, 212, 3)
    c = bands(n, [(0, 0xa24c2a), (.5, 0xc4663c), (1, 0xdc8c5c)]) * (.9 + .16 * m)[..., None]
    grit = speckle(w, h, int(1500 * (w / 512) ** 2), 214, .8 * w / 512, 1.8 * w / 512)
    c = mix(c, 0x6a3519, grit * .4)
    wob = fbm(h, w, 7, 7, 215, 4) - .5
    c = mix(c, 0x2a211c, sstep(.74, 1.02, v + wob * .22) * .82)
    c = mix(c, 0x4f2c1a, sstep(.16, .02, v) * .4)
    if mouth:   # distance to the arched opening; zero by the sector edges so both tiles join
        half = 1 / 6   # the mouth spans 60 of the 180 degrees in this tile
        top = .48 + .18 * (1 - np.clip((u - .5) / half, -1, 1) ** 2)
        dx = np.maximum(np.abs(u - .5) - half, 0) * 1.67; dy = np.maximum(np.maximum(v - top, .14 - v), 0)
        d = np.sqrt(dx * dx + dy * dy)
        c = mix(c, 0x241c18, sstep(.2, .012, d + wob * .12) * .86)
    return out(c, h=n * .55 + grit * .22, r=.9, ns=1.2)
def p_clay_mouth(w, h): return p_clay(w, h, mouth=True)
def p_grate(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 14, 14, 223, 4)
    x, y = (u - .5) * 2, (v - .5) * 2
    r = np.hypot(x, y)
    holes = sstep(.55, .3, np.hypot(((u * 9) % 1) - .5, ((v * 9) % 1) - .5) * 2) * sstep(.95, .86, r)
    c = bands(n, [(0, 0x3a2c22), (1, 0x5c4a3c)])
    c = mix(c, 0x0b0908, holes)
    return out(c, h=-holes + n * .2, r=.9, ns=1.8)
def p_ash(w, h):
    n = fbm(h, w, 18, 18, 225, 5)
    c = bands(n, [(0, 0x6f6a63), (.5, 0xa39e95), (1, 0xcbc6bc)])
    return out(c, h=n, r=.95, ns=1.6)
def p_lighter(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 4, 4, 231, 3)
    c = bands(np.abs(u - .5) * 2, [(0, 0xe8362c), (.55, 0xc8241f), (1, 0x8a1612)]) * (.96 + .08 * n)[..., None]
    level = sstep(.003, 0, np.abs(v - .55)) * .5
    c = mix(c, 0xf7b7a9, level)
    return out(c, r=.2 + n * .05, ns=.2)
def p_steel(w, h):
    n = fbm(h, w, 3, 40, 233, 3)
    return out(fill(w, h, 0xc9cdcf) * (.8 + .36 * n)[..., None], h=n * .2, r=.36, m=.45, ns=.5)
def p_matchlabel(w, h):
    u, v = grids(w, h)
    c = fill(w, h, 0xd23a1e)
    c = mix(c, 0xf1dca4, sstep(.04, .03, np.minimum.reduce([u, 1 - u, v, 1 - v])) * .95)
    x, y = (u - .22) * (w / h), v - .5
    flame = sstep(.0, .03, .3 * (1 - np.clip((y + .3) / .62, 0, 1)) ** .6 * np.clip((y + .3) * 4, 0, 1) - np.abs(x))
    c = mix(c, 0xf7c64a, flame)
    t = text_cov(w, h, [('DIÊM', int(h * .4), .64, .5)])
    c = mix(c, 0xfff2d0, t)
    return out(c, r=.75)
def p_striker(w, h):
    n = fbm(h, w, 40, 40, 235, 3)
    return out(bands(n, [(0, 0x241a14), (1, 0x5a4333)]), h=n, r=.95, ns=2.0)
def p_match(w, h):
    u, v = grids(w, h)
    c = bands(v, [(0, 0xd7b583), (.84, 0xdcbb8b), (.86, 0xb5241b), (1, 0x8d1a14)])
    return out(c, r=.7)
def p_lacquer(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 8, 60, 241, 5); g = fbm(h, w, 40, 200, 242, 2)
    c = bands(n, [(0, 0x331108), (.5, 0x54190e), (1, 0x7a2a16)]) * (.9 + .2 * g)[..., None]
    wear = sstep(.72, .82, fbm(h, w, 18, 18, 243, 3))
    c = mix(c, 0x9a5a34, wear * .3)
    return out(c, h=g * .2 + n * .1, r=.3 + wear * .25, ns=.7)
def p_turned(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 60, 6, 245, 4)
    c = bands(n, [(0, 0x331108), (.5, 0x54190e), (1, 0x7a2a16)])
    gold = np.maximum.reduce([sstep(.012, .004, np.abs(v - x)) for x in (.06, .1, .88, .92, .955)])
    c = mix(c, 0xd9b45e, gold * .9)
    return out(c, h=n * .15, r=.32 - gold * .08, m=gold * .45, ns=.6)
def p_carved(w, h):
    u, v = grids(w, h)
    # repeated medallion-and-scroll relief; abstract, not any sacred inscription
    cu = (u * 7) % 1 - .5; cy = (v - .5) * (7 * h / w)
    r = np.hypot(cu, cy); a = np.arctan2(cy, cu)
    petal = sstep(.42, .38, r / (.8 + .2 * np.cos(a * 8)))
    inner = sstep(.17, .13, r)
    ring = sstep(.3, .27, r) * sstep(.22, .25, r)
    scroll = sstep(.09, .03, np.abs(np.sin((u * 7 + .25) * tau) * .32 - (v - .5))) * (1 - petal)
    rel = np.clip(petal * .55 + ring * .7 + inner + scroll * .75, 0, 1)
    frame = sstep(.1, .06, np.minimum(v, 1 - v))
    rel = np.maximum(rel, frame)
    n = fbm(h, w, 10, 30, 247, 3)
    c = bands(n, [(0, 0x3a0f09), (1, 0x65190f)])
    c = mix(c, 0xd2aa52, sstep(.3, .7, rel) * (.8 + .3 * n))
    return out(c, h=rel, r=.36, m=sstep(.3, .7, rel) * .45, ns=2.0)
def p_cloth(w, h):
    u, v = grids(w, h)
    weave = (np.sin(u * w * .9) * np.sin(v * h * .9)) * .5 + .5
    n = fbm(h, w, 8, 8, 251, 3)
    c = bands(n, [(0, 0x7f130f), (.5, 0xa81d17), (1, 0xbf2a20)]) * (.9 + .14 * weave)[..., None]
    b = np.maximum(sstep(.17, .16, v) * sstep(.05, .06, v), np.maximum(sstep(.035, .03, u), sstep(.965, .97, u)))
    c = mix(c, 0xd2a43f, b)
    cu = (u * 6) % 1 - .5; cy = (v - .4) * (6 * h / w)
    r = np.hypot(cu, cy); a = np.arctan2(cy, cu)
    mo = sstep(.31, .28, r / (.75 + .25 * np.cos(a * 6))) * sstep(.13, .16, r)
    c = mix(c, 0xd2a43f, mo * .9)
    fringe = sstep(.05, .04, v) * (np.sin(u * 120) * .5 + .5)
    c = mix(c, 0xd2a43f, fringe)
    return out(c, h=weave * .25 + n * .2, r=.82, ns=.7)
def p_brass(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 40, 6, 261, 4)
    tarn = sstep(.5, .75, fbm(h, w, 8, 8, 262, 4))
    c = fill(w, h, 0xd4ab58) * (.84 + .3 * n)[..., None]
    c = mix(c, 0x53381a, tarn * .55)
    return out(c, h=n * .15, r=.34 + tarn * .28, m=.5, ns=.6)
def p_stick(w, h):
    u, v = grids(w, h)
    c = bands(v, [(0, 0xaa2438), (.42, 0xb52a3b), (.44, 0x6b4733), (.965, 0x63402e), (.975, 0xff9b2e), (1, 0xffd17a)])
    n = fbm(h, w, 40, 3, 263, 2)
    return out(c * (.9 + .2 * n)[..., None], r=.85)
def p_candle(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 12, 6, 265, 3)
    drip = sstep(.5, .9, fbm(h, w, 3, 22, 266, 3) + (v - .6))
    c = bands(n, [(0, 0x94160f), (1, 0xc62d20)])
    c = mix(c, 0xdc4a30, drip * .7)
    return out(c, h=drip + n * .1, r=.34, ns=1.4)
def p_petal(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 5, 30, 271, 3)
    c = bands(v + (n - .5) * .15, [(0, 0xe9a01a), (.25, 0xf3af1c), (.7, 0xfbcb30), (1, 0xffe16a)])
    c = c * (.86 + .2 * (np.sin(u * 30) * .5 + .5))[..., None]
    return out(c, h=np.sin(u * 30) * .3, r=.62, ns=.8)
def p_center(w, h):
    n = fbm(h, w, 30, 30, 273, 3)
    return out(bands(n, [(0, 0xe9a722), (1, 0xffd65a)]), h=n, r=.75, ns=1.8)
def p_tray(w, h):
    u, v = grids(w, h)
    n = fbm(h, w, 12, 40, 281, 4)
    c = bands(n, [(0, 0x7a1a12), (.5, 0xa02318), (1, 0xbc3322)])
    gold = np.maximum.reduce([sstep(.012, .004, np.abs(v - x)) for x in (.34, .39, .68, .72)])
    fill_rim = sstep(.86, .88, v)
    c = mix(c, 0xdcb65e, np.maximum(gold, fill_rim))
    wave = sstep(.02, .008, np.abs(((v - .53) * 9 - .5 * np.sin(u * tau * 14)))) * sstep(.42, .45, v) * sstep(.64, .61, v)
    c = mix(c, 0xdcb65e, wave * .9)
    m = np.maximum(gold, np.maximum(fill_rim, wave))
    return out(c, h=m * .3 + n * .1, r=.32 - m * .05, m=m * .45, ns=.6)
def p_tray_floor(w, h):
    u, v = grids(w, h)
    x, y = (u - .5) * 2, (v - .5) * 2
    r = np.hypot(x, y); a = np.arctan2(y, x)
    n = fbm(h, w, 8, 28, 287, 4)
    c = bands(n, [(0, 0x7a1a12), (.5, 0xa02318), (1, 0xbc3322)])
    rings = np.maximum.reduce([sstep(.012, .004, np.abs(r - x0)) for x0 in (.34, .88, .94)])
    petal = sstep(.3, .27, r / (.75 + .25 * np.cos(a * 8))) * sstep(.14, .17, r)
    core = sstep(.1, .08, r)
    band = sstep(.018, .006, np.abs(r - .62 - .04 * np.sin(a * 16)))
    m = np.maximum.reduce([rings, petal, core, band])
    c = mix(c, 0xdcb65e, m)
    return out(c, h=m * .3 + n * .1, r=.32 - m * .05, m=m * .45, ns=.6)
def p_paperpad(w, h):
    n = fbm(h, w, 6, 6, 283, 3)
    return out(fill(w, h, 0xe9dcc0) * (.95 + .08 * n)[..., None], h=n * .4, r=.85)
def p_lump(w, h):
    n = fbm(h, w, 16, 16, 285, 3)
    return out(bands(n, [(0, 0xd8d3c6), (1, 0xf6f2e8)]), h=n * .6, r=.9, ns=1.2)

# ---------------------------------------------------------------- atlas
class Atlas:
    def __init__(self, name, size, tiles, normal_div=2):
        self.name, self.size, self.tiles, self.normal_div = name, size, tiles, normal_div
        self.rect = {}
        # smallest atlas that still holds every tile at its authored size
        for candidate in (1024, 1280, 1536, 1792, 2048):
            if candidate > size: continue
            self.size = candidate
            try:
                self._layout()
                print(f'[props] atlas {name}: {candidate}px, tile fill {sum(w * h for w, h, _ in tiles.values()) / candidate ** 2:.0%}')
                return
            except RuntimeError:
                continue
        raise RuntimeError(f'atlas {name} does not fit in {size}')
    def _layout(self):
        pad = max(4, self.size // 256)
        x = y = pad; shelf = 0
        order = sorted(self.tiles.items(), key=lambda kv: (-kv[1][1], -kv[1][0]))
        self.place = {}
        for name, (w, h, fn) in order:
            if x + w + pad > self.size:
                x = pad; y += shelf + 2 * pad; shelf = 0
            if y + h + pad > self.size:
                raise RuntimeError(f'atlas {self.name} overflow at {name}')
            self.place[name] = (x, y, w, h)
            self.rect[name] = (x / self.size, y / self.size, (x + w) / self.size, (y + h) / self.size)
            x += w + 2 * pad; shelf = max(shelf, h)
        self.pad = pad
    def uv(self, tile, u, v):
        u0, v0, u1, v1 = self.rect[tile]
        u = min(1.0, max(0.0, u)); v = min(1.0, max(0.0, v))
        return (u0 + (u1 - u0) * u, v0 + (v1 - v0) * v)
    def paint(self):
        S = self.size; pad = self.pad
        color = np.zeros((S, S, 3)); rough = np.ones((S, S)) * .8; metal = np.zeros((S, S))
        normal = np.zeros((S, S, 3)); normal[..., 2] = 1
        for name, (x, y, w, h) in self.place.items():
            t = self.tiles[name][2](w, h)
            hm = t['h'] * t['ns'] * max(1.0, w / 128) ** .35
            dx = np.gradient(hm, axis=1) * 3.0; dy = np.gradient(hm, axis=0) * 3.0
            n = np.dstack([-dx, -dy, np.ones_like(dx)])
            n /= np.linalg.norm(n, axis=2, keepdims=True)
            def blit(dst, src):
                src = np.pad(src, [(pad, pad), (pad, pad)] + [(0, 0)] * (src.ndim - 2), mode='edge')
                dst[y - pad:y + h + pad, x - pad:x + w + pad] = src
            blit(color, t['c']); blit(rough, t['r']); blit(metal, t['m']); blit(normal, n)
        return color, normal, rough, metal

def down(a, k):
    if k == 1: return a
    h, w = a.shape[:2]
    a = a[:h // k * k, :w // k * k]
    return a.reshape((h // k, k, w // k, k) + a.shape[2:]).mean(axis=(1, 3))

def save_image(arr, name, colorspace, quality):
    """arr: float H,W,3 with row 0 at the bottom. Written as a real JPEG so the exporter embeds those bytes."""
    H, W = arr.shape[:2]
    rgba = np.dstack([clamp01(arr), np.ones((H, W))]).astype(np.float32)
    im = bpy.data.images.new(name + '_src', W, H, alpha=False, float_buffer=False)
    im.colorspace_settings.name = colorspace
    im.pixels.foreach_set(rgba.ravel())
    path = os.path.join(TMP, name + '.jpg')
    im.filepath_raw = path; im.file_format = 'JPEG'
    im.save(filepath=path, quality=quality)
    bpy.data.images.remove(im)
    out_im = bpy.data.images.load(path, check_existing=False)
    out_im.name = name; out_im.colorspace_settings.name = colorspace
    return out_im

def make_materials(atlas):
    color, normal, rough, metal = atlas.paint()
    k = atlas.normal_div
    base = save_image(color, f'{atlas.name}_basecolor', 'sRGB', 86)
    nrm = save_image(down(normal, k) * .5 + .5, f'{atlas.name}_normal', 'Non-Color', 88)
    H, W = rough.shape
    mr = np.dstack([np.ones((H, W)), rough, metal])
    mri = save_image(down(mr, k), f'{atlas.name}_mr', 'Non-Color', 84)
    m = bpy.data.materials.new(f'{atlas.name}_atlas'); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = base
    nt.links.new(ti.outputs['Color'], b.inputs['Base Color'])
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = nrm
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    tm = nt.nodes.new('ShaderNodeTexImage'); tm.image = mri
    sp = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(tm.outputs['Color'], sp.inputs['Color'])
    nt.links.new(sp.outputs['Green'], b.inputs['Roughness']); nt.links.new(sp.outputs['Blue'], b.inputs['Metallic'])
    m.use_backface_culling = True
    return m
def make_clear(name, rgb, alpha, rough):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Alpha'].default_value = alpha
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = 0
    m.blend_method = 'BLEND'; m.surface_render_method = 'BLENDED'; m.use_backface_culling = True
    return m
def make_flame(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (.9, .45, .08, 1)
    b.inputs['Emission Color'].default_value = (.95, .42, .06, 1); b.inputs['Emission Strength'].default_value = 1
    b.inputs['Roughness'].default_value = .9
    m.use_backface_culling = True
    return m

# ---------------------------------------------------------------- mesh builders
def tw(x): return 1 - abs(2 * (x % 1) - 1)
def C(c):
    if c is None: return (1., 1., 1.)
    return (c, c, c) if isinstance(c, (int, float)) else tuple(c)
class Part:
    def __init__(s, mat='atlas', node='body', sharp=None):
        s.P, s.Col, s.F, s.mat, s.node, s.sharp = [], [], [], mat, node, sharp
    def v(s, p, c=None):
        s.P.append((float(p[0]), float(p[1]), float(p[2]))); s.Col.append(C(c)); return len(s.P) - 1
    def f(s, idx, uv, tile): s.F.append((tuple(idx), tuple(uv), tile))
    def xf(s, M):
        a = np.array(s.P, dtype=float)
        m = np.array(M, dtype=float)
        a = a @ m[:3, :3].T + m[:3, 3]
        s.P = [tuple(x) for x in a]
        return s
def Tr(x, y, z): return Matrix.Translation((x, y, z))
def Rx(a): return Matrix.Rotation(a, 4, 'X')
def Ry(a): return Matrix.Rotation(a, 4, 'Y')
def Rz(a): return Matrix.Rotation(a, 4, 'Z')
def Sc(x, y=None, z=None):
    y = x if y is None else y; z = x if z is None else z
    return Matrix.Diagonal((x, y, z, 1))
def xf(parts, M):
    if isinstance(parts, Part): return parts.xf(M)
    for p in parts: p.xf(M)
    return parts

def lathe(profile, seg, tile, *, mat='atlas', node='body', sharp=None, urep=None, vr=(0., 1.), uvfn=None, fn=None, shade=None, theta0=0., skip=None, grid=None):
    P = Part(mat, node, sharp); nj = len(profile)
    S = [0.]
    for j in range(1, nj):
        S.append(S[-1] + math.dist(profile[j - 1], profile[j]))
    L = S[-1] or 1.
    rows = []
    for j, (r, z) in enumerate(profile):
        t = S[j] / L
        if r < 1e-7:
            idx = P.v((0, 0, z), shade and shade(0., t, r, z)); rows.append([idx] * seg)
            continue
        row = []
        for i in range(seg):
            th = theta0 + tau * i / seg; rr, zz = r, z
            if fn:
                res = fn(i, j, th, t, r, z)
                rr, zz = res[0], res[1]
                th = th + (res[2] if len(res) > 2 else 0.)
            row.append(P.v((rr * cos(th), rr * sin(th), zz), shade and shade(th, t, r, z)))
        rows.append(row)
    def uvat(i, j):
        t = S[j] / L; th = theta0 + tau * i / seg
        if uvfn: return uvfn(i, j, th, t, profile[j][0], profile[j][1])
        x = i / seg
        u = tw(x * urep) if urep else x
        return (u, vr[0] + (vr[1] - vr[0]) * t)
    for j in range(nj - 1):
        for i in range(seg):
            if skip and skip(i, j): continue
            i2 = i + 1
            a, b, c, d = rows[j][i], rows[j][i2 % seg], rows[j + 1][i2 % seg], rows[j + 1][i]
            uv = [uvat(i, j), uvat(i2, j), uvat(i2, j + 1), uvat(i, j + 1)]
            ft = tile(i, j) if callable(tile) else tile
            if a == b: P.f((a, c, d), (uv[0], uv[2], uv[3]), ft)
            elif c == d: P.f((a, b, c), (uv[0], uv[1], uv[2]), ft)
            else: P.f((a, b, c, d), uv, ft)
    if grid is not None: grid.extend(rows)
    return P

def tube(path, radius, sides, tile, *, caps=True, cap_tile=None, mat='atlas', node='body', sharp=None, rh=None, urep=1, vr=(0., 1.), shade=None, up=None, twist=0., rect=False):
    pts = [Vector(p) for p in path]; n = len(pts)
    rad = radius if callable(radius) else (lambda t: radius)
    rh_f = rh if callable(rh) else ((lambda t: rh) if rh is not None else None)
    P = Part(mat, node, sharp)
    tang = []
    for j in range(n):
        a = pts[max(j - 1, 0)]; b = pts[min(j + 1, n - 1)]
        tang.append((b - a).normalized())
    N = Vector(up) if up is not None else (Vector((0, 0, 1)) if abs(tang[0].z) < .9 else Vector((1, 0, 0)))
    N = (N - tang[0] * N.dot(tang[0])).normalized()
    rows = []; S = [0.]
    for j in range(1, n): S.append(S[-1] + (pts[j] - pts[j - 1]).length)
    L = S[-1] or 1.
    for j in range(n):
        if j > 0:
            ax = tang[j - 1].cross(tang[j])
            if ax.length > 1e-8:
                ang = tang[j - 1].angle(tang[j])
                N = (Matrix.Rotation(ang, 3, ax.normalized()) @ N)
            N = (N - tang[j] * N.dot(tang[j])).normalized()
        B = tang[j].cross(N); t = S[j] / L
        rw = rad(t); rv = rh_f(t) if rh_f else rw
        row = []
        for i in range(sides):
            a = tau * i / sides + twist * t + (pi / sides if rect else 0.)
            k = sqrt(2.) if rect else 1.
            row.append(P.v(pts[j] + N * (cos(a) * rw * k) + B * (sin(a) * rv * k), shade and shade(i / sides, t)))
        rows.append(row)
    for j in range(n - 1):
        for i in range(sides):
            i2 = (i + 1) % sides
            x0 = tw(i / sides * urep); x1 = tw((i + 1) / sides * urep)
            v0 = vr[0] + (vr[1] - vr[0]) * S[j] / L; v1 = vr[0] + (vr[1] - vr[0]) * S[j + 1] / L
            P.f((rows[j][i], rows[j][i2], rows[j + 1][i2], rows[j + 1][i]), ((x0, v0), (x1, v0), (x1, v1), (x0, v1)), tile)
    if caps:
        ct = cap_tile or tile
        for j, flip in ((0, True), (n - 1, False)):
            if rad(S[j] / L) < 1e-6: continue
            idx = list(reversed(rows[j])) if flip else rows[j]
            uv = [(.5 + .5 * cos(tau * (k / sides)), .5 + .5 * sin(tau * (k / sides))) for k in range(sides)]
            if flip: uv = list(reversed(uv))
            P.f(idx, uv, ct)
    return P

def sheet(nu, nv, fn, tile, *, double=True, eps=.0005, mat='atlas', node='body', sharp=None, uvf=None, shade=None):
    """fn(u, v) -> point. Normal is d/du x d/dv."""
    P = Part(mat, node, sharp)
    def build(sign):
        ids = []
        for j in range(nv + 1):
            row = []
            for i in range(nu + 1):
                u, v = i / nu, j / nv
                p = Vector(fn(u, v))
                if eps and double:
                    du = Vector(fn(min(u + .01, 1), v)) - Vector(fn(max(u - .01, 0), v))
                    dv = Vector(fn(u, min(v + .01, 1))) - Vector(fn(u, max(v - .01, 0)))
                    nrm = du.cross(dv)
                    if nrm.length > 1e-12: p = p + nrm.normalized() * (eps * sign * .5)
                row.append(P.v(p, shade and shade(u, v)))
            ids.append(row)
        for j in range(nv):
            for i in range(nu):
                u0, u1, v0, v1 = i / nu, (i + 1) / nu, j / nv, (j + 1) / nv
                q = (ids[j][i], ids[j][i + 1], ids[j + 1][i + 1], ids[j + 1][i])
                uv = ((u0, v0), (u1, v0), (u1, v1), (u0, v1))
                if uvf: uv = tuple(uvf(a, b) for a, b in uv)
                if sign < 0: q, uv = tuple(reversed(q)), tuple(reversed(uv))
                P.f(q, uv, tile)
    build(1)
    if double: build(-1)
    return P

_ico = {}
def ico(sub):
    if sub not in _ico:
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        bm.verts.index_update()
        _ico[sub] = ([tuple(v.co) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces])
        bm.free()
    return _ico[sub]
def blob(r, sub, tile, *, scale=(1, 1, 1), disp=.18, nf=1.6, seed=0, shade=None, mat='atlas', node='body', sharp=None):
    V, F = ico(sub); P = Part(mat, node, sharp)
    off = Vector((seed * 3.17, seed * 1.31, seed * 2.03))
    pts = []
    for v in V:
        q = Vector(v); d = mnoise.noise(q * nf + off) * disp
        p = q * (1 + d)
        pts.append(p); P.v((p.x * r * scale[0], p.y * r * scale[1], p.z * r * scale[2]), shade and shade(p))
    for f in F:
        a, b, c = [Vector(V[i]) for i in f]
        n = (b - a).cross(c - a); ax = max(range(3), key=lambda k: abs(n[k]))
        i0, i1 = [(1, 2), (0, 2), (0, 1)][ax]
        P.f(f, tuple(((V[k][i0] * .5 + .5), (V[k][i1] * .5 + .5)) for k in f), tile)
    return P

def round_rect(a, b, c, n=3):
    """CCW outline of a rectangle half-size (a,b) with corner radius c."""
    pts = []
    for sx, sy, a0 in ((1, -1, -pi / 2), (1, 1, 0), (-1, 1, pi / 2), (-1, -1, pi)):
        cx, cy = sx * (a - c), sy * (b - c)
        for k in range(n + 1):
            th = a0 + (pi / 2) * k / n
            pts.append((cx + c * cos(th), cy + c * sin(th)))
    return pts
def super_ellipse(a, b, p, seg, wob=0., seed=0):
    pts = []
    off = Vector((seed * 1.7, seed * .7, 0))
    for i in range(seg):
        th = tau * i / seg; c, s = cos(th), sin(th)
        x = a * math.copysign(abs(c) ** (2 / p), c); y = b * math.copysign(abs(s) ** (2 / p), s)
        k = 1 + wob * mnoise.noise(Vector((c * 2.3, s * 2.3, 0)) + off)
        pts.append((x * k, y * k))
    return pts
def prism(outline, rings, side, top=None, *, bottom=True, bottom_tile=None, mat='atlas', node='body', sharp=None, planar=None, side_u=1.0, vr=(0., 1.), shade=None, zfn=None):
    """Extrude a CCW outline. rings: (inset, z) bottom to top. planar=(cx,cy,sx,sy) maps caps."""
    n = len(outline); P = Part(mat, node, sharp)
    norms = []
    for i in range(n):
        ax, ay = outline[i - 1]; bx, by = outline[(i + 1) % n]
        dx, dy = bx - ax, by - ay; l = math.hypot(dx, dy) or 1.
        norms.append((dy / l, -dx / l))
    per = [0.]
    for i in range(1, n + 1):
        per.append(per[-1] + math.dist(outline[i - 1], outline[i % n]))
    L = per[-1]; rows = []; zs = [r[1] for r in rings]; z0, z1 = zs[0], zs[-1]
    for inset, z in rings:
        row = []
        for i in range(n):
            x = outline[i][0] - norms[i][0] * inset; y = outline[i][1] - norms[i][1] * inset
            zz = zfn(x, y, z) if zfn else z
            row.append(P.v((x, y, zz), shade and shade(x, y, z)))
        rows.append(row)
    for j in range(len(rings) - 1):
        v0 = vr[0] + (vr[1] - vr[0]) * (zs[j] - z0) / ((z1 - z0) or 1.)
        v1 = vr[0] + (vr[1] - vr[0]) * (zs[j + 1] - z0) / ((z1 - z0) or 1.)
        for i in range(n):
            i2 = (i + 1) % n
            u0, u1 = tw(per[i] / L * side_u), tw(per[i + 1] / L * side_u)
            P.f((rows[j][i], rows[j][i2], rows[j + 1][i2], rows[j + 1][i]), ((u0, v0), (u1, v0), (u1, v1), (u0, v1)), side)
    pl = planar or (0, 0, max(abs(p[0]) for p in outline) * 2, max(abs(p[1]) for p in outline) * 2)
    def puv(i, row):
        x, y, _ = P.P[row[i]]
        return ((x - pl[0]) / pl[2] + .5, (y - pl[1]) / pl[3] + .5)
    if top:
        P.f(rows[-1], tuple(puv(i, rows[-1]) for i in range(n)), top)
    if bottom:
        t = bottom_tile or top or side
        rv = list(reversed(range(n)))
        P.f([rows[0][i] for i in rv], tuple(puv(i, rows[0]) for i in rv), t)
    return P

def arc_path(fn, n): return [fn(i / n) for i in range(n + 1)]
def leaf(L, W, tile, *, nu=2, nv=5, fold=.25, droop=.2, tip=.75, shade=None, node='body', eps=.0006):
    def f(u, v):
        prof = sin(pi * min(1, v ** tip)) ** .7 if v > 0 else 0.
        y = W * prof * (.5 - u) * 2
        x = L * v
        z = -droop * L * v * v + abs(y) * fold
        return (x, y, z)
    return sheet(nu, nv, f, tile, shade=shade, node=node, eps=eps)

def S2(q, a, b): return a if q else b

# ---------------------------------------------------------------- shared food parts
def shrimp(q, scale=1., seed=0, curl=1.0, tint=None, antennae=True, bowl=False):
    """Curled 'C' lying on its side in the XY plane, base at z=0."""
    R = random.Random(seed); out_parts = []
    n = S2(q, 16 if bowl else 26, 11)
    th0, th1 = -.35, (4.2 * curl) - .35
    def spine(t):
        th = th0 + (th1 - th0) * t
        rr = .043 - .012 * t
        return (rr * cos(th), rr * sin(th), 0)
    path = [spine(i / n) for i in range(n + 1)]
    def rad(t):
        base = .0185 * (1 - .78 * t ** 1.6)
        return base * (1 + .1 * cos(t * 6.8 * tau))
    body = tube(path, rad, S2(q, 6 if bowl else 8, 5), 'shrimp_body', up=(0, 0, 1), rh=lambda t: rad(t) * 1.12, urep=1, caps=True,
                shade=lambda a, t: tint)
    out_parts.append(body)
    # carapace, rostrum, eyes and antennae at the head end (t=0)
    hp = Vector(path[0]); hd = (Vector(path[0]) - Vector(path[1])).normalized()
    side = Vector((0, 0, 1)).cross(hd).normalized()
    car = [hp - hd * .002 + hd * .022 * k / 6 for k in range(7)]
    carp = tube(car, lambda t: .0195 * (1 - t * .45) ** 1.1 * (1 - .2 * t ** 3), S2(q, 8, 5), 'shrimp_head', up=(0, 0, 1), urep=1,
                rh=lambda t: .021 * (1 - t * .55), shade=lambda a, t: tint)
    out_parts.append(carp)
    tip = hp + hd * .02
    rost = [tip + hd * .03 * k / 3 + Vector((0, 0, .002 * k)) for k in range(4)]
    out_parts.append(tube(rost, lambda t: .0035 * (1 - t) + .0003, 3, 'shrimp_fan', caps=False, shade=lambda a, t: tint))
    if q:
        for sg in (-1, 1):
            e = blob(.0048, 1, 'shrimp_eye', seed=seed + sg, disp=0)
            e.xf(Tr(*(hp + hd * .021 + side * (.015 * sg) + Vector((0, 0, .002)))))
            out_parts.append(e)
    for sg in S2(q, (-1, 1, -.4, .4), (-1, 1)):
        a0 = hp + hd * .026 + side * (.006 * sg)
        if not antennae: break
        bend = side * (.044 * sg) + hd * .022
        ant = [a0 + hd * (.034 * k / 8) + bend * ((k / 8) ** 2) + Vector((0, 0, .003 * k / 8)) for k in range(9)]
        out_parts.append(tube(ant, lambda t: .0009 * (1 - t) + .00035, 3, 'shrimp_fan', caps=False))
    if q and not bowl:
        # walking legs under the head and swimmerets
        for k in range(6):
            t = .02 + k * .05
            jj = int(t * n)
            base = Vector(path[jj]) + (Vector(path[jj]).normalized() * -.012)
            inward = -Vector(path[jj]).normalized()
            leg = [base + inward * (.022 * m / 3) + Vector((0, 0, .0 - .001 * m)) for m in range(4)]
            out_parts.append(tube(leg, lambda t: .0016 * (1 - t) + .0004, 3, 'shrimp_fan', caps=False))
    # tail fan
    tp = Vector(path[-1]); td = (Vector(path[-1]) - Vector(path[-2])).normalized()
    for ang in S2(q, (-.75, -.28, .28, .75), (-.5, .5)):
        fan = leaf(.034, .012, 'shrimp_fan', nu=2, nv=S2(q, 3, 2), fold=.1, droop=.05, tip=.6)
        base_ang = math.atan2(td.y, td.x)
        fan.xf(Tr(tp.x, tp.y, tp.z) @ Rz(base_ang + ang) @ Rx(.25 * ang))
        out_parts.append(fan)
    # scale about the origin, then lift so the body rests at z=0
    M = Tr(0, 0, .0215) @ Sc(scale)
    for p in out_parts: p.xf(M)
    return out_parts

def kernel(q, r, seed, shade=None):
    return blob(r, S2(q, 2, 1), 'kernel', scale=(1.35, .92, .85), disp=.08, nf=1.3, seed=seed, shade=shade)
def shell_peanut(q, seed, L=.046, r=.0135):
    prof = []
    n = S2(q, 9, 5)
    for k in range(n + 1):
        t = k / n; x = t * L - L / 2
        if t == 0 or t == 1:
            prof.append((0, x)); continue
        rr = r * (sin(pi * t) ** .45) * (1 - .18 * cos(t * tau * 1.0) ** 8) * (.92 + .1 * abs(cos(t * tau * .75)))
        prof.append((rr, x))
    P = lathe(prof, S2(q, 8, 5), 'shell', urep=2, sharp=None)
    P.xf(Ry(pi / 2))
    return P
def pork_slice(L, W, H, seed, q, shade=None):
    out_l = super_ellipse(L, W, 5, S2(q, 22, 12), .05, seed)
    return prism(out_l, [(0.001, 0), (0, H * .08), (0, H * .9), (H * .25, H)], 'pork', 'pork', planar=(0, 0, L * 2.05, W * 2.05),
                 side_u=2, vr=(.05, .95), sharp=.8, shade=shade)
def banana_leaf(Lx, Ly, q, seed=0, wav=.006, angle=0.):
    def f(u, v):
        x = (v - .5) * Lx * 2
        prof = sin(pi * min(1, .04 + v * .96)) ** .4
        y = (u - .5) * 2 * Ly * prof
        z = .004 + wav * (sin(x * 28 + seed) * .4 + sin(y * 40 + seed * 2) * .6) * (abs(y) / Ly) + abs(y) * .05
        return (x, y * -1, z)
    P = sheet(S2(q, 8, 3), S2(q, 12, 5), f, 'banana', uvf=lambda a, b: (a, b), shade=lambda u, v: 1 - .14 * abs(v - .5))
    if angle: P.xf(Rz(angle))
    return P
def bowl_profile(R, H, foot=.42, wall=.005):
    prof_out = [(0, 0.006), (R * foot - .006, 0.006), (R * foot - .006, 0), (R * foot, 0), (R * foot + .001, .008), (R * .62, H * .3), (R * .86, H * .7), (R, H)]
    prof_in = [(R - .0015, H + .0015), (R - wall, H - .001), (R * .84 - wall, H * .7), (R * .6 - wall, H * .33), (R * .3, H * .17), (0, H * .15)]
    return prof_out + prof_in

# ---------------------------------------------------------------- items
def i_bottled_water(q):
    seg = S2(q, 28, 14)
    rib = S2(q, 5, 0)
    prof = [(0, .003), (.017, .0018), (.0255, .0036), (.0302, .011), (.0317, .025)]
    if q:
        for k in range(rib):
            z = .03 + k * .013
            prof += [(.0296, z + .0045), (.0317, z + .0085)]
    else:
        prof += [(.0308, .06), (.0317, .09)]
    prof += [(.0318, .10), (.0318, .155), (.0305, .165), (.0255, .182), (.0175, .197), (.0143, .2035), (.0143, .209)]
    wall = lathe(prof, seg, None, mat='clear')
    w = [(0, .005), (.0165, .0045), (.0245, .0058), (.029, .012), (.0302, .026), (.0302, .10), (.0302, .16), (.0255, .176), (.021, .186), (0, .186)]
    water = lathe(w, seg, None, mat='clear')
    label = lathe([(.03195, .098), (.0322, .1), (.0322, .157), (.03195, .159)], seg, 'water_label', uvfn=lambda i, j, th, t, r, z: (i / seg, min(1, max(0, (z - .1) / .057))), theta0=pi / 2, sharp=.9)
    cap = lathe([(.0145, .2035), (.0162, .205), (.0162, .226), (.015, .2275), (0, .2285)], seg, 'cap', uvfn=lambda i, j, th, t, r, z: (i / seg, t * .9 + .05), sharp=.9)
    neck = lathe([(.0145, .2), (.0172, .2015), (.0172, .2035), (.0145, .205)], seg, 'cap_flat', sharp=.8)
    return [wall, water, label, cap, neck]

def i_cash_drop(q):
    R = random.Random(7); parts = []
    for k in range(S2(q, 5, 3)):
        W, D = .155, .072
        cu = R.uniform(.008, .022); ph = R.uniform(0, tau)
        ang = R.uniform(-.55, .55) + (k * .22 - .4); z0 = .0012 + k * .0016
        dx, dy = R.uniform(-.028, .03), R.uniform(-.02, .02)
        def f(u, v, cu=cu, ph=ph):
            x = (u - .5) * W; y = (v - .5) * D
            z = abs(sin(u * pi * 1.3 + ph)) * cu * .6 + (u - .5) ** 2 * cu * 3
            return (x, y, z)
        s = sheet(S2(q, 8, 3), S2(q, 2, 1), f, 'note', shade=lambda u, v: 1.0 - .04 * k, eps=.0006)
        s.xf(Tr(dx, dy, z0) @ Rz(ang))
        parts.append(s)
    for k, (x, y) in enumerate(((.105, .05), (.075, -.06), (-.105, -.052))[:S2(q, 3, 2)]):
        c = lathe([(0, 0), (.0118, 0), (.0132, .0007), (.0132, .0022), (.0118, .003), (0, .003)], S2(q, 18, 10), 'coin',
                  uvfn=lambda i, j, th, t, r, z: (.5 + .5 * r / .0132 * cos(th), .5 + .5 * r / .0132 * sin(th)), sharp=.8)
        c.xf(Tr(x, y, 0) @ Sc(1.25, 1.25, 1))
        parts.append(c)
    # a rubber-banded folded wad so the drop reads from afar
    W, D = .082, .04
    wad = prism(round_rect(W, D, .006, 2), [(0, 0), (0, .028), (.006, .031)], 'note', 'note', planar=(0, 0, W * 2.1, D * 2.1), vr=(.25, .75), side_u=1)
    wad.xf(Tr(-.01, .012, .0065) @ Rz(.32))
    parts.append(wad)
    ring = [(0, sin(a) * .049, (cos(a) * .0212) + .0173) for a in [tau * k / 18 for k in range(19)]]
    b = tube(ring, .0028, 4, 'rubber', caps=False, up=(1, 0, 0), rh=.0014, shade=lambda a, t: 1)
    b.xf(Tr(-.01, .012, .0005) @ Rz(.32))
    parts.append(b)
    return parts

def i_rice_noodles(q):
    R = random.Random(31); parts = [banana_leaf(.2, .11, q, seed=3, angle=.05)]
    bed = lathe([(1., .006), (.72, .023), (.42, .033), (0, .036)], S2(q, 24, 14), 'noodle',
                uvfn=lambda i, j, th, t, r, z: (.5 + .5 * r * cos(th), .5 + .5 * r * sin(th)))
    bed.xf(Rz(.05) @ Sc(.14, .082, 1))
    parts.append(bed)
    loops = S2(q, 22, 11)
    for k in range(loops):
        t = k / max(1, loops - 1)
        fr = (k * .618) % 1
        ax = (.15 - .105 * fr) * R.uniform(.95, 1.04); ay = (.09 - .065 * fr) * R.uniform(.92, 1.05)
        z0 = .011 + .012 * t + .05 * fr ** .7 * (.6 + .4 * t)
        rot = R.uniform(-.3, .3); ph = R.uniform(0, tau); w = R.uniform(.0095, .0125) * S2(q, 1., 1.3)
        n = S2(q, 26, 18)
        path = []
        for i in range(n + 1):
            th = tau * i / n
            rr = 1 + .08 * sin(th * 3 + ph)
            x, y = ax * cos(th) * rr, ay * sin(th) * rr
            path.append((x * cos(rot) - y * sin(rot), x * sin(rot) + y * cos(rot), z0 + .008 * sin(th * 2 + ph)))
        parts.append(tube(path, .0016, 4, 'noodle', caps=False, rh=w, up=(0, 0, 1), urep=2, rect=True, sharp=.7,
                          shade=lambda a, t2, s=(.78 + .22 * t): s))
    # banana fibre tie across the skein
    n = S2(q, 20, 10); tie = []
    for i in range(n + 1):
        a = pi * i / n; tie.append((.0 + .004 * sin(a * 3), cos(a) * .084, .004 + sin(a) * .086))
    parts.append(tube(tie, .0065, 4, 'twine', caps=False, up=(1, 0, 0), rh=.0026))
    return parts

def i_pork(q):
    parts = [banana_leaf(.2, .115, q, seed=9)]
    L, W, H = .118, .068, .055
    slab = pork_slice(L, W, H, 2, q, shade=lambda x, y, z: .86 + .14 * min(1, z / .03))
    slab.xf(Tr(-.018, 0, .004))
    parts.append(slab)
    for k in range(S2(q, 3, 1)):
        s = pork_slice(.068, .012, .05, k + 5, q)
        s.xf(Tr(.112 + k * .021, -.002 + k * .004, .056) @ Rz(pi / 2 + .05 * k) @ Ry(pi / 2 - .1 - .14 * k))
        parts.append(s)
    return parts

def i_shrimp(q):
    parts = [banana_leaf(.19, .125, q, seed=5, wav=.003)]
    arr = [(-.065, -.036, .4, 1., 11), (.07, .03, 2.2, 1., 12), (-.008, .058, 4.4, .92, 13)]
    if q: arr.append((.04, -.052, 5.5, .86, 14))
    for x, y, a, sc, seed in arr:
        s = shrimp(q, sc, seed)
        xf(s, Tr(x, y, .006) @ Sc(1.42) @ Rz(a))
        parts += s
    return parts

def i_seasoning(q):
    seg = S2(q, 20, 10)
    parts = []
    bprof = [(0, 0), (.029, 0), (.0325, .004), (.0325, .125), (.028, .145), (.015, .172), (.0125, .196), (.0145, .2), (.0145, .205), (.0125, .207)]
    bt = lathe(bprof, seg, 'amber', urep=2, sharp=.9)
    lab = lathe([(.03305, .05), (.0333, .052), (.0333, .118), (.03305, .12)], seg, 'fishlabel', uvfn=lambda i, j, th, t, r, z: (i / seg, min(1, max(0, (z - .052) / .066))), theta0=pi / 2, sharp=.9)
    cap = lathe([(.0155, .203), (.0155, .226), (0, .228)], seg, 'cap_red', urep=8, vr=(.1, .9), sharp=.9)
    parts += [bt, lab, cap]
    xf(parts, Tr(.075, .04, .012))
    board = prism(super_ellipse(.15, .1, 4, S2(q, 24, 14)), [(.004, 0), (0, .004), (0, .009), (.005, .012)], 'board', 'board', vr=(0, 1), sharp=.8)
    parts.append(board)
    # salt and chili-turmeric jars
    for x, y, top, rr, h in ((-.075, .04, 'salt', .034, .068), (-.018, -.01, 'turmeric', .027, .058)):
        jar = lathe([(0, 0), (rr * .9, 0), (rr, .004), (rr, h * .7), (rr * .9, h * .78), (rr * .92, h)], seg, 'jar_clay', urep=2, vr=(.05, .95), sharp=.8)
        lid_p = lathe([(rr * .92, h - .002), (rr * .98, h), (rr * .98, h + .013), (rr * .3, h + .019), (0, h + .021)], seg, 'cap_red' if top == 'salt' else 'cap_flat', urep=3, sharp=.85)
        pile = lathe([(rr * .8, h - .0005), (rr * .5, h + .006), (0, h + .008)], seg, top)
        if top == 'salt':
            lid_p.xf(Tr(rr * 1.45, -rr * .25, -h + .001) @ Ry(.0))
            pile2 = pile
            parts += [pile2]
        for p in (jar, lid_p):
            p.xf(Tr(x, y, .012))
        pile.xf(Tr(x, y, .012))
        parts += [jar, lid_p]
        if top != 'salt': parts += [pile]
    # sachets leaning on the board
    for k, (t, x, a, b) in enumerate((('sachet_a', -.09, .5, .18), ('sachet_b', -.045, -.1, -.22))[:S2(q, 2, 1)]):
        s = prism(round_rect(.042, .03, .007, 2), [(.0, 0), (.0, .005), (.002, .0075)], t, t, planar=(0, 0, .088, .064), sharp=.8)
        s.xf(Tr(x, -.058, .0135) @ Rz(a) @ Rx(.04))
        parts.append(s)
    return parts

def i_herbs(q):
    R = random.Random(41); parts = []
    def stem_col(): return (R.uniform(.85, 1.05), R.uniform(.9, 1.1), .95)
    tie_x = -.075
    for k in range(S2(q, 12, 5)):
        y0, z0 = R.uniform(-.018, .018), R.uniform(.008, .026)
        y1, z1 = y0 * 2.4, z0 * 2.0 + .012
        path = [(-.15 + R.uniform(-.015, .012), y0 * 1.6, z0 * .7), (tie_x, y0, z0), (.0, y1 * .7, z1 * .85), (.06, y1 * 1.25, z1 * 1.25)]
        parts.append(tube(path, .0026, 4, 'stem', caps=True, up=(0, 0, 1)))
    ring = [(tie_x, cos(a) * .0265, .0235 + sin(a) * .0205) for a in [tau * k / 14 for k in range(15)]]
    parts.append(tube(ring, .0035, 4, 'redstring', caps=False, up=(1, 0, 0)))
    nleaf = S2(q, 96, 28)
    for k in range(nleaf):
        a = R.uniform(-1.45, 1.45)  # fan across the head of the bundle
        e = R.uniform(.25, 1.0)
        x0 = R.uniform(-.03, .1)
        rr = R.uniform(.012, .062) * (1 + .4 * (x0 > .04))
        y0, z0 = sin(a) * rr, .022 + cos(a) * rr * e
        L = R.uniform(.05, .082); W = R.uniform(.013, .022)
        tint = (R.uniform(.82, 1.12), R.uniform(.9, 1.2), R.uniform(.72, 1.02))
        if R.random() < .18: tint = (1.05, .55, .85)  # a little perilla purple
        lf = leaf(L, W, 'leaf', nu=2, nv=S2(q, 4, 2), fold=.35, droop=R.uniform(.18, .42), tip=.78,
                  shade=lambda u, v, c=tint: c)
        yaw = a * .55 + R.uniform(-.25, .25)
        pitch = -R.uniform(.05, .55) * max(0.2, cos(a)) * (1 if z0 > .03 else .3)
        roll = a * 1.0
        lf.xf(Tr(x0, y0, z0) @ Rz(yaw) @ Ry(pitch) @ Rx(roll))
        parts.append(lf)
    return parts

def i_peanuts(q):
    R = random.Random(51); parts = []
    seg = S2(q, 18, 12)
    def crumple(i, j, th, t, r, z):
        k = 1 + .055 * mnoise.noise(Vector((cos(th) * 2.6, sin(th) * 2.6, z * 18 + 3)))
        return r * k, z
    prof = [(0, 0), (.058, 0), (.064, .006), (.068, .07), (.074, .112), (.083, .124), (.08, .13), (.073, .114), (.064, .07), (0, .068)]
    bag = lathe(prof, seg, 'kraft', urep=2, fn=crumple, sharp=None, uvfn=None, vr=(0, 1),
                shade=lambda th, t, r, z: .9 if t > .7 else 1)
    parts.append(bag)
    # filled top: densely packed nuts above the rim
    n = S2(q, 34, 12)
    for k in range(n):
        a = R.uniform(0, tau); rr = sqrt(R.random()) * .062
        h = .094 + (1 - (rr / .07) ** 2) * .044 + R.uniform(-.004, .004)
        kk = kernel(q, R.uniform(.0105, .013), k + 10, shade=lambda p, c=R.uniform(.75, 1.1): c)
        kk.xf(Tr(cos(a) * rr, sin(a) * rr, h) @ Rz(R.uniform(0, tau)) @ Ry(R.uniform(-.7, .7)))
        parts.append(kk)
    for k in range(S2(q, 5, 2)):
        a = 2.2 + k * 1.1 + R.uniform(-.2, .2); rr = R.uniform(.11, .16)
        s = shell_peanut(q, k)
        s.xf(Tr(cos(a) * rr, sin(a) * rr, .0118) @ Rz(R.uniform(0, tau)))
        parts.append(s)
    for k in range(S2(q, 7, 2)):
        a = R.uniform(0, tau); rr = R.uniform(.09, .15)
        kk = kernel(q, .012, k + 70)
        kk.xf(Tr(cos(a) * rr, sin(a) * rr, .0095) @ Rz(R.uniform(0, tau)))
        parts.append(kk)
    return parts

def cracker_disc(q, R0, seed, arc=None):
    rings = S2(q, 6, 3); seg = S2(q, 28, 14)
    off = Vector((seed * 4.1, seed * 2.3, .5))
    def bump(r, th):
        p = Vector((cos(th) * r * 20, sin(th) * r * 20, 0)) + off
        return .004 * mnoise.noise(p) + .0028 * mnoise.noise(p * 2.6) + .012 * (r / R0) ** 2 * sin(th * 2 + seed)
    def edge(th): return R0 * (1 + .025 * sin(th * 7 + seed) + .02 * sin(th * 13 + seed * 2))
    prof = [(0, -.002)] + [(R0 * (k + 1) / rings, -.002) for k in range(rings)] + [(R0 + .0004, .001)] + [(R0 * (rings - k) / rings, .002) for k in range(rings)] + [(0, .002)]
    def fn(i, j, th, t, r, z):
        rr = r * (edge(th) / R0)
        return rr, z + bump(r, th)
    # top half samples the cracker tile; bottom half the plain toasted region
    def uvfn(i, j, th, t, r, z):
        return (.5 + .49 * r / R0 * cos(th) * .98, .5 + .49 * r / R0 * sin(th) * .98)
    P = lathe(prof, seg, 'cracker', fn=fn, uvfn=uvfn, shade=lambda th, t, r, z: .95 if z < 0 else 1.0)
    return P
def i_sesame_cracker(q):
    a = cracker_disc(q, .128, 3); a.xf(Tr(0, 0, .007))
    b = cracker_disc(q, .124, 5); b.xf(Tr(.008, -.004, .017) @ Rz(1.3))
    c = cracker_disc(q, .118, 8)
    c.xf(Tr(-.078, .022, .083) @ Ry(-.52) @ Rz(.5))
    return [a, b, c]

def i_pot(q):
    seg = S2(q, 36, 18)
    prof = [(0, 0), (.125, 0), (.142, .006), (.152, .024), (.156, .05), (.158, .15), (.161, .158), (.163, .166), (.158, .168), (.152, .158), (.15, .05), (.145, .022), (.125, .009), (0, .007)]
    P = lathe(prof, seg, 'alu', urep=3, sharp=.95, shade=lambda th, t, r, z: .55 if t > .62 else 1)
    parts = [P]
    for sg in (1, -1):
        n = S2(q, 12, 6)
        path = [(sg * (.154 + .05 * sin(pi * k / n) ** .55), (k / n - .5) * .082, .142) for k in range(n + 1)]
        parts.append(tube(path, .0085, S2(q, 8, 5), 'handle', up=(0, 0, 1), rh=.0065, caps=True))
        for y in (-.041, .041):
            rv = lathe([(.0075, 0), (.0075, .002), (0, .0035)], 8, 'steel', sharp=.9)
            rv.xf(Tr(sg * .1565, y, .142) @ Ry(sg * pi / 2))
            parts.append(rv)
    lidp = [(.164, .165), (.1625, .17), (.152, .178), (.11, .195), (.06, .207), (.022, .212), (0, .213)]
    lidP = lathe(list(lidp), seg, 'lid', urep=2, sharp=.9, node='lid')
    under = lathe([(0, .172), (.15, .167), (.164, .165)], seg, 'lid', urep=2, node='lid', sharp=.9, shade=lambda th, t, r, z: .6)
    knob = lathe([(.012, .211), (.009, .22), (.019, .228), (.0235, .237), (.017, .246), (0, .249)], S2(q, 14, 8), 'handle', node='lid', sharp=.95)
    return parts + [lidP, under, knob]

def i_bowl_set(q):
    parts = []; seg = S2(q, 26, 16)
    R0, H = .083, .068
    prof = bowl_profile(R0, H, wall=.0045)
    for k in range(4):
        top = k == 3
        pr = prof if top else prof[:9]
        B = lathe(pr, seg, 'bowl', urep=3, sharp=None, shade=lambda th, t, r, z, kk=k: (.92 + .08 * min(1, z / .05)))
        B.xf(Tr(0, 0, k * .0235))
        parts.append(B)
    for k, (dx, dy, a) in enumerate(((.038, -.11, .05), (.058, -.103, .1))[:S2(q, 2, 1)]):
        for sg in (-1, 1):
            pth = [(-.11, sg * .0045, .005), (.11, sg * .0065, .0045)]
            c = tube(pth, lambda t: .0042 - .0018 * t, S2(q, 6, 4), 'chopstick', up=(0, 0, 1), urep=1)
            c.xf(Tr(dx - .03, dy, 0) @ Rz(a))
            parts.append(c)
    return parts

def split_log(q, R0, L, seed, flat=False, bias=0.):
    n = S2(q, 12, 7); rings = S2(q, 8, 3)
    off = Vector((seed * 3.3, seed * 1.9, 0))
    P = Part(); R = random.Random(seed); rows = []
    def sect(i, xpos):
        a = tau * i / n
        r = R0 * (1 + .18 * mnoise.noise(Vector((cos(a) * 2.2, sin(a) * 2.2, xpos * 7)) + off))
        y, z = r * cos(a), r * sin(a)
        if flat and z > R0 * .34: z = R0 * .34 + (z - R0 * .34) * .12
        return y, z
    for j in range(rings + 1):
        x = -L / 2 + L * j / rings
        row = []
        for i in range(n):
            y, z = sect(i, x)
            row.append(P.v((x, y, z), .86 + .14 * abs(cos(tau * i / n + bias))))
        rows.append(row)
    for j in range(rings):
        for i in range(n):
            i2 = (i + 1) % n
            a = tau * i / n; b = tau * (i + 1) / n
            tile = 'split' if flat and sin((a + b) / 2) > .5 else 'bark'
            P.f((rows[j][i], rows[j][i2], rows[j + 1][i2], rows[j + 1][i]),
                ((tw(i / n * 2), j / rings), (tw((i + 1) / n * 2), j / rings), (tw((i + 1) / n * 2), (j + 1) / rings), (tw(i / n * 2), (j + 1) / rings)), tile)
    uv = [(.5 + .48 * cos(tau * i / n), .5 + .48 * sin(tau * i / n)) for i in range(n)]
    P.f(list(reversed(rows[0])), tuple(reversed(uv)), 'endgrain')
    P.f(rows[-1], tuple(uv), 'endgrain')
    return P
def i_firewood(q):
    R = random.Random(61); parts = []
    L = .36
    layout = [(-.058, .031, .033, 0), (.0, .029, .034, 1), (.06, .03, .032, 0), (-.03, .079, .03, 1), (.032, .08, .031, 0)]
    if not q: layout = layout[:5]
    for k, (y, z, r0, flat) in enumerate(layout):
        s = split_log(q, r0, L + R.uniform(-.015, .015), k + 3, bool(flat), k * .7)
        s.xf(Tr(R.uniform(-.008, .008), y, z) @ Rx(R.uniform(-.25, .25) + (0 if not flat else pi * .0)))
        parts.append(s)
    for x in S2(q, (-.1, .11), (0.,)):
        n = S2(q, 18, 10)
        ring = [(x, cos(a) * .104, .056 + sin(a) * .06) for a in [tau * k / n for k in range(n + 1)]]
        parts.append(tube(ring, .0042, S2(q, 5, 3), 'rope', caps=False, up=(1, 0, 0)))
    return parts

def i_charcoal(q):
    R = random.Random(71); parts = []
    n = S2(q, 34, 13)
    for k in range(n):
        a = R.uniform(0, tau); layer = (k * 3) // n
        rr = sqrt(R.random()) * (.145, .095, .05)[layer]
        h = (0.0, .036, .066)[layer]
        size = R.uniform(.024, .042) * (1.1 - .25 * layer)
        s = blob(size, S2(q, 2, 1), 'charcoal', scale=(R.uniform(.9, 1.45), R.uniform(.7, 1.05), R.uniform(.6, .9)), disp=.55, nf=1.5, seed=k + 3, sharp=.65)
        s.xf(Tr(cos(a) * rr, sin(a) * rr, h + size * .55) @ Rz(R.uniform(0, tau)) @ Ry(R.uniform(-.5, .5)))
        parts.append(s)
    return parts

def i_stove_frame(q):
    """Squat fired-clay brazier with a belly, rolled lip, arched firebox mouth and inward pot rests."""
    seg = S2(q, 48, 24); doorcols = S2(q, 8, 4)
    start = seg // 4 * 3 - doorcols // 2; i0, i1 = start, start + doorcols
    outer = [(.15, 0), (.166, .012), (.192, .055), (.212, .125), (.225, .19), (.225, .29), (.212, .355), (.207, .378), (.219, .39)]
    # Inner rows at the door mirror the outer rows at the same heights.
    inner = [(.204, .396), (.192, .378), (.198, .355), (.205, .29), (.204, .19), (.19, .125), (.168, .055), (.14, .014)]
    prof = outer + inner; nj = len(prof)
    oj0, oj1 = 2, 4; ij0, ij1 = nj - oj0, nj - oj1
    door_rows = {oj0, oj0 + 1, ij1, ij1 + 1}
    arch_h = .07; mid = (i0 + i1) / 2; half = (i1 - i0) / 2
    def arch(i, j):
        if j not in (oj1, ij1) or not i0 <= i <= i1: return 0.
        return arch_h * (1 - ((i - mid) / half) ** 2)
    # One mirrored wrap, folding at the sides, so u = .5 is the middle of the mouth.
    # The front half reads the same paint plus a scorch mark that fades out before the folds.
    sec0, sec1 = seg // 2, seg
    outer_faces = len(outer) - 1; firebox_row = len(outer) + 3   # inner wall below the grate
    def tile(i, j):
        if j >= firebox_row: return 'clay_dark'
        return 'clay_mouth' if sec0 <= i < sec1 and j < outer_faces else 'clay'
    g = []
    B = lathe(prof, seg, tile, skip=lambda i, j: i0 <= i < i1 and j in door_rows, grid=g, sharp=.8,
              fn=lambda i, j, th, t, r, z: (r, z + arch(i, j)),
              uvfn=lambda i, j, th, t, r, z: (tw(i / seg + .5), min(1., (z + arch(i, j)) / .396)))
    parts = [B]
    rev = Part(sharp=.3)
    def link(a, b, c, d):
        ids = [rev.v(B.P[g[r][i]]) for r, i in (a, b, c, d)]
        rev.f(ids, ((0, 0), (1, 0), (1, 1), (0, 1)), 'clay_dark')
    for i in range(i0, i1):
        link((oj0, i + 1), (oj0, i), (ij0, i), (ij0, i + 1))
        link((oj1, i), (oj1, i + 1), (ij1, i + 1), (ij1, i))
    for j in range(oj0, oj1):
        ij = nj - j
        link((j, i0), (j + 1, i0), (ij - 1, i0), (ij, i0))
        link((j + 1, i1), (j, i1), (ij, i1), (ij - 1, i1))
    parts.append(rev)
    parts.append(lathe([(.16, .014), (0, .014)], seg, 'clay_dark', uvfn=lambda i, j, th, t, r, z: (.5 + .5 * r / .16 * cos(th), .5 + .5 * r / .16 * sin(th))))
    parts.append(lathe([(.205, .278), (.208, .29), (0, .29)], seg, 'grate', sharp=.9, uvfn=lambda i, j, th, t, r, z: (.5 + .49 * r / .208 * cos(th), .5 + .49 * r / .208 * sin(th))))
    # three pot rests reach inward from the lip so the pot bottom actually sits on them
    for k in range(3):
        a = pi / 2 + k * tau / 3
        out_l = [(-.03, -.028), (.03, -.028), (.038, -.012), (.034, .03), (.02, .066), (0, .074), (-.02, .066), (-.034, .03), (-.038, -.012)]
        lug = prism(out_l, [(0, 0), (.002, .03), (.008, .039), (.016, .043)], 'clay', 'clay_dark', planar=(0, .02, .09, .12), bottom=True, bottom_tile='clay_dark', sharp=.75)
        lug.xf(Tr(cos(a) * .2, sin(a) * .2, .387) @ Rz(a + pi / 2))
        parts.append(lug)
    # raised clay lip around the arched mouth
    def outer_r(z): return float(np.interp(z, [p[1] for p in outer], [p[0] for p in outer]))
    def at(th, z): return (cos(th) * outer_r(z) * 1.012, sin(th) * outer_r(z) * 1.012, z)
    th0, th1 = tau * i0 / seg, tau * i1 / seg
    z0, z1 = outer[oj0][1], outer[oj1][1]
    span = S2(q, 16, 8); frame = []
    for k in range(span + 1): frame.append(at(th0 + (th1 - th0) * k / span, z0))
    for k in range(1, 4): frame.append(at(th1, z0 + (z1 - z0) * k / 3))
    for k in range(1, span):
        x = k / span
        frame.append(at(th1 + (th0 - th1) * x, z1 + arch_h * (1 - (2 * x - 1) ** 2)))
    for k in range(0, 4): frame.append(at(th0, z1 + (z0 - z1) * k / 3))
    parts.append(tube(frame, .0085, S2(q, 6, 4), 'clay_dark', caps=True, up=(0, 0, 1), urep=1, sharp=.9))
    return parts

def i_lighter(q):
    parts = []; S = 1.3
    n = S2(q, 3, 1)
    body_o = round_rect(.0125, .0072, .0035, n)
    b = prism(body_o, [(0, 0), (0, .058), (.0006, .06)], 'lighter', None, vr=(0, 1), sharp=.9, bottom=True, bottom_tile='lighter')
    parts.append(b)
    hood = prism(round_rect(.012, .0066, .0028, n), [(0, .06), (0, .08), (.002, .083)], 'steel', 'steel', planar=(0, 0, .03, .02), bottom=False, sharp=.9)
    parts.append(hood)
    wheel = lathe([(0, -.0032), (.0048, -.0032), (.0048, .0032), (0, .0032)], 10, 'striker', sharp=.9)
    wheel.xf(Tr(-.0065, 0, .0872) @ Rx(pi / 2))
    parts.append(wheel)
    lever = prism(round_rect(.008, .005, .0015, 1), [(0, 0), (0, .004)], 'cap_flat_k', 'cap_flat_k', planar=(0, 0, .02, .012), sharp=.9)
    lever.xf(Tr(.0055, 0, .0795))
    parts.append(lever)
    xf(parts, Tr(.012, .018, 0) @ Sc(S))
    # matchbox and a few spilled matches
    L, W, H = .043, .03, .0165
    box = prism(round_rect(L, W, .0015, 1), [(0, 0), (0, H)], 'striker_side', 'matchlabel', planar=(0, 0, L * 2.02, W * 2.02), sharp=.9, vr=(0, 1))
    box.xf(Tr(-.055, -.02, 0) @ Rz(.35))
    parts.append(box)
    tray = prism(round_rect(L - .002, W - .0025, .001, 1), [(0, .001), (0, H - .003)], 'kraft_light', 'match_inner', planar=(0, 0, .09, .06), sharp=.9)
    tray.xf(Tr(-.018, -.0065, 0) @ Rz(.35))
    parts.append(tray)
    if q:
        for k in range(6):
            a = .35 + (k - 2.5) * .03
            pth = [(.04, -.015 + k * .006, H - .0035), (.086, -.015 + k * .006, H - .0005 + .0008 * (k % 2))]
            m = tube(pth, .0014, 4, 'match', caps=True, up=(0, 0, 1), vr=(.5, 1), urep=1)
            m.xf(Tr(-.055, -.02, 0) @ Rz(.35))
            parts.append(m)
    return parts

def turned_leg(H, q):
    seg = S2(q, 14, 7)
    h = H
    prof = [(0, 0), (.042, 0), (.052, .01), (.052, .032), (.036, .048), (.031, .09), (.037, .14), (.043, .2), (.038, .3), (.032, .4),
            (.04, .46), (.045, .52), (.037, .62), (.031, .72), (.044, .78), (.05, .83), (.05, h)]
    pr = [(r, z * (h / .92) if z < h else z) for r, z in prof]
    return lathe(pr, seg, 'turned', uvfn=lambda i, j, th, t, r, z: (tw(i / seg * 2), z / h), sharp=.85)
def i_altar_table(q):
    parts = []
    W, D = .725, .38; TOP = .98
    legx, legy = .625, .3
    for sx in (-1, 1):
        for sy in (-1, 1):
            l = turned_leg(.91, q); l.xf(Tr(sx * legx, sy * legy, 0)); parts.append(l)
    top = prism(round_rect(W, D, .018, S2(q, 3, 1)), [(.016, TOP - .058), (.003, TOP - .054), (0, TOP - .04), (0, TOP - .016), (.008, TOP)], 'lacquer_edge', 'lacquer', planar=(0, 0, W * 2.04, D * 2.04), sharp=.65, vr=(0, 1), side_u=4)
    parts.append(top)
    # carved apron boards, front/back/sides
    for (x, y, a, l) in ((0, -.336, 0, .576), (0, .336, pi, .576), (.665, 0, pi / 2, .288), (-.665, 0, -pi / 2, .288)):
        n = S2(q, 14, 6)
        def f(u, v, l=l):
            xx = (u - .5) * 2 * l
            lower = .845 + .032 * (abs(u - .5) * 2) ** 3
            z = lower + (.925 - lower) * v
            bulge = .006 * (1 - v)
            return (xx, -bulge, z)
        ap = sheet(n, 2, f, 'carved', double=False)
        ap.xf(Tr(x, y, 0) @ Rz(a))
        parts.append(ap)
        # soffit strip so the underside is closed
        un = sheet(n, 1, lambda u, v, l=l: ((u - .5) * 2 * l, .04 * v, .845 + .032 * (abs(u - .5) * 2) ** 3), 'lacquer_edge', double=False)
        un.xf(Tr(x, y, 0) @ Rz(a))
        parts.append(un)
    # lower stretchers
    for y in (-legy, legy):
        parts.append(tube([(-legx, y, .24), (legx, y, .24)], .019, S2(q, 8, 4), 'turned_plain', up=(0, 0, 1)))
    for x in (-legx, legx):
        parts.append(tube([(x, -legy, .24), (x, legy, .24)], .017, S2(q, 8, 4), 'turned_plain', up=(0, 0, 1)))
    parts.append(tube([(0, -legy, .24), (0, legy, .24)], .014, S2(q, 8, 4), 'turned_plain', up=(0, 0, 1)))
    # end flanges curling up at the table ends
    for sx in (-1, 1):
        fl = prism(round_rect(.018, D - .03, .01, 1), [(0, 0), (0, .02), (.008, .036)], 'lacquer_edge', 'lacquer', planar=(0, 0, .05, D * 2), sharp=.75, bottom=False, side_u=2)
        fl.xf(Tr(sx * (W - .022), 0, TOP - .002))
        parts.append(fl)
    # red altar cloth over the front edge
    nu, nv = S2(q, 26, 10), S2(q, 12, 5)
    cw, ch = .5, .345; ydepth = .13
    def cloth(u, v):
        x = (u - .5) * 2 * cw
        fold = sin(u * 28) * .0085 * (1 - v) + sin(u * 11 + 1) * .007 * (1 - v) ** 2
        if v < .68:
            s = v / .68
            return (x, -(D + .004 + fold), TOP + .004 - ch * (1 - s))
        s = (v - .68) / .32
        return (x, -(D + .004) + (ydepth + .0) * s * 1.0 + ((1 - s) ** 2) * fold, TOP + .004 + .0025 * sin(s * pi))
    # bend: front face hangs, then the runner lies on the table
    P = sheet(nu, nv, cloth, 'cloth', eps=.0012, shade=lambda u, v: .78 + .22 * (.5 + .5 * sin(u * 28)))
    parts.append(P)
    return parts

def i_incense(q):
    seg = S2(q, 26, 16)
    prof = [(0, 0), (.06, 0), (.065, .006), (.058, .018), (.075, .036), (.1, .08), (.103, .108), (.094, .124), (.107, .135), (.104, .14), (.09, .128), (.09, .108), (0, .105)]
    C_ = lathe(prof, seg, 'censer', urep=3, sharp=.92, shade=lambda th, t, r, z: .9 if t > .8 else 1)
    parts = [C_]
    ash = lathe([(.092, .105), (.06, .117), (.03, .121), (0, .122)], seg, 'ash', fn=lambda i, j, th, t, r, z: (r, z + .002 * sin(th * 5 + j)), uvfn=lambda i, j, th, t, r, z: (.5 + .5 * r / .095 * cos(th), .5 + .5 * r / .095 * sin(th)))
    parts.append(ash)
    R = random.Random(81)
    n = S2(q, 7, 3)
    for k in range(n):
        a = k * 2.4; rr = .018 + .013 * (k % 3)
        x, y = cos(a) * rr, sin(a) * rr
        lean = (x * .55 + R.uniform(-.006, .006), y * .55 + R.uniform(-.006, .006))
        z0 = .11; z1 = z0 + R.uniform(.26, .31)
        parts.append(tube([(x, y, z0), (x + lean[0] * .5, y + lean[1] * .5, (z0 + z1) / 2), (x + lean[0], y + lean[1], z1)], .0021, 4, 'stick', up=(0, 1, 0), caps=True, urep=1))
    for k in range(S2(q, 16, 5)):
        a = R.uniform(0, tau); rr = R.uniform(.03, .08)
        x, y = cos(a) * rr, sin(a) * rr
        z0 = .112 - .005
        z1 = z0 + R.uniform(.02, .06)
        parts.append(tube([(x, y, z0), (x + .002, y, z1)], .0019, 3, 'stick', up=(0, 1, 0), vr=(.05, .38), caps=True, urep=1))
    return parts

def i_candles(q):
    parts = []
    seg = S2(q, 18, 9)
    for sx in (-1, 1):
        prof = [(0, 0), (.066, 0), (.07, .006), (.058, .018), (.03, .03), (.014, .05), (.012, .07), (.022, .082), (.012, .094), (.01, .13),
                (.02, .142), (.05, .15), (.054, .156), (.03, .162), (.0215, .17)]
        cs = lathe(prof, seg, 'brass', urep=2, sharp=.75)
        c = lathe([(.0165, .158), (.0165, .28), (.0135, .295), (.008, .292), (.0035, .29), (0, .289)], seg, 'candle', vr=(0, 1), urep=2, sharp=.7)
        wick = tube([(0, 0, .288), (.0012, 0, .305)], .0012, 3, 'match_dark', caps=True, up=(0, 1, 0))
        drips = []
        if q:
            for k in range(4):
                a = 1 + k * 1.4 + sx
                d = blob(.0045, 1, 'candle', scale=(1, 1, 3.2), disp=.2, seed=k)
                d.xf(Tr(cos(a) * .0172, sin(a) * .0172, .27 - k * .012))
                drips.append(d)
        fl = lathe([(0, .3), (.0075, .305), (.0115, .32), (.0088, .342), (.0035, .365), (0, .385)], S2(q, 10, 6), None, mat='flame')
        group = [cs, c, wick, fl] + drips
        xf(group, Tr(sx * .1, 0, 0))
        parts += group
    return parts

def bloom(q, R0, seed):
    R = random.Random(seed); parts = []
    rows = S2(q, (28, 22, 16, 10, 6), (9, 7, 4))
    for ri, n in enumerate(rows):
        for k in range(n):
            a = tau * k / n + ri * .4 + R.uniform(-.05, .05)
            L = R0 * (1.08 - S2(q, .155, .24) * ri) * R.uniform(.9, 1.1)
            W = L * S2(q, .16, .3) * R.uniform(.9, 1.2)
            elev = S2(q, .2 + .34 * ri, .25 + .5 * ri) + R.uniform(-.08, .08)
            s_ = 1.0 - .07 * ri; tint = (R.uniform(.94, 1.04) * s_, R.uniform(.9, 1.04) * s_ * (1 - .05 * ri), .85)
            ri_curve = ri * .5
            def f(u, v, L=L, W=W, el=elev, ri_curve=ri_curve):
                x = L * v
                y = W * sin(pi * (v * .85 + .12)) * (.5 - u) * 2
                z = .3 * L * sin(v * pi * .5) * (1 - .5 * v) + .16 * L * v * v * ri_curve
                return (x, y, z)
            p = sheet(1, 2, f, 'petal', eps=.0007, shade=lambda u, v, c=tint: c)
            p.xf(Rz(a) @ Ry(-elev))
            parts.append(p)
    c = blob(R0 * .36, 2, 'petal_center', scale=(1, 1, .62), disp=.28, nf=5.)
    c.xf(Tr(0, 0, R0 * .3))
    parts.append(c)
    return parts
def i_flowers(q):
    R = random.Random(91); parts = []
    seg = S2(q, 22, 10)
    vase = [(0, 0), (.052, 0), (.056, .006), (.06, .02), (.075, .06), (.078, .1), (.066, .155), (.04, .19), (.03, .215), (.034, .228), (.046, .24), (.043, .243), (.029, .226), (.024, .2), (0, .196)]
    parts.append(lathe(vase, seg, 'vase', urep=2, sharp=.92, uvfn=None))
    blooms = S2(q, ((0, 0, .54, 1.), (.105, .025, .47, .95), (-.1, .04, .49, .95), (.045, -.095, .44, .9), (-.05, -.085, .42, .9)),
                ((0, 0, .54, 1.), (.1, .03, .47, .95), (-.095, .04, .49, .95), (.04, -.09, .44, .9)))
    for k, (x, y, z, s) in enumerate(blooms):
        path = [(R.uniform(-.008, .008), R.uniform(-.008, .008), .19), (x * .4, y * .4, z * .55), (x * .9, y * .9, z * .9), (x, y, z - .012)]
        parts.append(tube(path, .0032, 5, 'stem_green', up=(1, 0, 0), caps=True))
        bl = bloom(q, .058 * s, k + 3)
        tiltx = math.atan2(y, max(.01, z)) * 2.4; tilty = math.atan2(x, max(.01, z)) * 2.4
        xf(bl, Tr(x, y, z) @ Ry(tilty) @ Rx(-tiltx))
        parts += bl
    for k in range(S2(q, 14, 4)):
        a = R.uniform(0, tau); h = R.uniform(.26, .44); rr = R.uniform(.03, .1)
        L = R.uniform(.075, .11)
        lf = leaf(L, L * .34, 'leaf_alt', nu=2, nv=S2(q, 4, 2), fold=.3, droop=.35, tip=.75, shade=lambda u, v, c=R.uniform(.8, 1.1): c)
        lf.xf(Tr(cos(a) * rr, sin(a) * rr, h) @ Rz(a) @ Ry(-R.uniform(.05, .7)))
        parts.append(lf)
    return parts

def i_offering_plate(q):
    seg = S2(q, 40, 20)
    sx, sy = .31, .15
    prof = [(0, 0), (.83, 0), (.86, .004), (.78, .014), (.74, .018), (.8, .024), (.97, .049), (1., .063), (.985, .068), (.95, .066), (.9, .056), (.86, .0505)]
    outer = lathe(prof, seg, 'tray', vr=(.72, 1.), sharp=.75, urep=2, uvfn=None)
    floor = lathe([(.86, .0505), (.75, .05), (.5, .05), (.25, .05), (0, .05)], seg, 'tray_floor', uvfn=lambda i, j, th, t, r, z: (.5 + .5 * r * cos(th), .5 + .5 * r * sin(th)), shade=lambda th, t, r, z: .86 + .14 * t)
    xf([outer, floor], Sc(sx, sy, 1))
    return [outer, floor]

def bun(q, R0, H, seed, tint=None):
    N = PLEATS; seg = S2(q, N * 4, N * 2)
    n = S2(q, 13, 6)
    prof = []
    for k in range(n + 1):
        t = k / n
        # dome from a slightly tucked foot up to the gathered knot
        if t < .12: r = R0 * (.84 + 1.3 * t); z = H * .34 * t / .12 * .5
        else:
            s = (t - .12) / .88
            r = R0 * (1.0) * sqrt(max(0., 1 - s ** 2.2)) ** 1.0
            z = H * (.17 + .83 * s ** .85)
        prof.append((max(r, R0 * .05) if k < n else 0, z))
    prof[-1] = (0, H * 1.0 - .002)
    def fn(i, j, th, t, r, z):
        amp = sstep(.2, .6, t)
        a = N * tau * i / seg
        d = abs(cos(a * .5)) ** .6
        return r * (1 + amp * (.17 * d - .07)), z + amp * H * .045 * (d - .5), .55 * t * t
    P = lathe(prof, seg, 'bun', fn=fn, uvfn=lambda i, j, th, t, r, z: (i / seg, t), shade=lambda th, t, r, z: .8 + .2 * min(1, t * 4))
    return P
def i_banh_bao(q):
    seg = S2(q, 28, 18)
    plate = lathe([(0, 0), (.058, 0), (.066, .005), (.1, .012), (.114, .02), (.1125, .023), (.097, .016), (.066, .0085), (0, .0075)], seg, 'plate_c', urep=2, sharp=.92,
                  vr=(.05, .95))
    parts = [plate]
    for k, (x, y, s) in enumerate(((-.043, -.03, 1.0), (.05, -.022, .96), (.005, .05, 1.02))):
        pad = prism(round_rect(.046, .046, .006, 1), [(0, 0), (0, .0007)], 'paperpad', 'paperpad', planar=(0, 0, .096, .096), sharp=.5, bottom=False)
        pad.xf(Tr(x, y, .0088) @ Rz(k * 1.1))
        b = bun(q, .0475 * s, .074 * s, k + 3)
        b.xf(Tr(x, y, .0105) @ Rz(k * 1.73))
        parts += [pad, b]
    return parts

def i_mi_quang(q):
    seg = S2(q, 30, 18)
    R0, H = .105, .078
    parts = [lathe(bowl_profile(R0, H, foot=.42, wall=.005), seg, 'bowl', urep=3, sharp=None)]
    broth = lathe([(.082, .043), (.05, .0425), (0, .042)], seg, 'broth', uvfn=lambda i, j, th, t, r, z: (.5 + .49 * r / .082 * cos(th), .5 + .49 * r / .082 * sin(th)))
    parts.append(broth)
    R = random.Random(101)
    loops = S2(q, 11, 4)
    for k in range(loops):
        t = k / max(1, loops - 1)
        ax = (.063 - .03 * t) * R.uniform(.9, 1.05); ay = (.056 - .03 * t) * R.uniform(.85, 1.05)
        z0 = .05 + .0165 * t; rot = R.uniform(0, tau); ph = R.uniform(0, tau); w = R.uniform(.0072, .009)
        n = S2(q, 22, 12); path = []
        for i in range(n + 1):
            th = tau * i / n; rr = 1 + .1 * sin(th * 3 + ph) + .05 * sin(th * 5 + ph * 2)
            x, y = ax * cos(th) * rr, ay * sin(th) * rr
            path.append((x * cos(rot) - y * sin(rot), x * sin(rot) + y * cos(rot), z0 + .0045 * sin(th * 2 + ph)))
        parts.append(tube(path, .0013, 4, 'noodle', caps=False, rh=w, up=(0, 0, 1), urep=2, rect=True, sharp=.7, shade=lambda a, t2, s=(.72 + .28 * t): s))
    for k, (a, rr, yaw, sc) in enumerate(((.5, .034, .5, .58), (2.5, .036, 2.3, .55), (4.4, .036, 4.8, .55))):
        s = shrimp(S2(q, 1, 0), sc, k + 21, curl=.86, antennae=False, bowl=True)
        xf(s, Tr(cos(a) * rr, sin(a) * rr, .066) @ Rz(yaw) @ Rx(.12 * sin(k * 2)))
        parts += s
    for k, (a, rr, yaw) in enumerate(((1.5, .052, .9), (3.5, .05, 2.9), (5.5, .052, 4.9))):
        p = pork_slice(.027, .0185, .0058, k + 31, q and 1)
        p.xf(Tr(cos(a) * rr, sin(a) * rr, .0742) @ Rz(yaw) @ Ry(R.uniform(-.14, .14)) @ Rx(R.uniform(-.14, .14)))
        parts.append(p)
    for k in range(S2(q, 11, 4)):
        a = R.uniform(0, tau); rr = R.uniform(.004, .05)
        L = R.uniform(.03, .048)
        lf = leaf(L, L * .32, 'leaf', nu=2, nv=S2(q, 3, 2), fold=.3, droop=.3, shade=lambda u, v, c=(R.uniform(.85, 1.15), R.uniform(1., 1.25), .8): c, eps=.0004)
        lf.xf(Tr(cos(a) * rr, sin(a) * rr, .082) @ Rz(R.uniform(0, tau)) @ Ry(R.uniform(-.25, .05)))
        parts.append(lf)
    for k in range(S2(q, 16, 5)):
        a = R.uniform(0, tau); rr = R.uniform(.01, .062)
        kk = kernel(0, .0058, k + 90)
        kk.xf(Tr(cos(a) * rr, sin(a) * rr, .0795 + R.uniform(-.002, .004)) @ Rz(R.uniform(0, tau)))
        parts.append(kk)
    # a shard of sesame cracker leaning on the rim
    cr = cracker_disc(q and 1, .043, 12)
    cr.xf(Tr(.073, -.012, .1) @ Ry(.98) @ Rz(.4))
    parts.append(cr)
    return parts

# Each pack is one GLB with its own atlas.
SOLID = lambda c, **k: p_solid(c, **k)
ATLASES = {
    'street': dict(size=1024, tiles={
        'water_label': (660, 256, p_label_water), 'note': (512, 240, p_note), 'cap': (128, 128, p_cap),
        'cap_flat': (64, 64, p_solid(0x1a5fa8, r=.4)), 'coin': (128, 128, p_coin), 'rubber': (32, 32, p_solid(0xa4552c, r=.65)),
    }, extras=dict(clear=((.8, .92, .98), .3, .08))),
    'food': dict(size=2048, tiles={
        'cracker': (512, 512, p_cracker), 'bun': (512, 256, p_bun), 'bowl': (384, 512, p_bowl()), 'pork': (384, 384, p_pork),
        'noodle': (128, 384, p_noodle), 'broth': (256, 256, p_broth), 'shrimp_body': (128, 384, p_shrimp_body), 'shrimp_head': (128, 128, p_shrimp_head),
        'shrimp_fan': (128, 128, p_fan), 'shrimp_eye': (16, 16, p_solid(0x0e0b0a, r=.12)), 'leaf': (256, 256, p_leaf(201, 0x2c6024, 0x4f8c36, 0x7fb04c)),
        'banana': (256, 512, p_banana), 'kernel': (128, 128, p_kernel), 'shell': (256, 128, p_shell), 'kraft': (384, 256, p_kraft),
        'plate_c': (128, 256, p_plate), 'amber': (128, 256, p_amber), 'fishlabel': (420, 192, p_fishlabel), 'stem': (64, 128, p_stem(0x6a8a3c, 0x90a95a)),
        'twine': (64, 128, p_twine), 'redstring': (64, 128, p_redstring), 'board': (256, 256, p_board), 'salt': (64, 64, p_jar_powder(0xf1eee6, 301)),
        'turmeric': (64, 64, p_jar_powder(0xd98f1c, 302)), 'jar_clay': (128, 128, p_solid(0xc9b48c, r=.45, amp=.05)), 'cap_red': (64, 64, p_solid(0xb5251a, r=.4)),
        'cap_flat': (64, 64, p_solid(0xe0d4b8, r=.5)), 'sachet_a': (256, 128, p_sachet(0xc23a24, 0xefb340, 'MUỐI')), 'sachet_b': (256, 128, p_sachet(0x2f7a3c, 0xefb340, 'BỘT NGHỆ')),
        'paperpad': (64, 64, p_paperpad),
    }, extras={}),
    'kitchen': dict(size=2048, tiles={
        'alu': (512, 256, p_alu), 'lid': (384, 192, p_lid), 'handle': (64, 128, p_solid(0x1c1a18, r=.5)), 'steel': (128, 128, p_steel),
        'bowl': (384, 512, p_bowl()), 'chopstick': (64, 128, p_solid(0x9a6a3a, r=.5)), 'bark': (384, 384, p_bark), 'endgrain': (256, 256, p_endgrain),
        'split': (256, 256, p_split), 'rope': (64, 128, p_rope), 'charcoal': (384, 384, p_charcoal), 'clay': (512, 512, p_clay), 'clay_mouth': (512, 512, p_clay_mouth),
        'clay_dark': (64, 64, p_solid(0x1f1612, r=.95)), 'grate': (256, 256, p_grate), 'ash': (128, 128, p_ash),
        'lighter': (128, 256, p_lighter), 'striker': (64, 64, p_striker), 'striker_side': (128, 64, p_striker), 'cap_flat_k': (64, 64, p_solid(0x1c1a18, r=.5)),
        'matchlabel': (256, 192, p_matchlabel), 'kraft_light': (64, 64, p_solid(0xc9a06e, r=.9)), 'match_inner': (64, 64, p_solid(0x8a6a44, r=.9)), 'match': (32, 128, p_match),
    }, extras={}),
    'altar': dict(size=2048, tiles={
        'lacquer': (768, 384, p_lacquer), 'lacquer_edge': (384, 128, p_lacquer), 'turned': (128, 512, p_turned), 'turned_plain': (128, 256, p_lacquer), 'carved': (1024, 192, p_carved),
        'cloth': (512, 512, p_cloth), 'brass': (256, 256, p_brass), 'censer': (384, 512, p_bowl(0x1f4596, 111, 5)), 'ash': (256, 256, p_ash), 'stick': (32, 256, p_stick),
        'candle': (128, 256, p_candle), 'petal': (128, 256, p_petal), 'petal_center': (64, 64, p_center), 'stem_green': (64, 128, p_stem(0x3f6a2c, 0x5f8a3a)),
        'leaf_alt': (256, 256, p_leaf(205, 0x234f22, 0x3e7a30, 0x68a048)), 'vase': (384, 512, p_bowl(0x2a5aa6, 121, 4)), 'tray': (384, 512, p_tray), 'tray_floor': (384, 384, p_tray_floor), 'match_dark': (16, 16, p_solid(0x161412, r=.9)),
    }, extras={'flame': True}),
}
ITEMS = {
    'street': dict(bottled_water=i_bottled_water, cash_drop=i_cash_drop),
    'food': dict(rice_noodles=i_rice_noodles, pork=i_pork, shrimp=i_shrimp, seasoning=i_seasoning, herbs=i_herbs, peanuts=i_peanuts,
                 sesame_cracker=i_sesame_cracker, banh_bao=i_banh_bao, mi_quang=i_mi_quang),
    'kitchen': dict(pot=i_pot, bowl_set=i_bowl_set, firewood=i_firewood, charcoal=i_charcoal, stove_frame=i_stove_frame, lighter=i_lighter),
    'altar': dict(altar_table=i_altar_table, incense=i_incense, candles=i_candles, flowers=i_flowers, offering_plate=i_offering_plate),
}

def to_object(name, parts, atlas, mats, coll, default_sharp=None):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap'); cl = bm.loops.layers.color.new('Col')
    for part in parts:
        vs = [bm.verts.new(p) for p in part.P]
        new_edges = set()
        for idx, uvs, tile in part.F:
            if len(set(idx)) < 3: continue
            try: f = bm.faces.new([vs[i] for i in idx])
            except ValueError: continue  # duplicate face at a degenerate pole
            f.smooth = True
            for loop, i, uv in zip(f.loops, idx, uvs):
                c = part.Col[i]
                loop[cl] = (min(1, c[0]), min(1, c[1]), min(1, c[2]), 1)
                if tile: loop[uvl].uv = atlas.uv(tile, uv[0], uv[1])
                else: loop[uvl].uv = (0, 0)
            new_edges.update(f.edges)
        if part.sharp is not None:
            for e in new_edges:
                if len(e.link_faces) == 2 and e.calc_face_angle(0.) > part.sharp:
                    e.smooth = False
    bm.to_mesh(me); bm.free()
    me.color_attributes.active_color_name = 'Col'
    me.materials.append(mats[parts[0].mat])
    ob = bpy.data.objects.new(name, me); coll.objects.link(ob)
    return ob

def export_pack(name):
    cfg = ATLASES[name]; atlas = Atlas(name, cfg['size'], cfg['tiles'])
    mats = {'atlas': make_materials(atlas)}
    if 'clear' in cfg['extras']: mats['clear'] = make_clear(f'{name}_clear', *cfg['extras']['clear'])
    if cfg['extras'].get('flame'): mats['flame'] = make_flame(f'{name}_flame')
    coll = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(coll)
    info = {}
    for item, fn in ITEMS[name].items():
        for lod, q in ((0, 1), (1, 0)):
            parts = fn(q)
            groups = {}
            for p in parts: groups.setdefault((p.node, p.mat), []).append(p)
            for (node, mat), ps in groups.items():
                to_object(f'{item}__lod{lod}__{node}__{mat}', ps, atlas, mats, coll)
    bpy.ops.object.select_all(action='DESELECT')
    for ob in coll.objects: ob.select_set(True)
    bpy.context.view_layer.objects.active = coll.objects[0]
    path = os.path.join(OUT, f'{name}.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=False, export_yup=True,
        export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT', export_image_format='AUTO',
        export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_cameras=False, export_lights=False, export_animations=False, export_extras=False,
        export_draco_mesh_compression_enable=False)
    return path

if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for pack in ATLASES:
        if ONLY and pack not in ONLY.split(','): continue
        p = export_pack(pack)
        print(f'[props] {pack}: {os.path.getsize(p)} bytes')
    with open(os.path.join(TMP, 'build-script.sha256'), 'w') as fh:
        fh.write(hashlib.sha256(open(__file__, 'rb').read()).hexdigest())
    print('[props] done')
