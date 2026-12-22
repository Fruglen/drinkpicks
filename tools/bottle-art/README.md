# 3D bottles made on request

Glen, December 20: "The picture just identifies the bottle, then now you go and go look for the bottle and do the 3D rendering of it. And you send it back to the person in the app, and you store it in a database. So anybody that scans that bottle, it just automatically shows the bottle on its own bar."

## How it works

1. **Phone** (`app/src/data/remote-bottles.ts`): a bottle on the bar with no brand picture in the app is asked for once (`request_bottle_art`). Its shelf spot shows a name plate with "3D bottle on its way".
2. **Database** (`supabase/migrations/20261220070000_bottle_art.sql`): table `bottle_art`, one row per bottle, keyed by the bottle name reduced the way the app does it (`canonical()` in `app/src/data/brand-bottles.ts`).
3. **Worker** (`worker.py`, run every hour by `.github/workflows/bottle-art.yml`): takes the waiting bottles, looks for a real front photo of that exact bottle, checks it, cuts it out, renders it in 3D in Blender (`bottle3d.py`), and stores the app picture (a see-through WebP 640 pixels tall) in `bottle_art`.
4. **Every phone** whose bar has that bottle picks it up on its next check (when the bar opens, when the app comes back, and every 10 minutes) and keeps a copy.

## Rules (Glen)

- Real photos of the real bottle only. A photo is used only if its name is that exact bottle (no other words that could mean another product, such as "Black Barrel", "18" or "Citron") and the bottle stands alone, upright and whole, on a plain light background. Anything else is skipped.
- A bottle with no clean photo is marked `not_found` and stays a name plate. It is looked for again a week later, when a phone asks.
- Free tools only: GitHub Actions (free on this public repository), Python, Pillow, NumPy, Blender.

## Where photos come from, in order

1. Web image search, the brand's own site first, then shops: only when the `BRAVE_SEARCH_KEY` secret is set (Brave Search API, free plan).
2. Open Food Facts (free, no key).
3. Wikimedia Commons (free, no key).

## Worker key (once, on the Mac)

The worker proves itself with a key. GitHub keeps the key; the database keeps only its SHA-256.

```bash
KEY=$(openssl rand -base64 32 | tr -d '/+=')
gh secret set BOTTLE_ART_TOKEN --repo Fruglen/drinkpicks --body "$KEY"
HASH=$(printf %s "$KEY" | shasum -a 256 | cut -d' ' -f1)
# In the Supabase SQL editor (or psql) of the Drinkpicks project:
#   insert into private.bottle_art_worker (token_hash) values ('<HASH>');
unset KEY
```

Optional: `gh secret set BRAVE_SEARCH_KEY --repo Fruglen/drinkpicks` (Brave Search API, free plan) finds many more bottles.

Until the migration is applied and the key is set, the hourly run finds nothing waiting and stops.

## Try one bottle by hand

```bash
python3 tools/bottle-art/worker.py --try "Woodinville Straight Bourbon Whiskey"
```

## Next

- Square and flask bottles (Jack Daniel's style): today every made bottle is built round. A side photo or a known-shape list would give the right cross-section (`n`, `d`).

## The app's own brand pictures

`publish_brand.py` stores the brand pictures that are built into the app (added since build 24) in the table too, so phones on an older version get them. Run it from the Actions page: bottle-art, Run workflow, tick "Store the app's own brand pictures". It skips the ones already stored, and stores at most 50 per run because the table takes 60 new bottles an hour. Bottles whose key also fits the brand's other bottles (for example Johnnie Walker Red) are left out.
