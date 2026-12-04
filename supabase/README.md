# Supabase (database, auth, storage)

- `migrations/`: SQL migrations, applied in file-name order.
  - `20261204120000_core_schema.sql`: every table for the features built so far, mirroring the
    app's local SQLite schema (`app/src/data/migrations.ts`), with Row Level Security on every table.
  - `20261204130000_private_helpers_and_delete_account.sql`: moves the sharing helpers into a
    `private` schema (not reachable through the API) and adds `delete_my_account()`.

## Live project

- Name `drinkpicks`, ref `wtwsgpeluvzedixeaarl`, region us-east-1, free plan ($0/month), in the
  same Supabase account and organization as Legacy of Faith (Dec 4, 2026). The app points here.
- An older `drinkpicks` project (ref `qenfnyeyhumehwmhkgig`) sits in another account. It is not
  used and is left alone for now.
- Applied with `supabase link` + `supabase db push`. The database password is in
  `.env.supabase.local` at the repo root (git-ignored).
- Both migrations are applied. Security advisor: one expected warning, `delete_my_account()` is
  callable by signed-in users on purpose (it deletes only the caller's own account).
- `functions/`: Edge Functions (AI, Instacart list). Milestone 3.

## Rules in the schema

- Every user-owned row has `user_id = auth.uid()`. Users read and write only their own rows.
- A bar can be read by others only when the owner sets visibility to `friends` (accepted
  friends) or `public`, and only bottles marked visible and not deleted.
- `catalog_bottle` is shared and read-only from the app.
- Texas rules: no price, cart, order or payment tables for alcohol. `party_extra` is for food,
  ice, mixers, cups and venue only, paid outside the app through Venmo or Cash App.

## Sign-in

Email sign-in (Supabase Auth, email provider). A `profile` row is made for each new account by
the `on_auth_user_created` trigger. Sign in with Apple and Google come before App Store
submission (TICKETS.md, A1).

- Email and password, minimum 8 characters. Email confirmation is on.
- Site URL `drinkpicks://sign-in`, redirect allow-list `drinkpicks://**` (set through the
  Management API). The confirm link in the email opens the app.
- Emails use Supabase's built-in sender: about 2 emails an hour, fine for testing. Add custom
  SMTP before TestFlight testers sign up.

## How it was tested

On the live project `wtwsgpeluvzedixeaarl`: RLS on all 17 tables, helpers not callable by
anonymous users, `delete_my_account()` deletes the caller (rolled back). Earlier, on the old
project (inside a transaction that was rolled back): three test accounts, a profile
row made for each, a friend sees a Friends-only bar, a stranger does not, and
`delete_my_account()` removes the user and every row they own.

Before that:
The migration was run on a throwaway local Postgres with a stub `auth` schema, then checked
with three users (owner, friend, stranger): owner sees all; friend sees only visible bottles
once the owner picks Friends and the friendship is accepted; stranger sees nothing until Public;
nobody can write another user's rows; anonymous visitors see nothing.

## Keys

The app needs only the project URL and the publishable (anon) key, in `app/.env.local`:

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
```

Server secrets (Gemini, Instacart) are set by Glen with `supabase secrets set`, never in git.

## Barcode products (Open Food Facts)

- `barcode_product`: our copy of drink products (barcode, name, brand, category, size). Anyone can read it.
- `barcode_miss`: barcodes nobody has. Not asked again for one day.
- Edge function `barcode-lookup`: our table first, then the Open Food Facts product API. Saves what it finds.
- Edge function `barcode-sync`: pulls new drink products from Open Food Facts. Needs the `x-cron-secret` header.
- Cron job `barcode-sync-daily` runs at 09:17 UTC. The secret and project URL live in Supabase Vault.
- Data license: Open Database License (ODbL). The app shows the credit after a scan.

## Community (share links, crowd lists, trending)

- `shared_party` and `shared_party_item`: parties a host chose to share. Read only through `get_shared_party(token)`.
- `drink_vote`, `drink_rating`: keyed by a random device key, not a person.
- `drink_signal`: anonymous counts (drink, event, party type, crowd, city, guest range). Feeds `trending_drinks` and later a prediction model.
- `content_report`, `user_block`: safety. Three reports from different people hide an item right away.
- Signed-in only: `browse_public_lists`, `copy_public_list`, `record_drink_signals`, `trending_drinks`, `top_hosts`.
- Open to the web page (anon): `get_shared_party`, `vote_shared_item`, `rate_shared_item`, `report_shared_party`.

## Usage analytics

- `app_event`: screen views and key actions under a random install id. No names, emails or drink lists.
- `log_events(events)`: the only way in (max 50 per call). The app skips it when the user turns stats off.
- Cron job `app-event-cleanup` deletes events older than 13 months.
- Dashboard: `node tools/analytics-dashboard.mjs 28` writes `tools/out/analytics.html` (bar use vs party use).
  It uses your Supabase CLI sign-in, so run `supabase login` first if it asks.

## Moderation: Review reports screen

Glen checks reports every day (Apple expects action within 24 hours).

- In the app: Settings, Account, **Review reports**. The row shows only for admin accounts.
- Each reported list (or host) shows the reasons, notes and drinks, with **Hide** and **Dismiss**.
  - Hide: hidden from everyone, reports closed as `actioned`.
  - Dismiss: reports closed as `dismissed`. If three reports had hidden it automatically, it shows again.
- Migration `20261204210000_report_review.sql`: `private.app_admin` (not reachable through the API),
  `am_i_admin()`, `admin_open_reports()`, `admin_resolve_report(kind, target, action)`.
  The two admin functions refuse anyone not in `private.app_admin`.
- Make an account admin (after that person has signed in once):

```sql
insert into private.app_admin (user_id) select id from auth.users where email = '<email>';
```

## App Review demo accounts

- The reviewer account: its email is only in `app-store/REVIEW-NOTES.local.md` (git-ignored). Glen sets the
  password with `node tools/set-demo-password.mjs` (reads the demo email from the local notes file, hidden prompt, never saved). Has the public list "Game night for 10".
- `samples@drinkpicks.invalid`: no password, cannot sign in. Owns two sample crowd lists in Houston
  so the reviewer can try Report, Hide and Block.
