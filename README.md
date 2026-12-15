# SHAKH — شاخ

Kurdish-first multi-merchant delivery PWA for restaurants, supermarkets, butcher & poultry shops, groceries, captains and customers.

## Stack
- Next.js App Router + TypeScript + Tailwind CSS
- Supabase Auth, PostgreSQL, RLS, RPCs and Realtime-ready data model
- Vercel deployment
- PWA manifest and offline app shell

## Local setup
1. Copy `.env.example` to `.env.local`.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy anon key).
3. Run `npm install`, then `npm run dev`.
4. Use `npm run typecheck` and `npm run build` before deployment.

Never put the Supabase service-role key, Google OAuth client secret, or Resend API key in browser variables or commit secrets.

## Supabase
Migrations are in `supabase/migrations`. The initial owner account is promoted only when Supabase Auth verifies `sardar.xano59@gmail.com`. Create/sign up with that email and verify it; then the database trigger provisions the super-admin profile and wallet.

## Google sign-in
The login page uses Supabase OAuth with the PKCE callback at `https://daim-post.online/auth/callback`.

1. In Google Cloud Console, create an OAuth Client ID for a **Web application** and configure the OAuth consent screen.
2. In Google Cloud, add this exact **Authorized redirect URI** (replace with your own Supabase project URL if different): `https://zafspwzqxxddbfmtjziq.supabase.co/auth/v1/callback`.
3. In Supabase Dashboard → Authentication → Providers → Google, enable Google and enter the Google OAuth Client ID and Client Secret. Save these credentials only in Supabase.
4. In Supabase Dashboard → Authentication → URL Configuration → Redirect URLs, allow `https://daim-post.online/auth/callback` (or `https://daim-post.online/**`).
5. Test Google sign-in on the production domain. If the Google consent screen is in Testing mode, add your Google account as a test user.

The Google Client Secret must never be placed in `NEXT_PUBLIC_*` variables or committed to Git.

## Profile and captain onboarding

- Users can edit their own full name and phone from `/dashboard/profile`; role changes are not user-editable.
- Captain applications are submitted from the profile page and reviewed by the super-admin at `/dashboard/admin/captain-applications`.
- `shakh` captains can be assigned to any eligible order on the platform.
- `merchant` captains are bound to exactly one approved merchant and the database prevents assigning them orders for another merchant.
- Manual super-admin assignment of the generic captain role creates a SHAKH-wide captain profile by default. Scoped store captains must use the merchant-specific approval flow.

## Business rules
- All prices and wallet values are integer IQD.
- The platform receives 200 IQD from a 1,000 IQD delivery fee; the captain receives the remaining 800 IQD.
- Merchant commission is configurable per merchant category by the super-admin. New orders snapshot the rate.
- Wallet top-ups are requests, not payments. The wallet is internal accounting only.
- FastPay/FIB payouts are manual off-platform payments and are marked paid only by the super-admin after verification.
- SHAKH Store product management is restricted to the super-admin.
- Checkout is one merchant per order in the initial release.

## Deployment
Connect this Git repository to Vercel and set the environment variables in the Vercel project settings. Attach `daim-post.online` only after the Vercel project is linked and DNS verification is complete.

## Official TikTok publishing (SHAKH Store)

The super-admin dashboard includes an official-account publishing composer at `/dashboard/admin/tiktok`. It supports a product photo or an uploaded MP4/MOV/WebM video and sends the complete product details (title, description, price, store name, and the exact Shakh product URL) through TikTok's Content Posting API.

### One-time provider setup

1. Register a Web app in TikTok for Developers and add **Login Kit** and **Content Posting API**.
2. Enable **Direct Post** in the Content Posting API product and request the `user.info.basic` and `video.publish` scopes.
3. Register this exact Login Kit redirect URI: `https://daim-post.online/api/tiktok/callback`.
4. Verify the `daim-post.online` domain (or the media URL prefix) for Content Posting API URL-pull media. The API fetches images and videos through `https://daim-post.online/api/tiktok/media`.
5. Add the following server-only environment variables to Vercel (Production, Preview, and Development as appropriate):
   - `TIKTOK_CLIENT_KEY`
   - `TIKTOK_CLIENT_SECRET`
   - `TIKTOK_REDIRECT_URI=https://daim-post.online/api/tiktok/callback`
   - `TIKTOK_TOKEN_ENCRYPTION_KEY` — generate a 32-byte key with `openssl rand -base64 32`.
6. Apply the additive migration `supabase/migrations/202612150001_shakh_tiktok_official_integration.sql`. It creates a separate encrypted-integration table and a dedicated video-media bucket; it does not alter products, orders, wallets, commissions, or existing merchant records. A manual rollback script is provided at `supabase/rollback/202612150001_shakh_tiktok_official_integration.rollback.sql`; it deletes any uploaded TikTok video assets, so review before using.
7. Sign in as an active super-admin, open **Dashboard → TikTok**, and connect the official Shakh Store TikTok account. The OAuth access and refresh tokens are encrypted before they are stored.

### Publishing safeguards

- The composer fetches the latest creator information before showing privacy and interaction settings. Privacy has no preselected value; the super-admin must choose it.
- Each post requires a deliberate confirmation. Product price, store name, and link are assembled server-side from the product record so the link is not silently omitted from the caption.
- Videos are temporarily stored in the dedicated `tiktok-media` bucket (up to 100 MB per file) and served through the verified Shakh media route.
- Until TikTok approves the app's Content Posting API audit, direct posts are restricted to private viewing. Public publishing requires TikTok's review and approval.
- This integration uses the existing product image field for photo posts. Video posts use a separately uploaded video asset in the TikTok composer; the existing product schema is not changed to add a video column.

Never put the TikTok client secret, access token, refresh token, or encryption key in a `NEXT_PUBLIC_*` variable or commit them to Git.

## Email notifications (Resend)
The `send-wallet-email` Supabase Edge Function is deployed with JWT verification enabled. Add these secrets in Supabase Dashboard → Edge Functions → Secrets:
- `RESEND_API_KEY` — a newly rotated Resend API key
- `RESEND_FROM_EMAIL` — a sender on the verified `daim-post.online` domain
- `SHAKH_ADMIN_EMAIL` — `sardar.xano59@gmail.com`
- `SHAKH_ALLOWED_ORIGIN` — `https://daim-post.online`

The Resend sender domain must be verified before delivery succeeds. Never commit these secrets.

## Vercel environment variables
Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for Production, Preview and Development. These are client-safe values; do not add a service-role key to Vercel's public variables.
