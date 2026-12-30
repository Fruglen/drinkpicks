# Store bidding: end-to-end test

Runs the whole store flow against a **local** Supabase stack (it refuses any other address):
sign-up with the TABC permit check, Drinkpicks approval, a host sending a party list to nearby
stores, stores quoting, the host comparing and picking, live alerts over Realtime, the store
filling the order, rating, fees, team members, and a canceled party.

```sh
supabase start
supabase db reset
python3 supabase/tests/store-bidding/tabc_stand_in.py &          # port 8787
# functions.env: TABC_API_BASE=http://<docker network gateway>:8787/resource.json
supabase functions serve --env-file functions.env
cd supabase/tests/store-bidding && npm i @supabase/supabase-js@2
ANON_KEY=... SERVICE_ROLE_KEY=... node e2e.mjs
```

`tabc_stand_in.py` answers like TABC's open data endpoint (dataset 7hf9-qc9f) with test permits:
900001 and 900002 active package stores, 900003 a bar permit, 900004 expired, 900005 in Austin.
The geocoders aren't called: the test puts stores and the party on the map with SQL.

Last run: Dec 12, 2026, 87 checks passed (adds the host app read and the guest seeing the picked store).

## Store portal in a browser

`portal.mjs` drives the real portal (`stores/`) in headless Chrome against the same local stack:
email-code sign-in (code read from the local mail catcher), the permit check, the checkout-system
question, approval, a live party list, quoting with the $1 stepper and a bottle barcode, the full-screen
win, the register scan view, moving the order to picked up, earnings, settings, team, billing, alerts,
and phone and tablet layouts. Screenshots go to `SHOTS` (default `/tmp/portal-shots`).

The sign-in email must carry the 6-digit code. Point the local `magic_link` and `confirmation`
templates at `supabase/templates/store-sign-in.html`, then:

```sh
supabase db reset                       # permit 900001 must be free
npm i @supabase/supabase-js@2 playwright
CHROME=/path/to/chrome-headless-shell ANON_KEY=... SERVICE_ROLE_KEY=... node portal.mjs
```

Last run: Dec 12, 2026, 44 checks passed.

## Guest invite page

`guest-page.mjs` opens docs/i as the e2e guest after a pick and checks the Where to buy card (store, status, pickup time in the party's time zone, the guest's bottles at the store's prices, directions, call). Last run: Dec 12, 2026, passed with no page errors.
