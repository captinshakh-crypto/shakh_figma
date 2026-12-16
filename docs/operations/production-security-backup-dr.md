# SHAKH Production Security, Backup & Disaster-Recovery Assessment

**Assessment date:** 2026-12-15  
**Repository:** https://github.com/captinshakh-crypto/shakh_figma  
**Production canonical host:** https://www.daim-post.online  
**Supabase project:** Shakh Delivery (`zafspwzqxxddbfmtjziq`)  
**Vercel project:** shakh-figma

> This is an evidence-based assessment and operating plan, not a certification. A control is marked verified only when it was directly inspected or an automated test actually ran. No production database mutation, restore, deployment, key rotation, or RLS change was performed during this assessment.

## 1. Current infrastructure facts

| Control | Verified state | Notes |
|---|---|---|
| Supabase project | ACTIVE_HEALTHY | PostgreSQL 17.12 |
| Supabase organization plan | Free | Read from the organization details |
| Public-schema tables | 39 | Read-only catalog query |
| Public-schema tables with RLS enabled | 39 / 39 | This verifies the RLS flag, not correctness of each policy |
| SECURITY DEFINER functions | 69 | 56 executable by authenticated, 1 by anon, 13 not executable by either role |
| Storage buckets | 3 | Details below |
| Vercel plan | Hobby | Confirmed from linked deployment context |
| Latest production deployment | READY | commit `8e5e3f14a4116e273fc62a8495fdb59eadfaf84f` |
| Vercel runtime log retention | 1 hour on current plan | A 24-hour runtime-log query was rejected by the plan retention limit |
| Current automated backup evidence | Not verified | Supabase Free does not include automatic daily database backups |

### Production deployment and domain

The latest production deployment is READY and has the aliases `daim-post.online` and `www.daim-post.online`. The apex host responds with a 308 redirect to the canonical `www` host; the canonical home page returned HTTP 200 during the live check.

The currently active deployment is:
- Deployment ID: `dpl_BEur2bDrX2cFs7ySCaX7WtxGJmgS`
- Commit: `8e5e3f14a4116e273fc62a8495fdb59eadfaf84f`
- Branch: `main`
- State: `READY`

A previous production deployment exists and was marked by Vercel as a rollback candidate:
- Deployment ID: `dpl_3CSgsVhFtiZEEkGBxonRXHxNrCzx`
- Commit: `14dfda0ed2aa31e9b35d4cb095f2f5e65f9c8729`

This confirms a prior deployment record exists; it does not prove that a rollback has been rehearsed or that the previous application behaves correctly with current database state.

## 2. Security findings

### 2.1 Database and RLS

**Positive evidence**
- All 39 tables in the public schema had Row Level Security enabled.
- Wallet ledger read policy inspected: a user can read their own ledger rows; Super Admin access is explicitly checked.
- The `shakh_store_locations` table has RLS enabled and no direct policies. The current design appears to expose this information through privileged RPC functions. Do not add a broad table policy without confirming intended access.

**RLS write-path review (read-only):**
- Catalog privilege checks confirm that the `authenticated` role has table-level INSERT/UPDATE/DELETE grants on several public tables, but grants alone do not bypass RLS. In the inspected sensitive-table policies, `wallets` and `wallet_ledger` are owner/Super-Admin read-only; no direct authenticated ledger insert/update/delete policy was found. `orders` has participant/available-captain SELECT scope and no direct INSERT/UPDATE/DELETE policy in the reviewed policy set, so order creation/status changes rely on guarded functions.
- The products table has an important additional control: `products_protect_moderation_fields` is a BEFORE UPDATE trigger that restores approval status, reviewer fields, rejection reason, SHAKH Store flag, merchant owner, and merchant commission to their old values for non-Super-Admin users. This blocks merchant-side direct UPDATE from self-approving a pending post or altering those protected fields. The product owner policies also bind changes to the approved merchant owner.
- `merchant_profiles` writes are Super-Admin-controlled in the inspected policy set; public reads are limited to approved records. `notifications` read/update scope is limited to the current user's own rows.

**RLS write-path finding (financial workflow — high priority):**
- `payout_requests` had an authenticated INSERT policy that only checked `requester_user_id = auth.uid()` and pending status. This bypassed the campaign ownership, full-available-referral-balance, initialized-wallet, and general-wallet checks in `request_wallet_payout`.
- `payout_requests` also had a Super-Admin UPDATE policy. The current Admin dashboard does not use direct table UPDATE for settlement; it calls `admin_mark_payout_paid`, which atomically debits the wallet, writes the ledger entries, records the 75/25 split, and marks the request paid. Leaving direct UPDATE open would allow payout status fields to be changed without that accounting transaction.
- `wallet_topup_requests` had an owner INSERT policy that checked only the owner ID and pending status. That bypassed `request_wallet_topup`'s receipt existence/path validation, and it allowed the same valid receipt object path to be attached to multiple requests. `review_wallet_topup` checks that an object exists under the user's folder, but without receipt-path uniqueness the same proof could otherwise be reviewed more than once.
- Application review confirmed the customer Wallet page creates top-ups through `request_wallet_topup`, creates referral payouts through `request_wallet_payout`, and the Admin dashboard reviews top-ups/payouts through `review_wallet_topup` and `admin_mark_payout_paid`. The existing UI does not require direct INSERT/UPDATE on these two request tables.
- Read-only production preflight found **0 payout rows, 0 pending payout requests, 0 pending top-up requests, and 13 historical top-up rows**. Of those top-ups, 7 have non-null receipt paths (all 7 unique) and 6 are legacy rows without receipt paths. No existing rows need cleanup before applying a unique partial index on non-null receipt paths.
- **Prepared migration (branch only; not applied):** `supabase/migrations/202612150002_harden_financial_request_write_paths.sql`. It drops the direct INSERT policies for both request tables, drops the direct Super-Admin UPDATE policy on payout requests, revokes table INSERT/UPDATE privileges from `anon` and `authenticated`, adds a unique partial index on non-null top-up receipt paths, and adds a per-user/per-receipt advisory lock plus duplicate-receipt rejection to the existing top-up RPC. It reasserts authenticated-only execution for the trusted RPCs. The payout settlement formula and existing `admin_mark_payout_paid` accounting behavior are preserved.
- The prepared migration has **not** been applied to Production or any database. It must first be reviewed and tested in an isolated staging database, with regression tests confirming the Wallet and Admin screens continue to use the RPCs and all role scopes remain correct. Then it requires a separate explicit production approval.


**Items requiring remediation review**
1. Supabase Security Advisor flags 56 SECURITY DEFINER functions as executable by the authenticated role. The full function definitions for all 56 were retrieved and source-reviewed in this assessment. The presence of SECURITY DEFINER is not, by itself, proof of a vulnerability: admin functions generally verify `is_super_admin()` and user-scoped functions verify `auth.uid()`, active app role, assignment, or ownership. Remaining work is runtime role-matrix testing and formal sign-off; no blanket grant revocation was made.
2. `public.increment_product_views(uuid[])` is executable by anon and authenticated. Its current body only increments approved, available products, which is consistent with a public view counter. It does not visibly cap the number of supplied IDs or limit repeat calls. Proposal: retain public product-view functionality but introduce a strict batch-size limit and abuse controls (for example, request throttling) after verifying the frontend batch size. Do not revoke anon access blindly.
3. Supabase Auth leaked-password protection is disabled. Proposal: enable it in Auth password/security settings, then test signup, password change, and reset flows.
4. `pg_net` is installed in the public schema. This is an Advisor warning, not proof of an exploitable flaw. Review its extension dependencies and scheduled jobs before planning a supported move.
5. The Auth initialization-plan Advisor finding on `account_deletion_requests` is a performance warning. It is not a permission bypass.

**Focused SECURITY DEFINER review (read-only; no SQL changes):**
- Full function bodies were reviewed for the order/checkout, captain delivery assignment and location, wallet top-up/payout/settlement, merchant delivery-zone ownership, account requests, Super Admin controls, and the operations payment/incident functions.
- The inspected functions consistently require `auth.uid()` and then verify the active app role, assigned captain/order ownership, approved merchant ownership, or `is_super_admin()` before acting. The order/checkout functions use row locks and user-scoped advisory locks; `create_order_v2` validates the request key, product/variant ownership and availability, quantity and stock, and returns the existing order for a repeated key by the same customer.
- Catalog checks confirmed unique indexes on `orders.idempotency_key`, `wallet_ledger.idempotency_key`, and `platform_revenue_ledger.source_ledger_id`, plus a partial unique index allowing only one pending payout request per requester. These are useful duplicate-prevention controls; they do not replace end-to-end retry tests.
- **Outstanding public metric abuse risk:** `increment_product_views(uuid[])` is a SECURITY DEFINER function executable by both anon and authenticated. It increments approved/available product rows and has no visible maximum array length, duplicate-ID suppression, per-client throttle, or time window. This can inflate product-view metrics and create avoidable write load. Proposed control: cap and deduplicate batches and add rate limiting, after measuring real client batch sizes. No grant or function change was made.
- **Super Admin role assignment:** `admin_update_user_role(uuid, app_role, text)` requires an existing Super Admin and prevents the caller from changing their own role or editing an existing Super Admin. The current Super Admin user-management page explicitly exposes `admin` and `super_admin` as role choices, so the function's ability to promote a non-Super-Admin account is an intentional privileged workflow, not an ordinary-user privilege escalation. Keep this operation available only to Super Admins, retain the protection on existing Super Admin rows, and include promotion/demotion in role-based regression tests.
- **Order settlement caller-role gap:** `settle_delivered_order(uuid)` checked that a non-admin caller's user ID matched the assigned captain, but did not independently confirm that the profile still had the active `captain` role. The normal `update_order_status` route already checks the active role, and the settlement trigger runs in that transaction; however, the function is also executable directly by authenticated users, so its own guard should be complete. Read-only preflight found 0 delivered-but-unsettled orders and 17 delivered-and-settled orders. Branch migration `202612150003_require_active_captain_for_order_settlement.sql` adds the active-role check for direct invocation; it does not alter commission, wallet, or ledger calculations and has not been applied to any database.
- **Privileged manual wallet adjustment:** `admin_credit_own_wallet(bigint,text)` requires Super Admin and writes both a wallet-ledger row and an audit-log record, but it allows repeat manual credits without an idempotency key or dual approval. This is a privileged administrative capability, not a regular-user escalation. Include it in Super Admin access reviews and reconciliation controls.
- **Merchant application request:** `request_merchant_account(...)` creates only a pending merchant profile and requires an authenticated user with no existing merchant profile, but it does not independently confirm that the profile is still active or has the customer role. This is a low-severity application-queue abuse risk rather than merchant privilege escalation; consider validating active customer status and bounding address/description lengths in a future reviewed migration.
- Both `anon` and `authenticated` lack CREATE privilege on the `public` schema. Therefore the inspected SECURITY DEFINER functions using `search_path = public, pg_temp` are not exposed to ordinary-user object creation in `public`; retain this schema privilege boundary.
- **Low-severity application-queue issue:** `request_merchant_account(...)` checks for authentication and a duplicate merchant profile, but does not independently require an active customer profile. It creates only a `pending` merchant application, so it does not grant merchant access, but a disabled/non-customer account could add queue noise. Future hardening should validate active customer role and cap address/description inputs.
- **Privileged manual credit control:** `admin_credit_own_wallet(bigint,text)` is Super-Admin-only and writes both a wallet-ledger row and audit log. It has no idempotency key or dual-approval requirement, so repeated Super Admin calls intentionally create repeated credits. Treat it as a privileged manual-adjustment capability and reconcile it regularly; no behavior change was made.

- The full source bodies of all 56 authenticated-callable SECURITY DEFINER functions were reviewed. This was static source review, not 56 separate runtime exploit tests or a formal external penetration test. Runtime role-matrix tests and final sign-off remain release gates.

**No Production database schema, policy, function, grant, or data was changed.** The financial request and order-settlement fixes are branch-only migrations, not applied to Production or staging. Any database apply requires migration review, an isolated test, a fresh recovery point, and explicit approval.

### 2.2 Storage

Current buckets returned by the Supabase catalog:

| Bucket | Public | Max file size | Allowed MIME types |
|---|---:|---:|---|
| `product-images` | Yes | 10 MiB | JPEG, PNG, WebP |
| `hero-ad-images` | Yes | 8 MiB | JPEG, PNG, WebP |
| `wallet-receipts` | No | 5 MiB | JPEG, PNG, WebP, PDF |

Storage policies inspected:
- Product images: public read; insert/update/delete constrained to the user's folder or Super Admin.
- Hero-ad images: public read; writes restricted to Super Admin.
- Wallet receipts: private bucket; read restricted to the object's owner or Super Admin; upload restricted to the owner's folder.

These controls are consistent with product photos being public and wallet receipts being private. Public buckets mean anyone who knows a product/advertisement object URL can read it; do not put private receipts or personal documents in those buckets.

The bucket MIME allow-list and size limit are configured, but a complete content-level file-signature validation test was not run. Add server-side or trusted upload validation for file signatures and reject mismatched MIME/extensions before treating uploads as safe images.

### 2.3 Edge Functions and API

Four deployed functions were listed:
- `send-web-push`: JWT verification is disabled at the gateway, but the code performs its own authorization using a Vault-backed webhook secret, the database-originated service-role bearer token, or a verified Super Admin session. It handles expired push subscriptions. The existing user-session check required the `super_admin` role but did not require `is_active = true`; this assessment branch updates the function to require both, matching the server route policy. This branch-only change is not live until the Edge Function is deployed through a separately approved rollout. It currently uses wildcard CORS; authorization is separate from CORS, but origin restriction and request throttling should be reviewed.
- `send-auth-email`: gateway JWT verification is disabled; request authenticity is checked with the Standard Webhooks signature and a server-side hook secret. Keep this signature validation mandatory.
- `shakh-ops-monitor`: gateway JWT verification is disabled; the function uses a custom secret and origin allow-list. Keep its secret comparison server-side and do not expose monitoring credentials to the browser.
- `send-wallet-email`: gateway JWT verification is enabled.

No service-role secret values were printed. Repository-wide historical secret scanning was not available through the connected GitHub controls in this pass; treat Git history scanning as outstanding and run GitHub secret scanning or an approved secret scanner before release.

### 2.4 Baseline HTTP response headers

The production homepage response exposed HSTS from Vercel, but the inspected response did not include a general `X-Content-Type-Options`, `X-Frame-Options`, or `Referrer-Policy` header. The assessment branch adds:
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(self), geolocation=(self), microphone=()`

No restrictive Content Security Policy is being enforced in this change because all script, image, Mapbox, Supabase Realtime, authentication, and media origins must first be inventoried and tested. These headers must be verified on the deployed preview after the CI build passes; they are not yet active on production.

### 2.4a TikTok integration readiness

- The production database migration history currently ends at `20261212173630`. The repository contains `202612150001_shakh_tiktok_official_integration.sql`, but that migration is not present in the production migration history.
- Live read-only catalog checks found neither the `public.platform_integrations` table nor the `tiktok-media` Storage bucket. Therefore, despite the TikTok routes and UI existing in source, the official TikTok OAuth integration is not provisioned in the production database/storage yet. The TikTok server helper itself returns a `migration_required` response when `platform_integrations` is missing.
- The admin TikTok page uploads video directly into `tiktok-media`; that upload cannot succeed until the bucket and its Super-Admin-only insert/delete policies exist. Upload is from the browser using the public Supabase key, and the admin screen performs a client-side 100 MiB size/type check. The server publish route separately validates the path format and the source product's approved/available status.
- The video proxy is intentionally public because TikTok needs to fetch it via `PULL_FROM_URL`; the migration intends to allow public read while limiting upload and deletion to active Super Admin accounts and restricting objects to the `official/` folder. Since public reads cannot be tied to a signed-in TikTok user, only temporary non-sensitive posting assets should be stored there; use short retention and rate limits.
- The admin page deletes the uploaded object after a successful or failed TikTok status, and on immediate publish errors. If polling reaches its timeout (18 attempts) while TikTok still reports a processing state, it leaves the uploaded file in the public bucket and does not schedule later cleanup. Add a bounded retention/cleanup job and monitor orphan object count before considering the TikTok feature production-ready.
- The OAuth/token code was reviewed: its routes require an active Super Admin, use a 32-byte random OAuth state cookie with HttpOnly/Secure/SameSite=Lax and a 10-minute lifetime, verify callback state, and encrypt persisted tokens with AES-256-GCM using a server-only 32-byte key. Token exchange/refresh requests use `cache: no-store`.
- This feature remains unprovisioned in production. Applying the migration would add a table and bucket/policies and is explicitly outside this assessment's no-schema/no-production-change boundary. Do not apply it as a “security fix”; it needs a separate approved feature rollout and storage/privacy review.

### 2.5 Environment variables and repository hygiene

- No production secret values were decrypted, read, or printed. Vercel's non-decrypting environment inventory returned 19 visible variables and zero hidden production variables.
- Sensitive variables observed by name include `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWT_SECRET`, direct PostgreSQL URLs/password, and `MAPBOX_ACCESS_TOKEN`; none use the `NEXT_PUBLIC_` prefix. No `NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY` or `NEXT_PUBLIC_SUPABASE_SECRET_KEY` variable was present in the inventory.
- The browser Supabase client and middleware use only `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (fallback `NEXT_PUBLIC_SUPABASE_ANON_KEY`) with the public project URL. No service-role key is present in those client/middleware modules.
- `SUPABASE_SERVICE_ROLE_KEY` is used by `app/api/public/catalog/route.ts`, which is server-side. It selects only an explicit allowlist of approved/available product fields and approved merchant fields, caps responses at 1,000 products, and returns public catalog data. It is not exposed to the browser by the inspected module. Because this is an unauthenticated service-role-backed route, keep its field allowlist and approval/availability filters intact and add rate limiting/abuse monitoring at the edge.
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` is expected to be public key material; its paired private key must remain in Supabase Function Secrets/Vault.
- An undocumented production-only variable named `Public_Key` has no description. Its owner and purpose must be identified before cleanup/rotation; do not assume it is safe to delete.
- The repository tree did not contain a tracked `package-lock.json`, `pnpm-lock.yaml`, or `yarn.lock`. CI currently uses `npm install`, so transitive dependency resolution is not fully locked. Add and commit a reviewed lockfile before changing CI to `npm ci`.
- The CI workflow previously swallowed dependency audit failures with `continue-on-error` and `|| true`. This assessment branch changes that step to a blocking `npm audit --audit-level=low`.
- Secret values must be stored only in Vercel Environment Variables, Supabase Vault/Function Secrets, or GitHub Actions Secrets as appropriate. Never add them to this document, source code, logs, screenshots, or artifacts.

## 3. Backup assessment and implementation requirements

### 3.1 Verified subscription limitations

The connected Supabase organization is on the **Free** plan. Supabase documentation states that automatic daily database backups are included on Pro, Team, and Enterprise plans, not Free. Daily backup retention on paid plans is documented as 7 days for Pro, 14 for Team, and up to 30 for Enterprise. PITR is a paid add-on, and its documented worst-case RPO is two minutes when correctly enabled. Enabling PITR replaces the daily-backup process; it should not be assumed to run alongside it.

Sources:
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/kb/faqs/platform/free-plan-backups
- https://supabase.com/docs/guides/platform/manage-your-usage/point-in-time-recovery

**Current backup state: NOT VERIFIED / NO AUTOMATIC DAILY BACKUPS ON FREE.** The available project-management tools did not expose a backup listing or a successful backup timestamp. There is no evidence in this assessment of a recent successful database export, external storage copy, checksum verification, or restore rehearsal.

### 3.2 Storage is a separate backup set

Supabase database backups contain Storage metadata but not the actual object bytes. Storage files must therefore be exported independently. This is especially important for:
- `product-images`
- `hero-ad-images`
- `wallet-receipts` (private; preserve its confidentiality)

Do not count a database backup as a complete Shakh backup.

### 3.3 Required backup design

Before calling backups operational, configure and verify all of the following:
1. Daily database logical export to an encrypted destination outside the Supabase project.
2. Separate daily object export for all three buckets, preserving bucket ID, object path, content type, size, and relevant metadata.
3. Encryption before upload; key material stored in a dedicated secrets manager with tightly limited access.
4. A retention policy such as 30 daily points plus 12 monthly points, subject to storage cost and data-protection requirements.
5. A backup manifest containing timestamp, project ref, schema/data scope, object counts, byte totals, checksums, CLI/tool versions, and job result. Never include credentials.
6. Automated verification: decrypt in a restricted job, verify checksums, restore the database to an isolated project or local PostgreSQL 17 environment, verify table/row invariants, and sample-restore files from each bucket.
7. Alert on any failed, late, incomplete, or unverifiable backup.

The production database connection string, a narrowly scoped backup credential, an encryption key, and an approved off-site destination are not currently available through the connected tools. Do not put these values in the repository or ask the operator to paste them into chat. Until those are configured in an approved secret store, automation cannot be honestly marked active.

## 4. RPO and RTO

| Measure | Current actual state | Proposed target after implementation |
|---|---|---|
| Database RPO | Unknown / not guaranteed by verified backup evidence | 24 hours with verified daily off-site backup; up to 2 minutes only if paid PITR is enabled and recovery points are current |
| Storage RPO | Unknown / not guaranteed by verified object backup | 24 hours with verified daily object export |
| Database RTO | Unknown; restore has not been rehearsed | 4 hours, subject to a timed restore rehearsal |
| Storage RTO | Unknown; bucket restore has not been rehearsed | 4 hours for priority product/advertisement assets; receipts handled as a separate restricted restore |

The proposed targets are objectives, not achieved service levels. Supabase's documented PITR RPO is up to two minutes in the worst case when PITR is enabled. It is not the current Shakh RPO.

## 5. Disaster recovery procedures

### Database failure or corruption
1. Declare an incident and record the incident time, affected services, and last known good point.
2. Stop new checkout/order writes through an approved operational procedure. Do not improvise SQL changes or disable RLS.
3. Preserve current logs and database state where possible.
4. Identify the latest verified backup and its checksum. If no verified backup exists, state the possible data-loss window as unknown.
5. Restore to a separate project or isolated environment first, where the available plan supports it. Never restore over production without written authorization.
6. Validate schema/migration history, RLS flags and policies, Auth users, active merchant/captain roles, order counts, wallet ledger invariants, order settlement references, and commission consistency.
7. Reconcile orders and wallet entries using idempotency keys and ledger references. Never manually recompute or overwrite commission values during recovery.
8. Only after approval, redirect application environment variables to the recovered project and run smoke tests.

### Storage failure or accidental object deletion
1. Keep database object metadata intact.
2. Restore files from the separate encrypted object backup using their original bucket and object paths.
3. Re-check private/public bucket configuration and object policies before restoring access.
4. Verify representative product images, advertisement images, and private wallet receipts.
5. Confirm that public product URLs work and private receipt URLs remain inaccessible to unrelated users.

### Failed deployment
1. Compare the current deployment, commit, environment, and error logs.
2. Select a known READY deployment that is marked as a rollback candidate.
3. Review any database migration or Edge Function changes introduced after that deployment. Application rollback does not automatically reverse database changes.
4. Roll back only with deployment-owner approval, then verify login, browsing, checkout, order status, wallet read access, and notifications.

### Authentication failure
1. Check Supabase project status and Auth health.
2. Check OAuth provider configuration, redirect allow-list, site URL, email-hook delivery, and hook signature errors.
3. Verify token refresh and cookie/session behavior on a test account.
4. Do not rotate production secrets until dependent services, webhook configuration, and rollback values have been inventoried.

### Vercel/server outage
1. Inspect Vercel deployment status and provider status.
2. Confirm the canonical `www.daim-post.online` alias and apex-to-www redirect.
3. Check the production deployment and function logs. The current Hobby plan's runtime log retention is limited to one hour; longer incident investigations need an external log drain or a plan with longer retention.
4. Do not change DNS records without recording existing values and preparing a rollback.

### Service Worker/PWA update failure
1. Check `/sw.js`, `/sw-version.js`, and `/manifest.webmanifest`.
2. Confirm the service worker build version matches the deployed commit.
3. Test a fresh install, waiting-worker update prompt, user-approved activation, cache cleanup, and offline fallback.
4. Verify that private dashboard/cart HTML and session data are not cached.

## 6. Production monitoring

A Supabase Edge Function named `shakh-ops-monitor` is deployed. It checks site/database/Auth health and connected GitHub/Vercel/Resend dependencies where credentials are configured. Its presence does not prove alert delivery, schedule freshness, or complete coverage.

Verified Vercel runtime errors include an OpenGraph generation failure on `/opengraph-image` with the message `lookupType: 5 - substFormat: 3 is not yet supported`; the latest observed production error was on 2026-12-15. A live endpoint check returned HTTP 200 with `content-length: 0`, so the image response is empty despite the status code. The assessment branch now replaces the generated Kurdish/Arabic text in this image with Latin-script copy to avoid the unsupported complex-script font-shaping path. This is a mitigation under validation, not yet a verified production fix.

The following live endpoints returned HTTP 200:
- `/manifest.webmanifest`
- `/robots.txt`
- `/sitemap.xml`
- `/sw-version.js`
- `/sw.js`

The live homepage returned HTTP 200 at the canonical www host. The apex host redirected to www with HTTP 308.

## 7. Release gates

Do not mark Production Ready until each gate has evidence:
- [ ] Add a tracked dependency lockfile and switch CI to deterministic install (`npm ci`).
- [ ] Confirm the strict dependency audit workflow passes.
- [ ] Run TypeScript, lint, production build, automated, and integration tests on the exact release commit.
- [ ] Complete runtime role-matrix regression tests and formal sign-off for all 56 source-reviewed SECURITY DEFINER functions, including the public product-view RPC.
- [ ] Test the branch-only migrations `202612150002_harden_financial_request_write_paths.sql` and `202612150003_require_active_captain_for_order_settlement.sql` in isolated staging before any Production approval.
- [ ] Review and test the prepared financial request write-path migration in isolated staging; verify payout/top-up RPCs, Super Admin settlement, duplicate-receipt rejection, and role permissions before any Production approval.
- [ ] Enable leaked-password protection and test signup/reset/password-change flows.
- [ ] Confirm production environment variables without displaying secret values.
- [ ] Verify the new HTTP security headers in the deployed preview and check OAuth, camera upload, geolocation, Mapbox, and image-loading behavior.
- [ ] Run historical secret scanning on the repository and Git history; rotate any confirmed exposed secret through an authorized process.
- [ ] Configure encrypted off-site database and Storage backups.
- [ ] Record a last-successful-backup timestamp and checksum manifest.
- [ ] Complete a restore rehearsal in an isolated environment.
- [ ] Verify the assessment-branch OpenGraph mitigation serves a non-empty PNG on preview, then confirm it on production only after explicit release approval.
- [ ] Run role-based end-to-end tests for Super Admin, merchant, captain, and customer.
- [ ] Test Android, iPhone, tablet, desktop, Kurdish/Arabic/English, and RTL/LTR.
- [ ] Confirm Vercel rollback readiness and validate the previous deployment with the current database.

## 8. Change safety record

During this assessment:
- No production deployment was initiated.
- No Production database schema, table, row, policy, function, trigger, or grant was changed.
- A branch-only migration was prepared for payout/top-up RLS and privilege hardening; it has not been applied to Production or any database.
- No production restore, reset, pause, or key rotation was performed.
- No wallet, order, commission, or merchant business rule was changed.
- The CI dependency-audit step was changed on this assessment branch to fail on reported vulnerabilities.
- Remaining issues are documented rather than silently waived.


## 9. Product-view counter integrity review (2026-12-16)

The product-view flow was traced from the current branch source through its SQL definition:

- The storefront implementation in `app/shop/page.tsx` defines `registerProductView(productId)`. The image-preview, product-title, and details buttons each call it when opening a product. The RPC request sends a one-element array: `p_product_ids: [productId]`.
- The current RPC definition was introduced in `supabase/migrations/20261128110840_batch_product_view_updates.sql`. It is a `SECURITY DEFINER` function with an empty search path and is executable by both `anon` and `authenticated`. It increments `views_count` for any submitted UUID that matches an approved and available product.
- The frontend call currently sends one product ID per interaction. The SQL function itself does not limit the input array length, enforce per-caller/IP rate limits, or prevent repeated calls. An unauthenticated client can call the Supabase RPC directly and inflate view counts, including in batches. This finding affects the integrity of the displayed engagement metric; the reviewed function does not write wallet, commission, or order data.
- No counter semantics or database behavior were changed in this assessment. Client-side deduplication alone would not be a security boundary because callers can bypass the browser and invoke the public RPC directly.
- Before release, decide whether view counts are merely informational or are used for ranking, promotion, rewards, or other business decisions. If integrity matters, prefer a server-side rate-limited ingestion path (with a deliberate anonymous-view identity strategy), then remove direct public execution only after storefront regression tests. Test one valid view, unavailable/unapproved products, burst requests, batch-size abuse, and repeated requests.

## 10. Assessment Preview evidence and remaining verification (2026-12-16)

- A Vercel Preview deployment was created for branch `security/production-readiness-2026-12-15`, exact commit `de63dbb683546dcf7e44a29875a3d8a4fa3258a1`.
- Deployment ID: `dpl_5FTT78X1pQ9c7Pc8jvjgiXdA6oLA`; deployment URL: https://shakh-figma-j2nlvwu1i-sardar-walees-projects.vercel.app
- Vercel reported the deployment `READY`. The build completed in 41 seconds and produced the Next.js routes, including `/opengraph-image`.
- The Vercel build emitted the warning: `Found lockfile missing swc dependencies, run next locally to automatically patch`. The repository tree still has no tracked `package-lock.json`, `pnpm-lock.yaml`, or `yarn.lock`; CI and the Vercel build currently resolve dependencies without a committed lockfile. The strict CI workflow passed on the exact commit, but deterministic dependency resolution is still not achieved.
- Direct HTTP verification of response headers and a non-empty OpenGraph PNG could not be completed with the available preview access path. The Preview deployment being `READY` and its build completing do not prove that runtime headers or the image response are correct. Keep those checks open until they can be executed against the deployed Preview using authorized access.
- This is a Preview deployment only. No Production deployment, Production alias change, or Supabase database change was made.

