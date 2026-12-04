# Supabase (database, auth, storage)

- `migrations/`: SQL migrations, applied in file-name order.
  - `20261204120000_core_schema.sql`: every table for the features built so far, mirroring the
    app's local SQLite schema (`app/src/data/migrations.ts`), with Row Level Security on every table.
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

## How it was tested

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
