# Supabase (database, auth, storage)

- `migrations/`: SQL migrations, applied in file-name order.
  - `20261204120000_core_schema.sql`: every table for the features built so far, mirroring the
    app's local SQLite schema (`app/src/data/migrations.ts`), with Row Level Security on every table.
  - `20261204130000_private_helpers_and_delete_account.sql`: moves the sharing helpers into a
    `private` schema (not reachable through the API) and adds `delete_my_account()`.

## Live project

- Name `drinkpicks`, ref `qenfnyeyhumehwmhkgig`, region us-east-2, free plan ($0/month).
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

- Email confirmation is on. The app asks for the link to open `drinkpicks://sign-in`.
- Still to set (needs a Supabase CLI sign-in to the account that owns the project):
  Site URL `drinkpicks://sign-in` and redirect allow-list `drinkpicks://**`. Until then the
  link in the email confirms the address, then opens a page that does not load; the user goes
  back to the app and signs in.

## How it was tested

On the live project (inside a transaction that was rolled back): three test accounts, a profile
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
