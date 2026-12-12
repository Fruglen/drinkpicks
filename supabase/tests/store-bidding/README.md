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

Last run: Dec 12, 2026, 84 checks passed.
