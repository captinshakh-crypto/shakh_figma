# Shakh total UI redesign — route audit

> Status: inventory created; no page is marked implemented or verified until its actual route is changed and tested.

## Non-negotiable boundaries
- Frontend only. Do not modify database schema, migrations, RLS, functions, triggers, Supabase RPCs, authentication, API contracts, roles, financial rules, order processing, GPS, notifications, PWA registration, or secrets.
- Keep existing page data queries, handlers, forms, validation, authorization, loading, error, and empty states.
- No mock catalog, order, wallet, revenue, commission, or user data.
- Implement in the existing route, not a disconnected preview.
- Sorani Kurdish RTL. Mobile, tablet and desktop must each be intentionally composed.

## Visual acceptance
- Premium orange / deep navy / white / soft gray palette; restrained elevation and motion.
- Horizontal store carousel. Every store uses one equal-size circular image/logo; name centered directly below. Shakh Store is first and emphasized. Use database image; use a circular professional fallback if absent. Store click opens that store's real catalog.
- Circular category carousel with horizontal scrolling.
- Product cards distinct from store circles, retaining real product image, title, IQD price, store identity, supported favorite/share/cart/info actions and availability.
- Independent visual language/layout for Super Admin, Merchant, Captain and Customer dashboards.
- No horizontal page overflow. Keep keyboard access, focus indicators, reduced-motion support and readable contrast.

## User-facing route inventory
| Route | Page | Implementation | Mobile | Desktop | RTL/actions |
|---|---|---|---|---|---|
| / | Home | pending | pending | pending | pending |
| /shop | Marketplace/catalog | pending | pending | pending | pending |
| /cart | Cart | pending | pending | pending | pending |
| /login | Login | pending | pending | pending | pending |
| /forgot-password | Forgot password | pending | pending | pending | pending |
| /reset-password | Reset password | pending | pending | pending | pending |
| /delete-account | Account deletion | pending | pending | pending | pending |
| /privacy | Privacy | pending | pending | pending | pending |
| /support | Support | pending | pending | pending | pending |
| /dashboard | Role home | pending | pending | pending | pending |
| /dashboard/orders | Orders | pending | pending | pending | pending |
| /dashboard/deliveries | Captain deliveries | pending | pending | pending | pending |
| /dashboard/profile | Profile | pending | pending | pending | pending |
| /dashboard/rewards | Rewards and sharing | pending | pending | pending | pending |
| /dashboard/store | Store and product management | pending | pending | pending | pending |
| /dashboard/store/zones | Merchant delivery zones | pending | pending | pending | pending |
| /dashboard/wallet | Wallet and transactions | pending | pending | pending | pending |
| /dashboard/admin | Super Admin overview | pending | pending | pending | pending |
| /dashboard/admin/account-deletions | Account deletion requests | pending | pending | pending | pending |
| /dashboard/admin/advertisements | Advertisements | pending | pending | pending | pending |
| /dashboard/admin/captain-applications | Captain applications | pending | pending | pending | pending |
| /dashboard/admin/captains | Captain management | pending | pending | pending | pending |
| /dashboard/admin/categories | Categories | pending | pending | pending | pending |
| /dashboard/admin/orders | Shakh Store orders | pending | pending | pending | pending |
| /dashboard/admin/products | Product/post management | pending | pending | pending | pending |
| /dashboard/admin/system-ops | System operations | pending | pending | pending | pending |
| /dashboard/admin/users | User and role management | pending | pending | pending | pending |
| /dashboard/admin/zones | Delivery zones | pending | pending | pending | pending |

## Layouts and route handlers
- `app/layout.tsx`, `app/dashboard/layout.tsx`, and `app/shop/layout.tsx` are shared layouts, not additional pages; audit their effects on every descendant route.
- Preserve `app/auth/**/route.ts` and all other route handlers/API endpoints. They are not visual pages.
- Re-scan `app/**/page.tsx` before completion to catch new or omitted pages.

## Completion protocol
For each route record: actual components/files changed, existing data/actions preserved, responsive review, RTL review, action tests, and result. Mark complete only after all checks pass.
Final gates: zero unreviewed UI pages, zero intentional old-design pages, typecheck passes, production build passes, and functional smoke tests pass. Never state production-ready without recorded test evidence.


## First implementation wave — 2026-12-06
The following files have received real route-connected UI changes. All remain **in progress** until responsive review, action smoke tests, typecheck and production build are recorded.

| Scope | Files | Status |
|---|---|---|
| Homepage store carousel | `app/page.tsx` | Implemented: first featured Shakh Store circle, equal circular partner images/fallbacks, centered names below, horizontal scrolling |
| Homepage category rail | `app/page.tsx` | Implemented: circular category imagery and horizontal scroll |
| Homepage product rail | `app/page.tsx` | Implemented: independent product card style and horizontal rail |
| Marketplace | `app/shop/page.tsx` | In progress: refreshed page wrapper and responsive product-card grid |
| Dashboard shell | `components/dashboard-shell.tsx`, `app/globals.css` | In progress: role-aware shell presentation and shared responsive dashboard styling |
| Cart | `app/cart/page.tsx`, `app/globals.css` | In progress: dedicated cart page styling |
| Login / recovery | `app/login/page.tsx`, `app/forgot-password/page.tsx`, `app/reset-password/page.tsx`, `app/globals.css` | In progress: new account screen composition and field/button styling |
| Support / privacy / account deletion | `app/support/page.tsx`, `app/privacy/page.tsx`, `app/delete-account/page.tsx`, `app/globals.css` | In progress: dedicated content-page styling |

### Verification state
- Route inventory created from the recursive repository tree.
- Database and business logic files intentionally untouched.
- No routes have been marked fully verified.
- Production typecheck/build and browser-level mobile/desktop action checks are still outstanding.
- Remaining admin subroutes, order/profile/rewards/wallet/delivery/store workflows, and any additional pages found in the final scan still require route-by-route visual review and implementation.
