#!/usr/bin/env python3
"""Makes tileable surface textures: colour (_c), relief (_n) and gloss (_r).
   python3 textures.py SITE/tex [--size 1024] [--only wood,leather | --all]
Reads the .js and .html files next to the folder and makes only the kinds they use and don't have yet, so run it after
writing the model; look.py, click.py and export_glb.py also do that for you. --all makes every kind.
Colour maps are near-neutral, so the material's own colour tints them. Needs numpy and opencv-python-headless."""
import argparse, glob, os, re, sys, numpy as np, cv2
ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('--size', type=int, default=1024); ap.add_argument('--only', default=''); ap.add_argument('--all', action='store_true'); a = ap.parse_args()
KINDS = 'wood cloth knit leather plaster concrete stone brushed cast paper smudge marks'.split()
CALLS = dict(wood='wood|lacquered', cloth='fabric|velvet', leather='leather|skinLike', brushed='brushed|spun', cast='plastic|rubber', paper='leaf', marks='setWear')   # kit call -> texture; everything else uses smudge
def used():
    src = ''; root = os.path.dirname(os.path.abspath(a.out))
    for f in glob.glob(root + '/**/*.js', recursive=True) + glob.glob(root + '/**/*.html', recursive=True):
        if not re.search(r'/(kit|node_modules|vendor)[^/]*/', f.replace(os.sep, '/')): src += open(f, encoding='utf-8', errors='ignore').read()
    if not src: return set(KINDS)
    return {k for k in KINDS if k == 'smudge' or re.search(rf"""['"]{k}['"]""", src) or (k in CALLS and re.search(rf'\b({CALLS[k]})\(', src)) or (k == 'marks' and re.search(r'\bwear:', src))}
only = set(filter(None, a.only.split(','))) or (set(KINDS) if a.all else {k for k in used() if not os.path.isfile(f'{a.out}/{k}_c.jpg')})
want = lambda k: k in only
if not only: sys.exit()
N = a.size; K = N / 1024; os.makedirs(a.out, exist_ok=True)
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); rs = np.random.RandomState

def blur(im, sx, sy=None):
    sx *= K; sy = sx if sy is None else sy * K; p = min(N, int(3 * max(sx, sy)) + 2)
    return cv2.GaussianBlur(np.pad(im, p, 'wrap').astype(np.float32), (0, 0), max(sx, .3), sigmaY=max(sy, .3))[p:-p, p:-p]
def noise(seed, sx, sy=None): n = blur(rs(seed).randn(N, N), sx, sy); return (n - n.mean()) / n.std()
def fbm(seed, s, n=5): f = sum(noise(seed + i, s / 2 ** i) * .55 ** i for i in range(n)); return f / f.std()
def warp(im, dx, dy): p = int(96 * K); return cv2.remap(np.pad(im, p, 'wrap').astype(np.float32), xx + dx * K + p, yy + dy * K + p, cv2.INTER_LINEAR)
def cells(seed, count):
    """Distance to nearest and second-nearest point, tiling: scales, pebbles, cracks."""
    r = rs(seed); g = int(count ** .5); s = N / g; ox, oy = r.rand(g, g) * .8 + .1, r.rand(g, g) * .8 + .1; f1 = np.full((N, N), 1e9, np.float32); f2 = f1.copy(); ident = np.zeros((N, N), np.int32); cx, cy = (xx // s).astype(int), (yy // s).astype(int)
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            gx, gy = cx + i, cy + j; d = np.hypot((gx + ox[gy % g, gx % g]) * s - xx, (gy + oy[gy % g, gx % g]) * s - yy) / s; near = d < f1; f2 = np.where(near, f1, np.minimum(f2, d)); ident = np.where(near, (gy % g) * g + gx % g, ident); f1 = np.minimum(f1, d)
    return f1, f2, r.rand(g * g)[ident]
def save(name, colour, height, relief, gloss):
    if name in ('cloth', 'knit', 'leather'):      # these repeat many times over a lid or a seat, so no patch may stand out
        even = lambda im: im - blur(im, 34) + im.mean(); colour, height, gloss = even(colour), even(height), even(gloss)
    w = lambda im, s, q: cv2.imwrite(f'{a.out}/{name}{s}.jpg', np.clip(im * 255 + rs(1).rand(*im.shape) - .5, 0, 255).astype(np.uint8)[..., ::-1] if im.ndim == 3 else np.clip(im * 255 + rs(1).rand(N, N) - .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q])
    if colour.ndim == 2: colour = np.dstack([colour] * 3)
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * relief * K; dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * relief * K
    n = np.dstack([-dx, dy, np.ones_like(dx)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    w(colour, '_c', 88); w(n * .5 + .5, '_n', 88); w(np.clip(gloss, 0, 1), '_r', 84); print(name)

# Wood: slow colour bands and long fibres, bent by one shared drift, with open pores. Grain runs along x.
if want('wood'):
    drift = noise(9, 220, 60) * 7; ring = (yy / N * 13 + noise(3, 240, 70) * .7 + noise(6, 90, 24) * .12) % 1; late = np.clip((ring - .35) / .5, 0, 1) ** 1.6 * np.clip((1 - ring) / .07, 0, 1); fib = noise(1, 70, 1.1) * .55 + noise(2, 26, .7) * .45
    g = warp((.32 - late) * 2.3 + fib * .42 + noise(5, 120, 18) * .5, 0 * drift, drift); pore = warp(np.clip(noise(4, 16, .8) - 1.35, 0, 1), 0 * drift, drift)
    v = np.clip(.80 + g * .105 - pore * .24, 0, 1); save('wood', np.dstack([v, v ** 1.12, v ** 1.3]), g * .5 - pore * .7, .55, .5 + g * .07 + pore * .2)
# Woven cloth
if want('cloth'):
    t = 64; f = np.pi * t / N; over = (np.floor(xx * t / N) + np.floor(yy * t / N)) % 2
    wv = np.where(over > 0, np.abs(np.sin(xx * f)) ** .6 * (.75 + .25 * np.abs(np.cos(yy * f))), np.abs(np.sin(yy * f)) ** .6 * (.75 + .25 * np.abs(np.cos(xx * f)))); yarn = noise(41, 30, 1.4) * over + noise(42, 1.4, 30) * (1 - over)
    save('cloth', np.clip(.72 + wv * .25 + yarn * .045 + noise(43, 90) * .03, 0, 1), wv * 2.3 + yarn * .3, .7, .5 + yarn * .04)
# Knit: columns of V-shaped loops
if want('knit'):
    c = 24; u = (xx * c / N) % 1; w = (yy * c / N + np.abs(u - .5) * 1.1) % 1; loop = np.sqrt(np.clip(1 - (2 * w - 1) ** 2, 0, 1)) * np.clip(np.sin(np.pi * ((u * 2) % 1)), 0, 1) ** .5; loop = blur(loop, 1.2)
    save('knit', np.clip(.6 + loop * .38 + noise(45, 2) * .03, 0, 1), loop * 7 + noise(46, 1.6) * .35, .6, .55 + noise(47, 20) * .03)
# Leather: irregular pebbles with fine creases, polished on the high spots
if want('leather'):
    f1, f2, idn = cells(51, 2600); e = np.clip((f2 - f1) * 3.4, 0, 1) ** .6; big1, big2, _ = cells(52, 260); cre = np.clip((big2 - big1) * 9, 0, 1); hl = e * .8 + cre * .35 + noise(53, 1.4) * .05
    save('leather', np.clip(.70 + e * .22 + (idn - .5) * .05 + cre * .06 + noise(54, 120) * .03, 0, 1), blur(hl, .9) * 3.2, .6, .72 - e * .22 + noise(55, 60) * .05)
if want('plaster'):
    h = noise(61, 2.2) * .35 + noise(62, 7) * .5 + noise(63, 90) * 2.2; save('plaster', np.clip(.965 + noise(64, 110) * .012 + noise(65, 14) * .006, 0, 1), h, .32, .5 + noise(66, 40) * .04)
if want('concrete'):
    hole = np.clip(noise(71, 2.6) - 2.1, 0, 1); cl = fbm(72, 90); save('concrete', np.clip(.80 + cl * .055 + noise(73, 1) * .025 - hole * .25, 0, 1), noise(74, 1.6) * .3 + cl * .5 - hole * 5, .5, .5 + cl * .05 + hole * .3)
if want('stone'):
    cl = fbm(81, 80); wp = warp(cl, noise(82, 60) * 30, noise(83, 60) * 30); vein = np.exp(-np.abs(wp) * 10) * np.clip(.75 + noise(84, 90) * .4, 0, 1); s = np.clip(.93 + cl * .025, 0, 1) - vein * .33
    save('stone', np.clip(np.dstack([s, s * .99, s * .975]), 0, 1), noise(85, 60) * .1, .1, .46 + cl * .03 + vein * .1)
# Lines along x
if want('brushed'):
    line = noise(91, 160, .7) * .6 + noise(92, 60, 1.2) * .4; save('brushed', np.clip(.93 + line * .035, 0, 1), line, .16, .5 + line * .06 + noise(93, 80) * .04)
if want('cast'):
    save('cast', np.clip(.96 + noise(95, 3) * .01, 0, 1), noise(96, 1.7) * .6 + noise(97, 3.5) * .5, .45, .5 + noise(98, 50) * .02)
if want('paper'):
    save('paper', np.clip(.95 + noise(101, 1.2) * .012 + noise(102, 9) * .012, 0, 1), noise(103, 1.8) * .5 + noise(104, 12) * .6, .35, .5 + noise(105, 30) * .03)
# Smudge: no visible pattern, only the uneven gloss of something that has been handled
if want('smudge'):
    sm = fbm(111, 80) * .5 + warp(noise(112, 40, 3), noise(113, 90) * 40, noise(114, 90) * 40) * .28; save('smudge', np.full((N, N), 1.), sm * .05, .1, .48 + sm * .045)
# Marks, used only by the lived-in and worn levels. Red: scratches, green: fingerprints and wipes, blue: patchy dust.
if want('marks'):
    r = rs(120); cv = np.zeros((N, N), np.float32); fp = cv.copy()
    def stroke(im, pts, v, t):   # drawn nine times so it wraps
        for ox in (-N, 0, N):
            for oy in (-N, 0, N): cv2.polylines(im, [np.int32((pts + [ox, oy]) * 16)], False, float(v), t, cv2.LINE_AA, 4)
    for i in range(150):
        an = r.normal(.6, .7); L = (r.rand() ** 3 * 300 + 14) * K; q = np.linspace(0, 1, 12)[:, None]; st = r.rand(2) * N; stroke(cv, (st + q * L * [np.cos(an), np.sin(an)] + (q * (1 - q)) * r.normal(0, .12) * L * [-np.sin(an), np.cos(an)]).astype(np.float32), .25 + .75 * r.rand() ** 2, 1)
    for i in range(13):          # oval prints with ridges
        px, py = r.rand(2) * N; an = r.rand() * 3.14; X = (xx - px + N / 2) % N - N / 2; Y = (yy - py + N / 2) % N - N / 2; u = (X * np.cos(an) + Y * np.sin(an)) / (34 * K); w = (-X * np.sin(an) + Y * np.cos(an)) / (48 * K); d = np.hypot(u, w); fp = np.maximum(fp, np.clip((1 - d) * 4, 0, 1) * (.55 + .45 * np.sin((np.hypot(u, w + .5) * 34 * K + noise(130, 14) * .5) * 1.9 / K)) * (.35 + .65 * r.rand()))
    wipe = np.clip(warp(noise(131, 120, 9), noise(132, 120) * 50, noise(133, 120) * 50) - .6, 0, 1) * .3
    cv2.imwrite(f'{a.out}/marks_c.jpg', np.clip(np.dstack([.5 + fbm(134, 60) * .17 + noise(135, 1.5) * .05, np.maximum(fp, wipe), cv]) * 255, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 88]); print('marks')
