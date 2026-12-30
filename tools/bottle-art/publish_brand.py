"""Puts the app's own brand bottle pictures in the bottle_art table, so phones on an older version
(which do not have them built in) get the same real bottle.

  python3 publish_brand.py --dry-run     shows what would be stored; needs no key
  python3 publish_brand.py --limit 50    stores the ones not stored yet (needs BOTTLE_ART_TOKEN)

Run it from the Actions page (bottle-art, "publish_brand"). The table takes at most 60 new bottles an
hour from one address, so run it again later when it says some are left.
"""
import argparse
import base64
import json
import os
import re
from pathlib import Path

from worker import canonical, get, rpc, supabase_settings

ROOT = Path(__file__).resolve().parents[2]
ENTRY = re.compile(
    r"^  '?([a-z0-9-]+)'?: \{ image: require\('\.\./\.\./assets/bottles/([a-z0-9-]+\.webp)'\), h: ([\d.]+), n: ([\d.]+), d: ([\d.]+), "
    r"names: \[((?:'[^']*'(?:, )?)+)\](, must: .+?)? \},$", re.M)


def entries():
    """The brand pictures added since build 24, each with the key phones ask for."""
    sources = dict(re.findall(r"^\| b-([a-z0-9-]+)\.webp \| .*? \| (\S+) \|$", (ROOT / "design-kit/images/brand-bottles/SOURCES.md").read_text(), re.M))
    for slug, file, h, n, d, names, must in ENTRY.findall((ROOT / "app/src/data/brand-bottles.ts").read_text()):
        if slug not in sources:
            continue  # the first pictures: every version of the app has them
        name = re.findall(r"'([^']*)'", names)[0]
        # A bottle that needs an extra word ("Johnnie Walker" + "red") would show for the whole brand by key alone.
        yield {"slug": slug, "name": name, "key": canonical(name), "skip": bool(must), "h": float(h), "n": float(n), "d": float(d),
               "image": ROOT / "app/assets/bottles" / file, "source": sources[slug]}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--dry-run", action="store_true")
    p.add_argument("--limit", type=int, default=50)
    a = p.parse_args()
    every = list(entries())
    todo = [e for e in every if not e["skip"]]
    print(f"{len(every)} brand pictures; {len(every) - len(todo)} left out because their key also fits the brand's other bottles: "
          + ", ".join(e["slug"] for e in every if e["skip"]))
    assert len({e["key"] for e in todo}) == len(todo), "two bottles share a key"
    if a.dry_run:
        for e in todo:
            print(f"{e['key']:40} {e['image'].stat().st_size:7} bytes  h {e['h']}  {e['source'][:70]}")
        return
    token = os.environ["BOTTLE_ART_TOKEN"]
    url, key = supabase_settings()
    rows = json.loads(get(f"{url}/rest/v1/bottle_art?select=key,status", headers={"apikey": key, "Authorization": f"Bearer {key}"}))
    done = {r["key"] for r in rows if r["status"] == "done"}
    todo = [e for e in todo if e["key"] not in done]
    stored = 0
    for e in todo[: a.limit]:
        if rpc("request_bottle_art", {"p_key": e["key"], "p_name": e["name"]}) is None:
            print("the table takes no more new bottles this hour")
            break
        ok = rpc("bottle_art_finish", {"p_token": token, "p_key": e["key"], "p_status": "done", "p_image_webp": base64.b64encode(e["image"].read_bytes()).decode(),
                                       "p_h": e["h"], "p_n": e["n"], "p_d": e["d"], "p_source_page": e["source"], "p_note": "brand picture built into the app"})
        print(e["key"], "stored" if ok else "NOT stored")
        stored += bool(ok)
    print(f"stored {stored}, left {len(todo) - stored}")


if __name__ == "__main__":
    main()
