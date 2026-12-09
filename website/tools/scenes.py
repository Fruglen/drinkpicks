# Builds the site's bottle images from the brands' own packshots.
# Input:  website/art/cutouts/<key>.webp  (bottle cut out from the brand's website photo)
# Output: website/assets/img/photos/<name>.webp
# Run:    python3 website/tools/scenes.py   (needs Pillow + numpy)
import os, random
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'art', 'cutouts')
OUT = os.path.join(HERE, '..', 'assets', 'img', 'photos')
os.makedirs(OUT, exist_ok=True)

# Real-world bottle heights in cm, so bottles sit at true relative size.
CM = {
    'hennessy': 24, 'jw-black': 29, 'jw-blue': 29.5, 'jw-double': 29, 'jw-green': 29, 'jw-gold': 29,
    'jack': 24.5, 'makers': 24, 'jameson': 29, 'hibiki': 22, 'greygoose': 32, 'bombay': 28,
    'patron': 21, 'bacardi': 31, 'veuve': 30.5, 'moet': 30.5, 'aperol': 31, 'baileys': 27,
    'penfolds': 31, 'woodford': 23.5, 'tanqueray': 26, 'absolut': 28.5, 'havana': 30,
    'diplomatico': 24, 'madre': 30, 'campari': 31, 'lamarca': 31, 'mionetto': 31,
    'glenfiddich': 29, 'delmaguey': 30,
}
BG = np.array([20, 13, 15], float)          # site background #140D0F
WARM = np.array([255, 196, 128], float)      # backlight
BRASS = np.array([197, 162, 107], float)

_cache = {}
def bottle(k):
    if k not in _cache:
        _cache[k] = Image.open(os.path.join(SRC, k + '.webp')).convert('RGBA')
    return _cache[k]

def gauss(W, H, cx, cy, sx, sy):
    y, x = np.mgrid[0:H, 0:W]
    return np.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2) / 2)

def to_img(a):
    rng = np.random.default_rng(7)
    a = a + rng.normal(0, 1.6, a.shape)       # fine grain, no banding
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')

def wall(W, H, top=(30, 19, 21), bottom=(12, 8, 9)):
    t = np.linspace(0, 1, H)[:, None, None]
    a = np.array(top, float) * (1 - t) + np.array(bottom, float) * t
    return np.repeat(a, W, axis=1)

def vignette(a, s=0.55):
    H, W, _ = a.shape
    v = gauss(W, H, W / 2, H / 2, W * 0.62, H * 0.75)
    return a * ((1 - s) + s * v)[..., None]

def place(canvas, k, cx, floor, h, shade=0.95, refl=0.0, shadow=True):
    """Stand bottle k with its base centred at (cx, floor), h px tall."""
    im = bottle(k)
    w = max(1, round(im.width * h / im.height))
    b = im.resize((w, round(h)), Image.LANCZOS)
    if shade != 1:
        r, g, bl, al = b.split()
        b = Image.merge('RGBA', [c.point(lambda v: v * shade) for c in (r, g, bl)] + [al])
    x, y = round(cx - w / 2), round(floor - h)
    if shadow:
        sh = Image.new('L', canvas.size, 0)
        arr = (gauss(canvas.width, canvas.height, cx, floor, w * 0.42, max(3, h * 0.012)) * 200).astype(np.uint8)
        sh = Image.fromarray(arr, 'L')
        dark = Image.new('RGBA', canvas.size, (0, 0, 0, 0)); dark.putalpha(sh)
        canvas.alpha_composite(dark)
    if refl > 0:
        r = b.transpose(Image.FLIP_TOP_BOTTOM)
        fade = np.linspace(refl, 0, r.height) ** 1.6
        fade[int(r.height * 0.22):] = 0
        al = np.array(r.split()[3], float) * fade[:, None]
        r.putalpha(Image.fromarray(al.astype(np.uint8), 'L'))
        r = r.filter(ImageFilter.GaussianBlur(1.2))
        canvas.alpha_composite(r, (x, round(floor) + 1))
    canvas.alpha_composite(b, (x, y))
    return (x, y, x + w, round(floor))

def row(keys, x0, x1, ppc, gap_cm=2.2):
    """Centres for keys spread evenly between x0 and x1 at ppc px per cm."""
    ws = [bottle(k).width * CM[k] * ppc / bottle(k).height for k in keys]
    total = sum(ws) + gap_cm * ppc * (len(keys) - 1)
    free = (x1 - x0) - total
    gap = gap_cm * ppc + (free / (len(keys) - 1) if len(keys) > 1 and free > 0 else 0)
    x = x0 + (max(0, free) if len(keys) == 1 else 0) / 2
    out = []
    for w in ws:
        out.append(x + w / 2); x += w + gap
    return out

def shelf_layer(a, y, x0, x1, depth=16):
    """Dark wood shelf whose front edge sits at y, with a thin brass lip."""
    a[y:y + depth, x0:x1] = np.array([16, 10, 11], float)
    a[y:y + 2, x0:x1] = BRASS * 0.75
    a[y + 2:y + 4, x0:x1] = BRASS * 0.25
    n = max(0, min(40, a.shape[0] - (y + depth)))
    if n:
        under = gauss(x1 - x0, n, (x1 - x0) / 2, 0, (x1 - x0) * 0.8, 14)
        a[y + depth:y + depth + n, x0:x1] *= (1 - 0.6 * under)[..., None]
    return a

def backlight(a, xs, floor, hs, power=0.55, spread=0.55):
    """Warm halo behind each bottle plus a low strip light along the shelf."""
    H, W, _ = a.shape
    L = np.zeros((H, W))
    for cx, h in zip(xs, hs):
        L = np.maximum(L, gauss(W, H, cx, floor - h * 0.42, h * spread * 0.34, h * 0.42))
    y = np.arange(H)[:, None]
    strip = np.where(y < floor, np.exp(-((floor - y) / (max(hs) * 0.35)) ** 2), 0) * 0.55
    L = np.clip(np.maximum(L * power, strip * power), 0, 1)
    return a + (WARM * 0.55 - a) * L[..., None]

def save(img, name, q=82):
    img.convert('RGB').save(os.path.join(OUT, name + '.webp'), quality=q, method=6)
    print(name, img.size)

# ---------- 3:4 tiles, one bottle each ----------
def tile(k, W=720, H=960, name=None, fill=0.74):
    a = wall(W, H, (34, 21, 23), (14, 9, 10))
    im = bottle(k)
    h = H * fill
    if im.width * h / im.height > W * 0.7:
        h = W * 0.7 * im.height / im.width
    floor = H * 0.865
    a = backlight(a, [W / 2], floor, [h], power=0.5, spread=0.75)
    a[int(floor):] = a[int(floor):] * 0.55 + np.array([10, 6, 7]) * 0.45
    a[int(floor):int(floor) + 2] = BRASS * 0.35
    a = vignette(a, 0.45)
    c = to_img(a)
    place(c, k, W / 2, floor, h, refl=0.22)
    save(c, name or ('b-' + k))

ALL = list(CM)
for k in ALL:
    tile(k)
# The Don Julio site has no plain packshot; use its own Blanco ad, cropped to the bottle.
Image.open(os.path.join(SRC, 'donjulio-tile.webp')).convert('RGB').resize((720, 960), Image.LANCZOS).save(os.path.join(OUT, 'b-donjulio.webp'), quality=82, method=6)
# Lens on /bar: Jack Daniel's at the lens aspect (354:560)
tile('jack', 708, 1120, 'lens-jack', fill=0.78)

# ---------- Johnnie Walker five (compare slide + showcase), 3:2 ----------
def jw():
    W, H = 1500, 1000
    keys = ['jw-green', 'jw-gold', 'jw-blue', 'jw-double', 'jw-black']
    a = wall(W, H)
    floor = H * 0.95
    ppc = (H * 0.89) / 29.5
    xs = row(keys, W * 0.06, W * 0.94, ppc, 1)
    hs = [CM[k] * ppc for k in keys]
    a = backlight(a, xs, floor, hs, power=0.45, spread=0.7)
    a = shelf_layer(a, int(floor), 0, W, 50)
    a = vignette(a, 0.35)
    c = to_img(a)
    boxes = [place(c, k, x, floor, h, refl=0.0) for k, x, h in zip(keys, xs, hs)]
    save(c, 'scene-jw')
    for k, (x0, y0, x1, y1) in zip(keys, boxes):
        print('  tagbox', k, 'x=%.1f w=%.1f y1=%.1f y2=%.1f' % ((x0 + x1) / 2 / W * 100, (x1 - x0) / W * 100 + 2, y0 / H * 100 - 1, y1 / H * 100))
jw()

# ---------- Lit back bar, two shelves ----------
def backbar(W, H, rows, name, top_pad=0.06):
    a = wall(W, H, (26, 16, 18), (10, 7, 8))
    n = len(rows)
    band = H * (1 - top_pad) / n
    placements = []
    for i, keys in enumerate(rows):
        floor = H * top_pad + band * (i + 1) - 20
        ppc = band * 0.8 / 32
        xs = row(keys, W * 0.04, W * 0.96, ppc, 2.0)
        hs = [CM[k] * ppc for k in keys]
        a = backlight(a, xs, floor, hs, power=0.5, spread=0.6)
        a = shelf_layer(a, int(floor), 0, W, 20)
        placements.append((keys, xs, floor, hs))
    a = vignette(a, 0.4)
    c = to_img(a)
    for keys, xs, floor, hs in placements:
        for k, x, h in zip(keys, xs, hs):
            place(c, k, x, floor, h, shade=0.93, refl=0.12)
    save(c, name)

backbar(1600, 900, [
    ['bombay', 'tanqueray', 'greygoose', 'absolut', 'campari', 'aperol', 'baileys', 'bacardi', 'havana', 'diplomatico'],
    ['hennessy', 'jw-black', 'jameson', 'glenfiddich', 'hibiki', 'makers', 'woodford', 'jack', 'patron', 'delmaguey'],
], 'scene-backbar')
backbar(1800, 1013, [
    ['penfolds', 'lamarca', 'mionetto', 'veuve', 'moet', 'campari', 'aperol', 'baileys', 'madre', 'delmaguey', 'patron'],
    ['jw-gold', 'jw-double', 'jw-blue', 'woodford', 'makers', 'jack', 'hennessy', 'diplomatico', 'havana', 'bacardi', 'absolut'],
], 'scene-restock')

# ---------- Party table under string lights ----------
def party():
    W, H = 1600, 1000
    a = wall(W, H, (24, 14, 18), (12, 8, 10))
    rnd = random.Random(3)
    # string lights: two sagging strands, out-of-focus bulbs
    for strand in range(2):
        y0 = H * (0.08 + 0.1 * strand)
        for i in range(26):
            x = W * (i + 0.5 + rnd.uniform(-0.2, 0.2)) / 26
            y = y0 + H * 0.07 * np.sin(np.pi * ((x / W * 2) % 1)) + rnd.uniform(-6, 6)
            r = rnd.uniform(16, 30) * (1.3 if strand else 1)
            col = np.array([255, 205, 140], float) * rnd.uniform(0.85, 1)
            g = gauss(W, H, x, y, r, r) * rnd.uniform(0.35, 0.6)
            a += (col - a) * g[..., None]
    # table top
    top = int(H * 0.74)
    t = np.linspace(0, 1, H - top)[:, None, None]
    a[top:] = np.array([44, 28, 24], float) * (1 - t) + np.array([16, 10, 10], float) * t
    a[top:top + 2] = BRASS * 0.45
    keys = ['lamarca', 'campari', 'veuve', 'patron', 'moet', 'aperol', 'havana', 'mionetto']
    floor = top + 70
    ppc = H * 0.6 / 31
    xs = row(keys, W * 0.1, W * 0.9, ppc, 4)
    hs = [CM[k] * ppc for k in keys]
    a = backlight(a, xs, floor, hs, power=0.3, spread=0.8)
    a = vignette(a, 0.4)
    c = to_img(a)
    for k, x, h in zip(keys, xs, hs):
        place(c, k, x, floor, h, refl=0.25)
    save(c, 'scene-party')
party()

# ---------- About: three bottles, 4:5 ----------
def trio():
    W, H = 960, 1200
    keys = ['veuve', 'greygoose', 'patron']
    a = wall(W, H, (34, 21, 23), (12, 8, 9))
    floor = H * 0.84
    ppc = H * 0.6 / 32
    xs = row(keys, W * 0.12, W * 0.88, ppc, 2.5)
    hs = [CM[k] * ppc for k in keys]
    a = backlight(a, xs, floor, hs, power=0.5, spread=0.7)
    a[int(floor):] = a[int(floor):] * 0.5
    a[int(floor):int(floor) + 2] = BRASS * 0.35
    a = vignette(a, 0.45)
    c = to_img(a)
    for k, x, h in zip(keys, xs, hs):
        place(c, k, x, floor, h, refl=0.22)
    save(c, 'scene-about')
trio()

# ---------- Pour clip bottle: upright, mouth at the top edge ----------
b = bottle('hennessy')
h = 1024; w = round(b.width * h / b.height)
b.resize((w, h), Image.LANCZOS).save(os.path.join(HERE, '..', 'assets', 'img', 'pour-bottle.webp'), quality=88, method=6)
print('pour-bottle', (w, h))
