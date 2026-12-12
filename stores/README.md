# Drinkpicks for Stores

The liquor-store side of Drinkpicks: a static web app (no build step) for desktop, tablet and phone.
Stores sign in with an emailed code, prove their TABC permit, see party lists near them, quote live,
and fill won orders. At the register, staff open **Scan at register** and scan one barcode per bottle
into whatever checkout system they use, or print the pick list.

Everything the portal does goes through the `store-signup` and `store-api` edge functions; it never
writes tables directly. `config.js` holds the public project URL and anon key.

## Before it goes live (needs Glen's yes)

1. Apply `supabase/migrations/20261212120000_store_bidding.sql` and deploy `store-signup`, `store-api`,
   `party-quotes` and `invite-public`.
2. Auth email: Supabase's built-in mailer only sends to project team members, so set up custom SMTP
   (Resend has a free tier). Set the **Magic link** template to `supabase/templates/store-sign-in.html`
   (6-digit code). Set **Confirm signup** to `supabase/templates/confirm-signup.html`: it keeps the
   confirm link the app's email sign-up needs and adds the code for new stores.
   Store notices and admin alerts are sent by the edge functions, not Auth: set the function secrets
   `RESEND_API_KEY`, `EMAIL_FROM` and `STORE_ADMIN_EMAIL`.
3. Add `stores/` to the site on Vercel, for example at `/stores`. The page needs this CSP:
   `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; font-src 'self';
   connect-src 'self' https://*.supabase.co wss://*.supabase.co; media-src 'self' blob:`
   (camera scanning uses `getUserMedia`, which needs HTTPS).
4. Add a Drinkpicks admin to `private.app_admin` so someone can approve stores.

## Scanning

Barcodes are drawn with JsBarcode (MIT, vendored) as UPC-A, EAN-13 or EAN-8 by length, else Code 128.
Most register scanners read them from a bright screen; some older laser scanners don't read screens,
so the printed pick list carries the same barcodes. Turn screen brightness up at the counter.
