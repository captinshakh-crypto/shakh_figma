# SHAKH STORE — Full UI Redesign Audit & Implementation Plan

**Audit date:** 2026-12-13  
**Repository:** https://github.com/captinshakh-crypto/shakh_figma  
**Default branch at audit:** `main`  
**Audited base commit:** `f5fc26099bedbbf6ebd9ef255fec638afbfef692`  
**Working branch:** `chore/full-ui-redesign-audit`  
**Scope:** Frontend-only. No production deployment or Supabase/backend changes.

## 1. Executive summary

- The recursive `app/**/page.tsx` scan returns **29 page routes**, including the root route `/` in `app/page.tsx`. The request refers to 30 routes; the current repository snapshot has 29 page files. Route handlers, API handlers, layouts and metadata files are not pages and are listed separately.
- Stack declared by `package.json`: Next.js 15.5.29, React 19.1.0, TypeScript 5.8.3, Tailwind CSS 3.4.17, Supabase SSR 0.12.7 and Supabase JS 2.119.0.
- Root document sets Sorani language and RTL (`lang="ckb" dir="rtl"`), and mounts PWA registration, notifications, install/share controls and mobile navigation.
- Existing UI styling is fragmented across `app/globals.css` and `app/premium-theme.css`; the latter is approximately 207.7 KB and contains multiple generations of page styling. Global selector rules target broad structures and can create cascade conflicts.
- Existing route audit was stale: it listed 28 routes, omitted `/reset-password` and `/dashboard/admin/finance`, and did not reflect the current 29-route tree. It also contains historic implementation claims that must not be mistaken for current validation.
- A GitHub Actions CI run for the audited `main` commit completed successfully on 2026-12-13. That is a CI result only; it is not proof of manual responsive, browser, authorization, or end-to-end workflow validation.

## 2. Non-negotiable safety boundaries

1. Do not change Supabase schema, migrations, RLS, SQL functions, triggers, RPC signatures, auth callbacks, middleware authorization, API contracts, role logic, checkout, commissions, ledger/wallet calculations, inventory, referrals, rewards, GPS, notifications or PWA behavior.
2. Do not replace live Supabase data with fixtures or static/mock values.
3. Keep existing queries, event handlers, submissions, validation, permission checks, loading/error/empty states and route destinations.
4. Work only on the isolated redesign branch. Do not deploy or change production configuration.
5. A visual route is complete only after code review plus relevant tests; styling presence is not acceptance.
6. Approved Figma reference was not included in the repository material available during this audit. Exact Figma matching remains blocked pending its frame URL/export or images.

## 3. Complete page-route inventory

| # | Route | Source file | Page family / review focus | Status |
|---:|---|---|---|---|
| 1 | `/` | `app/page.tsx` | Public homepage, featured stores/categories/products, hero, live catalog | Audit required |
| 2 | `/shop` | `app/shop/page.tsx` | Marketplace, filters, live catalog, product detail/cart interactions | Audit required |
| 3 | `/cart` | `app/cart/page.tsx` | Cart, quantities, stock, multi-store checkout | Audit required |
| 4 | `/login` | `app/login/page.tsx` | Authentication and role-aware entry | Audit required |
| 5 | `/forgot-password` | `app/forgot-password/page.tsx` | Password recovery request | Audit required |
| 6 | `/reset-password` | `app/reset-password/page.tsx` | Password reset | Audit required |
| 7 | `/delete-account` | `app/delete-account/page.tsx` | Account deletion request | Audit required |
| 8 | `/privacy` | `app/privacy/page.tsx` | Privacy content | Audit required |
| 9 | `/support` | `app/support/page.tsx` | Support/contact content | Audit required |
| 10 | `/dashboard` | `app/dashboard/page.tsx` | Role landing/dashboard | Audit required |
| 11 | `/dashboard/orders` | `app/dashboard/orders/page.tsx` | Customer/merchant order operations and tracking | Audit required |
| 12 | `/dashboard/deliveries` | `app/dashboard/deliveries/page.tsx` | Captain delivery queue, map, GPS/status | Audit required |
| 13 | `/dashboard/profile` | `app/dashboard/profile/page.tsx` | Profile and account details | Audit required |
| 14 | `/dashboard/rewards` | `app/dashboard/rewards/page.tsx` | Referral/share rewards | Audit required |
| 15 | `/dashboard/store` | `app/dashboard/store/page.tsx` | Merchant products/store management | Audit required |
| 16 | `/dashboard/store/zones` | `app/dashboard/store/zones/page.tsx` | Merchant delivery zones | Audit required |
| 17 | `/dashboard/wallet` | `app/dashboard/wallet/page.tsx` | Wallet, ledger, top-up and payout flows | Audit required |
| 18 | `/dashboard/admin` | `app/dashboard/admin/page.tsx` | Super Admin overview/finance summary | Audit required |
| 19 | `/dashboard/admin/account-deletions` | `app/dashboard/admin/account-deletions/page.tsx` | Account deletion moderation | Audit required |
| 20 | `/dashboard/admin/advertisements` | `app/dashboard/admin/advertisements/page.tsx` | Hero advertisements and moderation | Audit required |
| 21 | `/dashboard/admin/captain-applications` | `app/dashboard/admin/captain-applications/page.tsx` | Captain onboarding review | Audit required |
| 22 | `/dashboard/admin/captains` | `app/dashboard/admin/captains/page.tsx` | Captain management | Audit required |
| 23 | `/dashboard/admin/categories` | `app/dashboard/admin/categories/page.tsx` | Catalog taxonomy/categories | Audit required |
| 24 | `/dashboard/admin/finance` | `app/dashboard/admin/finance/page.tsx` | Finance, revenue, reporting | Audit required |
| 25 | `/dashboard/admin/orders` | `app/dashboard/admin/orders/page.tsx` | Shakh Store/admin order management | Audit required |
| 26 | `/dashboard/admin/products` | `app/dashboard/admin/products/page.tsx` | Product/post approval and commission | Audit required |
| 27 | `/dashboard/admin/reward-tickets` | `app/dashboard/admin/reward-tickets/page.tsx` | Reward payout/ticket review | Audit required |
| 28 | `/dashboard/admin/system-ops` | `app/dashboard/admin/system-ops/page.tsx` | System operations/health | Audit required |
| 29 | `/dashboard/admin/users` | `app/dashboard/admin/users/page.tsx` | User and role management | Audit required |
| 30 | `/dashboard/admin/zones` | `app/dashboard/admin/zones/page.tsx` | Platform service zones | Audit required |

## 4. Route-group and infrastructure inventory

These are not extra page routes but must be considered in the design and behavior audit:

- Shared layouts: `app/layout.tsx`, `app/dashboard/layout.tsx`, `app/shop/layout.tsx`.
- Authentication handlers: `app/auth/callback/route.ts`, `app/auth/confirm/route.ts`, `app/auth/recovery/route.ts`.
- API endpoint: `app/api/public/catalog/route.ts`.
- Access/session middleware: `middleware.ts`.
- Supabase client and generated types: `lib/supabase/client.ts`, `lib/supabase/database.types.ts`.
- Shared components include dashboard shell, notifications, PWA register/install controls, mobile nav, product/detail components, maps, GPS controls, brand and support UI. Full component file inventory remains to be completed from recursive component tree review.

## 5. Initial component and role audit

| Shared area | Existing implementation | Design/behavior risk to inspect |
|---|---|---|
| Root shell | `app/layout.tsx` | Preserve SEO metadata, CKB RTL, PWA and notification mounts |
| Dashboard shell | `components/dashboard-shell.tsx` | Role resolution, route filtering, mobile drawer, logout/navigation |
| Public marketplace | `app/page.tsx`, `app/shop/page.tsx` | Keep public catalog query and live product/store data |
| Merchant operations | `app/dashboard/store/page.tsx`, `store/zones` | Complex product forms, image/camera uploads, variants, stock, store GPS and zones |
| Captain operations | `app/dashboard/deliveries/page.tsx` | Geolocation watch, map/live location, order status actions |
| Customer operations | `cart`, `orders`, `wallet`, `rewards`, profile | Checkout, history, ledger and referral flows |
| Super Admin | `app/dashboard/admin/**` | Moderation, finance, role controls, zones, system operations |
| Supabase | `lib/supabase/**`, middleware, handlers | No changes allowed in this frontend-only redesign |

Role categories observed in app code and schema usage include `super_admin`, `captain`, `customer`, `supermarket`, `restaurant`, `butcher_poultry` and `grocery`. Merchant experience is represented by store-type roles; do not collapse these permissions into a single unverified generic role.

## 6. Styling and design-system audit

### Current stack and tokens
- Tailwind config exposes `shakh.orange #F47721`, `shakh.blue #1769AA`, `shakh.ink #142B3B`, `shakh.mist #F4F8FB` and a shared soft shadow.
- `app/globals.css` includes base rules, mobile navigation, notification positioning, homepage rules and broad dashboard selectors.
- `app/premium-theme.css` is approximately 207.7 KB. It starts with a second token palette and contains many successive “refresh”/“v3”/dashboard styling layers. A measured, component-scoped consolidation is preferable to appending another large global override.
- Fonts currently fall back through Noto Arabic/Kurdish, Segoe UI, Tahoma and Arial; confirm actual font availability and legibility at Kurdish sizes.

### Proposed token contract
Keep one source of truth for semantic tokens and expose them to Tailwind/CSS variables:
- Color: brand orange, deep navy, sky accent, page canvas, surface, text, muted, border, success, warning, danger.
- Spacing: 4/8/12/16/20/24/32/40/48.
- Radius: control, card, panel, pill.
- Elevation: subtle, raised, overlay.
- Typography: display, page heading, section heading, body, label, caption, numeric.
- Focus and motion: visible keyboard ring, reduced-motion safe transitions.

### Reusable components to consolidate
App shell/header; role sidebar and mobile drawer; page heading/breadcrumb; stat card; store circle and store rail; product card; category rail; filter/search toolbar; responsive table; status badge; form field; primary/secondary/destructive button; modal/dialog; confirmation; loading skeleton; empty/error state; toast/status message.

## 7. Figma comparison status

No approved Figma URL, frame export, or reference image was available in the repository audit request context. Therefore:
- The existing orange/navy/white brand direction can be used as a provisional design constraint.
- Do not claim the current UI matches the approved Figma.
- Obtain the exact Figma frame/reference before claiming visual parity or final design acceptance.

## 8. Implementation plan

### Wave A — establish baseline and safety
1. Freeze the audited base SHA and create a feature branch.
2. Inventory every page, shared component, layout, route handler, client Supabase query/RPC and role gate.
3. Record current CI state and known visual limitations.
4. Do not touch migrations, generated database types, middleware, auth handlers, or API contracts.

### Wave B — foundations
1. Define semantic CSS variables and align Tailwind tokens.
2. Replace broad page-structure selectors with scoped component classes incrementally.
3. Create accessible shared controls, card primitives, data table, dialog, page header, skeleton and empty/error patterns.
4. Keep existing behavior and content/query ownership within each route.

### Wave C — public customer experience
1. Homepage: hero, Shakh Store and merchant store rail, circular category rail, live product cards.
2. Marketplace and product details: filter/search, product imagery, variants, stock and cart actions.
3. Cart and checkout: preserve all checkout validation, GPS requirement and server/RPC flow.
4. Authentication, recovery, privacy, support and account deletion.

### Wave D — role experiences
1. Customer: dashboard, orders, profile, rewards, wallet.
2. Merchant: store, products, variants, inventory, zones, merchant orders.
3. Captain: deliveries, maps, route, GPS and delivery lifecycle.
4. Super Admin: overview, finance, products, orders, users/roles, captains, zones, categories, ads, reward tickets, account deletions and operations.
5. Validate each role's navigation against existing authorization; UI hiding is not an authorization boundary.

### Wave E — responsive and accessibility review
For each route test widths 360, 390, 430, 768, 1024, 1440 and 1920 px; also check 320 px as a narrow-width regression. Verify no page-level horizontal overflow, useful horizontal containment for dense tables, RTL and any supported LTR labels, keyboard/focus, dialogs, touch targets and reduced motion.

### Wave F — verification and reporting
- `npm run typecheck`
- `npm run build`
- Route smoke test for all 30 entries once route count discrepancy is resolved (currently 29 page files).
- Navigation, form, action, auth/role, Supabase data and checkout/delivery smoke tests using a safe non-production environment.
- Screenshots at representative mobile/tablet/desktop sizes.
- Record results honestly; no passed status without actual execution.

## 9. Verification status at audit time

| Check | Result | Evidence / limitation |
|---|---|---|
| Repository metadata and recursive tree | Passed | Public repo, default branch `main`, audited SHA recorded above |
| Page route discovery | Passed | 29 `app/**/page.tsx` files found |
| Stack/config inspection | Partial | package, Tailwind, Next config, root and dashboard layout inspected |
| CSS inspection | Partial | `globals.css` and leading portion of 207.7 KB premium stylesheet inspected |
| Route source audit | Partial | Key public, merchant, captain, admin and wallet page files inspected; all page sources still require a line-by-line pass |
| Component inventory | Pending | Full recursive component inspection pending |
| Supabase/RPC contracts audit | Pending | No backend change made; full call-site inventory not yet complete |
| CI for audited base | Passed | GitHub Actions SHAKH CI for `f5fc260` completed successfully on 2026-12-13 |
| Typecheck in current working environment | Not run | GitHub connector has no local Node build runtime |
| Production build in current working environment | Not run | Same limitation |
| Browser visual/responsive tests | Not run | No browser session or deployed preview used |
| Auth/role and functional smoke tests | Not run | Requires safe test accounts/environment |
| Figma pixel parity | Blocked | Approved Figma reference not supplied |

## 10. Change log

- 2026-12-13: Route inventory corrected from stale 28-route documentation to the 29 page files found in the recursive repository tree; added missing `/reset-password`, `/dashboard/admin/finance` and `/dashboard/admin/reward-tickets`; documented 30th route discrepancy and explicit audit/verification boundaries.
- 2026-12-13: No application source, database, migrations, auth, API, or production configuration changed as part of this audit update.
