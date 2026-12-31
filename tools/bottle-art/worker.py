"""Makes the 3D bottles that phones ask for (Glen, December 20).

A phone whose bar has a bottle with no 3D bottle asks for one (public.request_bottle_art). This worker:
  1. takes the waiting bottles from Supabase (bottle_art_claim, with the worker key);
  2. looks for a real front photo of that exact bottle: the app's own drinks library, then
     Open Food Facts, then Wikimedia Commons (all free);
  3. keeps a photo only if its name is that bottle and the bottle stands alone on a plain light
     background, upright and whole (so it cuts out cleanly);
  4. cuts it out, renders it in 3D with Blender (bottle3d.py, round bottles), trims it to the app's
     picture (a see-through WebP 640 pixels tall) and hands it back (bottle_art_finish).
A bottle with no clean photo is marked not_found and stays a name plate: never a stand-in bottle.

Free tools only: Python, Pillow, NumPy, Blender, GitHub Actions.

A photo a person sent with "Make it 3D" is tried first: the phone has already cut the bottle out, and it is
used only when the name can be read on the label (Tesseract).

  python3 worker.py --fill 8       asks for the next popular bottles nobody has asked for yet (no key needed)
  python3 worker.py --waiting      prints waiting=<n> (no key needed)
  python3 worker.py                makes the waiting bottles (needs BOTTLE_ART_TOKEN)
  python3 worker.py --try "Name"   looks for one bottle and writes the picture to ./out, nothing sent
"""
import argparse
import base64
import difflib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
import urllib.parse
import urllib.request

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = 40_000_000
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
UA = "Drinkpicks-bottle-art/1.0 (+https://github.com/Fruglen/drinkpicks)"

# ---------- names: the same rules as the app (src/data/brand-bottles.ts) ----------

def _ts_words(var):
    src = open(os.path.join(ROOT, "app", "src", "data", "brand-bottles.ts"), encoding="utf-8").read()
    m = re.search(r"const %s = new Set\(\s*\((.*?)\)\.split" % var, src, re.S)
    return set(" ".join(re.findall(r"'([^']*)'", m.group(1))).split())

FILLER = _ts_words("FILLER")
NEUTRAL = _ts_words("NEUTRAL")
# Words a shop or photo title adds that say nothing about which bottle it is.
PAGE_WORDS = set("buy online shop store price sale delivery delivered order bottle bottles png jpg jpeg image photo front "
                 "product products com www total more reviews review spirits liquor wine beer ml cl l oz".split())


def canonical(name):
    s = unicodedata.normalize("NFKD", name.lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = re.sub(r"['’]", "", s)
    s = re.sub(r"\b\d+(\.\d+)?\s*(ml|cl|l|oz|ltr|liter|litre)\b", " ", s)
    s = re.sub(r"\b(?:[1-9]\d*(\.\d+)?|0\.\d*[1-9]\d*)\s*%(\s*(abv|vol))?", " ", s)
    s = re.sub(r"\b\d+(\.\d+)?\s*proof\b", " ", s)
    s = re.sub(r"\b(abv|alc|vol|by)\b", " ", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return " ".join(w for w in s.split() if w and w not in FILLER)


def same(a, b):
    return a == b or a + "s" == b or a == b + "s"


def names_this_bottle(key, title, web=False):
    """True when the title is this exact bottle: all of its words, and nothing that says another product."""
    ours = key.split()
    words = canonical(title).split()
    if not ours or not all(any(same(x, w) for x in words) for w in ours):
        return False
    allowed = NEUTRAL | (PAGE_WORDS if web else set())
    return all(any(same(x, w) for w in ours) or x in allowed for x in words)


# ---------- fetching ----------

def get(url, data=None, headers=None, limit=15_000_000, timeout=30):
    if not url.startswith("https://"):
        raise ValueError("https only")
    req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        body = r.read(limit + 1)
    if len(body) > limit:
        raise ValueError("too big")
    return body


def supabase_settings():
    cfg = open(os.path.join(ROOT, "docs", "p", "config.js"), encoding="utf-8").read()
    j = json.loads(cfg[cfg.index("{"): cfg.rindex("}") + 1])
    return os.environ.get("SUPABASE_URL", j["url"]).rstrip("/"), os.environ.get("SUPABASE_ANON_KEY", j["anonKey"])


def rpc(name, args):
    url, key = supabase_settings()
    body = json.dumps(args).encode()
    out = get(f"{url}/rest/v1/rpc/{name}", data=body, headers={"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    return json.loads(out or b"null")


# ---------- finding photos ----------

def _off_photo(code, photo):
    m = re.match(r"^([a-z]{2,3})\.(\d+)$", photo or "")
    if not m or not re.match(r"^\d{8,14}$", code):
        return None
    c = code.zfill(13) if len(code) > 8 else code
    path = f"{c[:3]}/{c[3:6]}/{c[6:9]}/{c[9:]}" if len(code) > 8 else code
    return f"https://images.openfoodfacts.org/images/products/{path}/front_{m.group(1)}.{m.group(2)}.full.jpg"


def from_drinks_library(key, name):
    """The app's own drinks library (Open Food Facts photos by barcode): no search service needed."""
    out = []
    with open(os.path.join(ROOT, "app", "assets", "data", "drinks.tsv"), encoding="utf-8") as f:
        for line in f:
            if line.startswith("#"):
                continue
            c = line.rstrip("\n").split("\t")
            if len(c) < 7 or not c[5] or not c[6] or not names_this_bottle(key, f"{c[1]} {c[0]}"):
                continue
            for code in c[5].split(","):
                url = _off_photo(code, c[6])
                if url:
                    out.append((url, f"https://world.openfoodfacts.org/product/{code}"))
                    break
    return out


def from_open_food_facts(key, name):
    q = urllib.parse.quote(name)
    data = json.loads(get(f"https://search.openfoodfacts.org/search?q={q}&page_size=30&fields=code,product_name,brands,image_front_url"))
    data = {"products": data.get("hits", [])}
    out = []
    if os.environ.get("BOTTLE_ART_DEBUG"):
        for p in data.get("products", [])[:15]:
            brands = p.get("brands")
            brands = " ".join(brands) if isinstance(brands, list) else brands
            print(f"    off: {brands!r} {p.get('product_name')!r} front={bool(p.get('image_front_url'))}", flush=True)
    for p in data.get("products", []):
        brands = p.get("brands") or ""
        title = f"{' '.join(brands) if isinstance(brands, list) else brands} {p.get('product_name') or ''}"
        img = p.get("image_front_url")
        if img and names_this_bottle(key, title):
            out.append((img.replace(".400.jpg", ".full.jpg"), f"https://world.openfoodfacts.org/product/{p.get('code')}"))
    return out


def from_commons(key, name):
    q = urllib.parse.quote(f"{name} bottle")
    data = json.loads(get("https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6"
                          f"&gsrsearch={q}&gsrlimit=20&prop=imageinfo&iiprop=url|mime&iiurlwidth=1400"))
    out = []
    for p in (data.get("query") or {}).get("pages", {}).values():
        title = re.sub(r"^File:|\.[a-z]+$", "", p.get("title", ""), flags=re.I)
        info = (p.get("imageinfo") or [{}])[0]
        if info.get("mime") in ("image/jpeg", "image/png", "image/webp") and names_this_bottle(key, title, web=True):
            out.append((info.get("thumburl") or info.get("url"), info.get("descriptionurl")))
    return out


# ---------- cutting out and checking a photo ----------

def _components(mask):
    """Sizes of the 4-connected parts of a small mask, biggest first, and the biggest part's mask."""
    h, w = mask.shape
    seen = np.zeros_like(mask)
    parts = []
    for y0, x0 in zip(*np.nonzero(mask)):
        if seen[y0, x0]:
            continue
        stack = [(y0, x0)]
        seen[y0, x0] = True
        pts = []
        while stack:
            y, x = stack.pop()
            pts.append((y, x))
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and not seen[yy, xx]:
                    seen[yy, xx] = True
                    stack.append((yy, xx))
        parts.append(pts)
    parts.sort(key=len, reverse=True)
    return parts


def cut_out(img):
    """The bottle on a see-through background, or (None, why) when the photo is not clean enough."""
    img = img.convert("RGBA")
    w, h = img.size
    if h < 500:
        return None, "photo too small"
    a = np.asarray(img).astype(np.int16)
    rgb, alpha = a[:, :, :3], a[:, :, 3]
    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    border_alpha = np.concatenate([alpha[0], alpha[-1], alpha[:, 0], alpha[:, -1]])
    if (border_alpha < 20).mean() > 0.9:
        fg = alpha > 127  # already cut out
    else:
        med = np.median(border, axis=0)
        if med.mean() < 170:
            return None, "background not light"
        if (np.abs(border - med).max(axis=1) < 30).mean() < 0.85:
            return None, "background not plain"
        cand = np.abs(rgb - med).max(axis=2) < 30
        bg = np.zeros_like(cand)
        bg[0], bg[-1], bg[:, 0], bg[:, -1] = cand[0], cand[-1], cand[:, 0], cand[:, -1]
        while True:  # grow the background inward from the edges
            n = bg.copy()
            n[1:] |= bg[:-1]
            n[:-1] |= bg[1:]
            n[:, 1:] |= bg[:, :-1]
            n[:, :-1] |= bg[:, 1:]
            n &= cand
            if (n == bg).all():
                break
            bg = n
        fg = ~bg
    # Check the shape on a small copy: one bottle, upright, whole, filling the photo.
    step = max(1, h // 300)
    small = fg[::step, ::step]
    parts = _components(small)
    if not parts:
        return None, "nothing found"
    if len(parts) > 1 and len(parts[1]) > 0.15 * len(parts[0]):
        return None, "more than one thing in the photo"
    keep = np.zeros_like(small)
    ys, xs = zip(*parts[0])
    keep[list(ys), list(xs)] = True
    y0, y1, x0, x1 = min(ys), max(ys), min(xs), max(xs)
    bh, bw = y1 - y0 + 1, x1 - x0 + 1
    if y0 == 0 or y1 == small.shape[0] - 1 or x0 == 0 or x1 == small.shape[1] - 1:
        return None, "bottle cut off at the edge"
    if not 1.8 <= bh / bw <= 7:
        return None, "not a bottle shape"
    if bh < 0.6 * small.shape[0]:
        return None, "bottle too small in the photo"
    if keep[y0:y1 + 1, x0:x1 + 1].mean() < 0.45:
        return None, "shape too thin"
    box = keep[y0:y1 + 1, x0:x1 + 1]
    mirror = box[:, ::-1]
    iou = (box & mirror).sum() / max(1, (box | mirror).sum())
    if iou < 0.85:
        return None, "bottle not straight on"
    # Full size: keep only the main bottle and smooth the edge a little.
    big = np.kron(keep, np.ones((step, step), dtype=bool))[:h, :w]
    mask = fg & np.pad(big, ((0, max(0, h - big.shape[0])), (0, max(0, w - big.shape[1]))))
    out = img.copy()
    from PIL import ImageFilter
    out.putalpha(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7)))
    return out.crop(Image.fromarray((mask * 255).astype(np.uint8)).getbbox()), None


def app_picture(rgba):
    """Trims to the bottle and sizes it to 640 pixels tall: what the app's 3D bar builds from."""
    a = np.asarray(rgba)[:, :, 3] > 127
    ys, xs = np.nonzero(a)
    rgba = rgba.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    w, h = rgba.size
    rgba = rgba.resize((max(1, round(w * 640 / h)), 640), Image.LANCZOS)
    buf = io.BytesIO()
    rgba.save(buf, "WEBP", quality=90, alpha_quality=100, exact=True, method=6)
    return buf.getvalue()


def render_3d(cutout):
    """The bottle rendered in 3D by Blender (round bottles), or the cutout itself if Blender is missing or fails."""
    blender = shutil.which("blender")
    if not blender:
        return cutout
    with tempfile.TemporaryDirectory() as t:
        src, out = os.path.join(t, "cutout.png"), os.path.join(t, "render.png")
        cutout.save(src)
        cmd = [blender, "-b", "--factory-startup", "--python", os.path.join(HERE, "bottle3d.py"), "--",
               "--cutout", src, "--out", out, "--size", "810x1012", "--samples", "200", "--transparent", "--exposure", "0"]
        try:
            subprocess.run(cmd, check=True, timeout=900, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return Image.open(out).convert("RGBA")
        except Exception as e:  # noqa: BLE001
            print(f"  blender failed ({e}); using the cutout", flush=True)
            return cutout


def height_m(category, size_ml):
    c = (category or "").lower()
    if c in ("beer", "cider", "seltzer") and (size_ml or 355) <= 500:
        return 0.23
    s = size_ml or 750
    if s <= 200:
        return 0.17
    if s <= 400:
        return 0.23
    if s <= 800:
        return 0.3
    if s <= 1100:
        return 0.33
    return 0.38


def make(key, name, category=None, size_ml=None):
    """(webp bytes, source page, None) for this bottle, or (None, None, why)."""
    why = "no photo with this exact name"
    for source in (from_drinks_library, from_open_food_facts, from_commons):
        try:
            found = source(key, name)
        except Exception as e:  # noqa: BLE001
            print(f"  {source.__name__}: {e}", flush=True)
            continue
        print(f"  {source.__name__}: {len(found)} photos named as this bottle", flush=True)
        for img_url, page in found[:12]:
            try:
                img = Image.open(io.BytesIO(get(img_url)))
                img.load()
            except Exception:  # noqa: BLE001
                continue
            cut, why = cut_out(img)
            print(f"  {source.__name__}: {img_url[:90]} -> {why or 'clean'}", flush=True)
            if cut is None:
                continue
            return app_picture(render_3d(cut)), page, None
    return None, None, why


# ---------- a person's own photo ----------

def label_words(img):
    """The words Tesseract reads on a bottle, or None when Tesseract is missing."""
    if not shutil.which("tesseract"):
        return None
    flat = Image.new("RGB", img.size, (255, 255, 255))
    flat.paste(img, mask=img.getchannel("A"))
    flat = flat.convert("L").resize((round(img.width * 1800 / img.height), 1800), Image.LANCZOS)
    png = io.BytesIO()
    flat.save(png, "PNG")
    words = set()
    for mode in ("11", "6"):
        r = subprocess.run(["tesseract", "stdin", "stdout", "--psm", mode], input=png.getvalue(), capture_output=True, timeout=120)
        words |= set(re.findall(r"[a-z0-9]{3,}", canonical(r.stdout.decode("utf-8", "replace"))))
    return words


def label_names_it(key, words):
    """True when a telling word of the bottle's name is on the label. Label lettering reads badly, so close is enough."""
    telling = [w for w in key.split() if len(w) >= 4 and w not in NEUTRAL] or [w for w in key.split() if len(w) >= 3]
    return any(difflib.SequenceMatcher(None, w, x).ratio() >= 0.8 for w in telling for x in words)


def make_from_photo(key, photo):
    """(webp bytes, None) from a photo a person sent, or (None, why)."""
    try:
        img = Image.open(io.BytesIO(base64.b64decode(photo)))
        if img.format != "PNG":
            return None, "photo: not a PNG"
        img = img.convert("RGBA")
    except Exception:  # noqa: BLE001
        return None, "photo: could not be opened"
    words = label_words(img)
    if words is None:
        return None, "photo: no label reader"
    if not label_names_it(key, words):
        return None, "photo: the name could not be read on the label"
    cut, why = cut_out(img)
    if cut is None:
        return None, f"photo: {why}"
    return app_picture(render_3d(cut)), None


# ---------- filling the list a little every hour ----------

STORE_LIMIT = 3000  # pictures are about 100 KB each: keeps the free database well under its size limit


def popular():
    """Bottles worth having in 3D, best known first: the cognac list, then drinks people have photographed most."""
    seen = set()
    items = json.load(open(os.path.join(ROOT, "app", "src", "data", "cognacs.json"), encoding="utf-8"))["items"]
    names = [(i["n"], i["k"], None) for i in items]
    rows = []
    with open(os.path.join(ROOT, "app", "assets", "data", "drinks.tsv"), encoding="utf-8") as f:
        for line in f:
            c = line.rstrip("\n").split("\t")
            # A brand, a barcode and a photo: these are the ones the free sources can make.
            if line.startswith("#") or len(c) < 7 or not (c[1] and c[5] and c[6]):
                continue
            # Wine and soft drinks last: many are region names, not one bottle.
            late = c[2] in ("Wine", "Non-alcoholic", "Other")
            # The brand belongs in the name: "Cidre doux" alone is no particular bottle.
            name = c[0] if any(same(x, w) for x in canonical(c[1]).split() for w in canonical(c[0]).split()) else f"{c[1]} {c[0]}"
            rows.append((late, -len(c[5].split(",")), name, c[2], int(c[3]) if c[3].isdigit() else None))
    names += [(n, k, s) for _, _, n, k, s in sorted(rows, key=lambda r: r[:3])]
    for name, kind, size in names:
        key = canonical(name)
        if key in seen or not re.match(r"^[a-z0-9]+( [a-z0-9]+){1,11}$", key) or len(key) > 80 or len(name) > 120:
            continue
        seen.add(key)
        yield key, name, kind, size


def app_has(key):
    """True for a bottle whose picture is built into the app."""
    words = key.split()
    return any(all(any(same(x, w) for x in words) for w in b.split()) and all(x in NEUTRAL or any(same(x, w) for w in b.split()) for x in words)
               for b in _brand_names())


def _brand_names(cache=[]):  # noqa: B006
    if not cache:
        src = open(os.path.join(ROOT, "app", "src", "data", "brand-bottles.ts"), encoding="utf-8").read()
        cache.extend(k for k in (canonical(n) for n in [n for names in re.findall(r"\bnames: \[([^\]]*)\]", src) for n in re.findall(r"'([^']*)'", names)]) if k)
    return cache


def known_keys():
    url, key = supabase_settings()
    out, step = set(), 1000
    while True:
        rows = json.loads(get(f"{url}/rest/v1/bottle_art?select=key&order=key&limit={step}&offset={len(out)}",
                              headers={"apikey": key, "Authorization": f"Bearer {key}"}))
        out |= {r["key"] for r in rows}
        if len(rows) < step:
            return out


def fill(n):
    """Asks for the next popular bottles, only when no person is waiting."""
    if int(rpc("bottle_art_waiting", {}) or 0):
        return 0
    known = known_keys()
    if len(known) >= STORE_LIMIT:
        print("the list is full", file=sys.stderr)
        return 0
    asked = 0
    for key, name, kind, size in popular():
        if asked >= n:
            break
        if key in known or app_has(key):
            continue
        if rpc("request_bottle_art", {"p_key": key, "p_name": name, "p_category": kind, "p_size_ml": size}) is None:
            break
        print(f"  asked for {name}", file=sys.stderr)
        asked += 1
    return asked


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--waiting", action="store_true")
    ap.add_argument("--fill", type=int, metavar="N")
    ap.add_argument("--try", dest="try_name")
    ap.add_argument("--limit", type=int, default=8)
    a = ap.parse_args()
    if a.fill:
        print(f"filled={fill(a.fill)}")
        return
    if a.waiting:
        try:
            n = int(rpc("bottle_art_waiting", {}) or 0)
        except Exception as e:  # noqa: BLE001
            print(f"cannot reach the waiting list: {e}", file=sys.stderr)
            n = 0
        print(f"waiting={n}")
        return
    if a.try_name:
        key = canonical(a.try_name)
        webp, page, why = make(key, a.try_name)
        os.makedirs("out", exist_ok=True)
        if webp:
            open(os.path.join("out", key.replace(" ", "-") + ".webp"), "wb").write(webp)
        print(json.dumps({"key": key, "found": bool(webp), "page": page, "why": why}))
        return
    token = os.environ["BOTTLE_ART_TOKEN"]
    for row in rpc("bottle_art_claim", {"p_token": token, "p_limit": a.limit}) or []:
        key, name = row["key"], row["name"]
        print(f"{key}: {name}", flush=True)
        webp, page, why, mine = None, None, None, False
        try:
            photo = rpc("bottle_photo_get", {"p_token": token, "p_key": key})
        except Exception:  # noqa: BLE001  (before the bottle_photo migration)
            photo = None
        if photo:
            webp, photo_why = make_from_photo(key, photo)
            mine = bool(webp)
            print(f"  a person's photo -> {photo_why or 'clean'}", flush=True)
        if not webp:
            webp, page, why = make(key, name, row.get("category"), row.get("size_ml"))
            why = photo_why if photo else why
        if webp:
            if mine:
                rpc("bottle_art_from_photo", {"p_token": token, "p_key": key})
            rpc("bottle_art_finish", {"p_token": token, "p_key": key, "p_status": "done", "p_image_webp": base64.b64encode(webp).decode(),
                                      "p_h": height_m(row.get("category"), row.get("size_ml")), "p_n": 2, "p_d": 1,
                                      "p_source_page": page, "p_note": None})
            print("  done", flush=True)
        else:
            rpc("bottle_art_finish", {"p_token": token, "p_key": key, "p_status": "not_found", "p_note": why})
            print(f"  not found: {why}", flush=True)


if __name__ == "__main__":
    main()
