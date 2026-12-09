# Shakh total UI redesign — route audit

> Status: inventory created; no page is marked implemented or verified until its actual route is changed and tested.

## Non-negotiable boundaries
- Frontend only. Do not modify database schema, migrations, RLS, functions, triggers, Supabase RPCs, authentication, API contracts, roles, financial rules, order processing, GPS, notifications, PWA registration, or secrets.
- Keep existing page data queries, handlers, forms, validation, authorization, loading, error, and empty states.
- No mock catalog, order, wallet, revenue, commission, or user data.
- Implement in the existing route, not a disconnected preview.
- Sorani Kurdish RTL. Mobile, tablet and desktop must each be intentionally composed.

## Visual acceptance
- Orange remains the primary brand/action color and white the main surface. Use a controlled secondary card palette (teal, gold, coral, sage and sky) to distinguish workflows; preserve semantic success, warning and error colors. Keep text contrast, restrained elevation and motion. Avoid unrelated legacy gradients and dark color blocks outside intentional brand surfaces.
- Horizontal store carousel. Every store uses one equal-size circular image/logo; name centered directly below. Shakh Store is first and emphasized. Use database image; use a circular professional fallback if absent. Store click opens that store's real catalog.
- Circular category carousel with horizontal scrolling.
- Product cards distinct from store circles, retaining real product image, title, IQD price, store identity, supported favorite/share/cart/info actions and availability.
- Independent visual language/layout for Super Admin, Merchant, Captain and Customer dashboards.
- No horizontal page overflow. Keep keyboard access, focus indicators, reduced-motion support and readable contrast.

| Route | Page | Implementation | Mobile | Desktop | RTL/actions |
|---|---|---|---|---|---|
| / | Home | first pass connected | pending | pending | pending |
| /shop | Marketplace/catalog | first pass connected | pending | pending | pending |
| /cart | Cart | first pass connected | pending | pending | pending |
| /login | Login | first pass connected | pending | pending | pending |
| /forgot-password | Forgot password | first pass connected | pending | pending | pending |
| /reset-password | Reset password | first pass connected | pending | pending | pending |
| /delete-account | Account deletion | first pass connected | pending | pending | pending |
| /privacy | Privacy | first pass connected | pending | pending | pending |
| /support | Support | first pass connected | pending | pending | pending |
| /dashboard | Role home | first pass connected | pending | pending | pending |
| /dashboard/orders | Orders | first pass connected | pending | pending | pending |
| /dashboard/deliveries | Captain deliveries | first pass connected | pending | pending | pending |
| /dashboard/profile | Profile | first pass connected | pending | pending | pending |
| /dashboard/rewards | Rewards and sharing | first pass connected | pending | pending | pending |
| /dashboard/store | Store and product management | first pass connected | pending | pending | pending |
| /dashboard/store/zones | Merchant delivery zones | first pass connected | pending | pending | pending |
| /dashboard/wallet | Wallet and transactions | first pass connected | pending | pending | pending |
| /dashboard/admin | Super Admin overview | first pass connected | pending | pending | pending |
| /dashboard/admin/finance | Finance and subscriptions | first pass connected | pending | pending | pending |
| /dashboard/admin/account-deletions | Account deletion requests | first pass connected | pending | pending | pending |
| /dashboard/admin/advertisements | Advertisements | first pass connected | pending | pending | pending |
| /dashboard/admin/captain-applications | Captain applications | first pass connected | pending | pending | pending |
| /dashboard/admin/captains | Captain management | first pass connected | pending | pending | pending |
| /dashboard/admin/categories | Categories | first pass connected | pending | pending | pending |
| /dashboard/admin/orders | Shakh Store orders | first pass connected | pending | pending | pending |
| /dashboard/admin/products | Product/post management | first pass connected | pending | pending | pending |
| /dashboard/admin/system-ops | System operations | first pass connected | pending | pending | pending |
| /dashboard/admin/users | User and role management | first pass connected | pending | pending | pending |
| /dashboard/admin/zones | Delivery zones | first pass connected | pending | pending | pending |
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


## Second implementation wave — 2026-12-06
Every one of the 29 discovered `app/**/page.tsx` user-facing routes now has a route-connected visual entry point:
- Marketplace, cart, auth, recovery, support, privacy and account deletion pages have dedicated route classes and shared design rules.
- All dashboard pages have explicit route classes, role-aware shell context, refined tables/cards/forms, and mobile responsive rules.
- Store pages and captain delivery pages receive distinct route accents and component styling.
- Home now includes live Supabase-backed latest-product and most-viewed-product rails, in addition to the Shakh Store featured rail, circular store/category carousels, hero and share/reward banner.
- Main and shop loading skeletons have been brought into the updated visual system.
- A final CSS cascade layer was added to override older generic heading/card treatment where it would otherwise take precedence.

### Data and promo constraints
- The current `merchant_profiles` schema has no store logo/image column. To avoid inventing a database field or changing schema, each merchant circle uses its most recent available approved product image as its store image; if none exists, a circular type-specific icon is shown.
- The current `products` schema does not expose a sale/discount price field. The homepage does not fabricate markdown prices or fake offers; actual Hero advertisements and existing share-reward/referral data remain the valid promotion mechanisms.
- Latest products are ordered by `created_at`; popular products are ordered by `views_count`. Both lists filter to approved and available products.

### Current implementation versus verification
- All 29 route files have now been connected to the refreshed styling/route context, but this does **not** mean all 28 page compositions have passed visual review.
- Store carousel structure and homepage product rails are implemented in the actual `app/page.tsx` route.
- No route is marked fully accepted. Mobile/tablet/desktop visual checks, RTL/action smoke tests, and route-by-route content audits remain outstanding.
- GitHub Actions previously passed TypeScript and production build for commit `76f5f0f0e8ff3805fc3c97d211f052ac88d588fc`. This pass does not cover later commits.
- A new CI run is required for the current branch head before the current code can be called build-verified.
- A Vercel preview deployment was READY for commit `76f5f0f0e8ff3805fc3c97d211f052ac88d588fc`; current later commits require a fresh preview deployment check.


## Third redesign wave — 2026-12-09 (Phase 1 wireframe)

The user approved a full orange-and-white redesign, beginning with the public homepage and the role-specific dashboard entry points.

Implemented in branch `feature/orange-white-total-redesign-20261209`:
- Added `app/shakh-orange-redesign.css` and loaded it after the existing global stylesheet. The stylesheet establishes an orange/white design system for the homepage, dashboard shell, common route surfaces, forms and cards.
- Rebuilt `/dashboard` as an action-first role landing page for Super Admin, merchants (all four merchant types), captains and customers. It keeps the existing live role/profile/wallet reads and points cards to the existing functional routes.
- Simplified the Super Admin navigation: the daily management links stay visible and lower-frequency setup/administration links are grouped in a collapsed "advanced management" section. All existing destinations remain reachable and active-route highlighting includes the collapsed links.
- The homepage retains its existing Supabase-backed stores, catalog rails, hero advertisements, share/reward path, support, account and cart actions; the new stylesheet changes presentation only.

Safety boundary:
- No database schema, RLS policies, RPCs, authentication rules, order state transitions, GPS logic, wallet/commission rules, PWA registration or notification behavior were changed in this phase.

Verification status:
- Branch commits are saved; this phase has not yet passed the Vercel build, authenticated role smoke tests or responsive visual review.
- This is the first wireframe/implementation wave, not completion of all 29 routes. The remaining route-by-route redesign and acceptance checks are still open.

## Fourth redesign wave — 2026-12-09 (wireframe completion + shared page language)

The first wireframe composition is now defined in the live route components, not a static mock:
- Homepage: brand/navigation/search, partner-store rail led by Shakh Store, hero advertisement, share/reward action, service benefits, dashboard introduction and support/footer.
- Role home (/dashboard): the authenticated role and live profile/wallet data determine the real action cards. Super Admin, four merchant roles, Captain and Customer have separate card order/layout variants, with a common orange/white palette.
- Dashboard shell: role-specific navigation remains intact; the Super Admin's low-frequency controls stay available in the expandable advanced group.

Second visual wave added to app/shakh-orange-redesign.css:
- Store selection is now an actual horizontal, snap-scrolling rail with circular marks on desktop and mobile.
- Marketplace category filters are horizontal and its product cards have a separate white/orange card system.
- Cart checkout surfaces and form fields use the same visual language.
- Merchant inventory/post panels and the merchant banner are orange/white; the existing post, image, camera, stock and variant controls remain in the same route.
- Captain delivery queue and map surfaces use the same palette; GPS/map actions remain in the existing page.
- Super Admin finance, pending review and management surfaces use shared panels and orange action controls; success/error status colors remain meaningful.
- Shared dashboard route headings, inputs, tables, responsive spacing and focus states are standardized.

Implementation boundary:
- This wave changes CSS presentation only. No database, RLS, authentication, RPC, API contract, order, GPS, wallet, commission, rewards, notification, PWA or Android behavior has been changed.
- The route-by-route redesign is now moving from the wireframe to page implementation. The 29-route inventory remains the acceptance checklist; a route is not called complete until its own desktop/mobile and action checks pass.

Acceptance still pending:
- Browser visual review of each route at mobile, tablet and desktop breakpoints.
- Authenticated smoke tests for Customer, Merchant, Captain and Super Admin, including order placement, merchant post create/edit/activate/deactivate, Captain GPS/status updates, wallet/top-up/commission and Super Admin review actions.
- Re-run Vercel preview and GitHub CI on this new commit before approval.
### Route coverage update — baseline applied, acceptance still open

A scan of the actual page components confirms 29 user-facing routes. The shared orange/white baseline now also covers the pages that did not use the common route class, including account/auth pages, content/support pages and the Super Admin finance root. All dashboard pages inherit shared title, input, panel, table and mobile overflow rules; semantic success/error indicators remain distinct for clarity.

| Route family | Routes covered by the shared design system | Page-specific validation |
|---|---|---|
| Public home and shopping | /, /shop, /cart | pending |
| Account and support | /login, /forgot-password, /reset-password, /delete-account, /privacy, /support | pending |
| Role dashboard | /dashboard, /dashboard/orders, /dashboard/deliveries, /dashboard/profile, /dashboard/rewards, /dashboard/store, /dashboard/store/zones, /dashboard/wallet | pending |
| Super Admin | /dashboard/admin and all 10 admin subroutes including finance | pending |

This is a shared visual baseline, not a claim that every route is fully redesigned or functionally tested. The complete route-specific content hierarchy, responsive review and action checks remain the completion criteria.
## Fifth redesign wave — detailed role pages and Super Admin workspace — 2026-12-09

- `/dashboard/orders`: added live summary metrics from the already-authorized order data (all, active, delivered, cancelled/rejected) and new card/payment-rail styling. Existing role-specific state actions, real-time order/location subscriptions, maps and WhatsApp receipt workflow remain unchanged.
- `/dashboard/profile`: clarified identity and personal-information sections; profile update RPC, captain application workflow, privacy and account-deletion links remain unchanged.
- `/dashboard/wallet`: separated wallet balance, top-up receipt submission and reward-wallet surfaces. Existing receipt validation/storage, top-up RPC, payout RPC, available/pending balance calculation and payout split remain unchanged.
- `/dashboard/rewards`: new campaign hero, metrics, creation and policy surfaces; live campaign list, copy/share, activate/deactivate and payout logic remain unchanged.
- Super Admin overview, finance, post approvals, Shakh Store orders, captain assignment/applications, categories, zones, advertisements, users, account deletion and system operations now carry the shared admin workspace design marker and page-specific panel styling.
- Secondary accent: deep teal complements orange. Orange remains primary, teal is used for secondary actions and data panels, white remains the main card surface. Semantic red/green/amber statuses are preserved.

### Behavior and verification boundary
- No database, migrations, RLS, RPC definitions, authentication, role permissions, order transitions, GPS, wallet/commission, payout, notification, PWA or Android logic was changed.
- Existing handlers, data queries, validation, and role checks remain in their original route files.
- Current route visual checks and authenticated smoke tests for all roles still need to pass on the latest preview before the redesign can be marked complete.
## Sixth redesign wave — richer card color system — 2026-12-09

### Card palette
- Shakh orange remains the primary brand and primary action color.
- Added coordinated soft card accents: teal, warm gold, coral, sage green, soft sky blue and muted lilac.
- The colors are implemented as light surface tints, top borders and matching icon chips rather than large saturated blocks, keeping text readable and the product identity coherent.

### Actual routes covered
- Homepage partner-store cards: Shakh Store remains first; other store types receive distinct soft accent colors.
- Role dashboard cards: each real navigation card has its own accent, while the main role action remains orange.
- Marketplace product cards: six repeating accent families for quicker visual scanning; product details, availability and actions stay unchanged.
- Merchant dashboard: sales/inventory summary tiles and section panels use a coordinated accent rhythm.
- Super Admin: grid-based summary cards use orange/teal/gold/coral/sage accents. Warning/success/destructive states retain their semantic colors.
- Orders, cart and account/content cards receive restrained accent edges to separate information from actions.
- Homepage brand gradient now transitions from orange to teal instead of orange to blue.

### Complete redesign sequence prepared
1. Homepage and navigation: full visual hierarchy, store-first horizontal carousel with real store imagery and location where available, category carousel, product rails and mobile/desktop header.
2. Marketplace and product details: simplified filtering, store/category context, horizontal product presentation and clear add-to-cart/share/details actions.
3. Merchant workspace: simplified post creation and editing, image/camera upload, category rules, variants, inventory, activation and deletion controls.
4. Customer journey: store browsing, product selection, cart, GPS/location request at order placement and order tracking.
5. Captain workspace: delivery queue, route/maps, GPS state, pickup/delivery actions and earnings visibility.
6. Wallet, profile and rewards: clear balance, transactions, top-up receipt, share links and payout steps.
7. Super Admin: operational overview, finance, commissions, stores/posts, captains, zones, categories, advertisements, users and system operations.

### Safety and acceptance
- This wave changes presentation and one homepage brand-gradient color only. Database, roles, RLS, RPCs, order, wallet, commission, GPS, notifications, PWA and Android behavior remain untouched.
- The full page redesign is not marked complete by adding a color layer. Each route must be rebuilt and visually/action-tested individually.
- Current CI and Vercel preview must be checked on this new head commit. Authenticated end-to-end smoke tests remain required before merge.

## Sixth redesign wave — 2026-12-09 (role workflow implementation)

Actual role dashboard and workflow improvements have been committed to `feature/orange-white-total-redesign-20261209`:

- Shared dashboard shell: active page label, current role, marketplace shortcut and role-specific primary action are visible above the route content. Existing role-specific navigation, authorization redirects and destinations remain unchanged.
- Role landing page: role-specific introductory guidance; authenticated profile loading and explicit recoverable error state; ordered action cards with clearer next-action affordances; real wallet balance only. Customer, all four merchant types, Captain, Super Admin and the restricted admin label retain separate card sets.
- Captain deliveries: a live workflow summary now calculates available pickup orders, active deliveries, delivered orders and unsettled captain share from the current loaded order list. The existing GPS tracking, live map, Waze links, status transitions and settlement RPC remain in place.
- Merchant store: a direct “add product” action now jumps to the real product form. The form starts with a three-step guide (image, product details, category/stock); all existing validation, image/camera upload, product save, variant and availability controls remain.
- Shared styles: dashboard context bar, responsive loading and error states, action card cues, captain workflow metrics, merchant posting guidance and controlled multi-colour role accents.

### Business logic boundary
- No database schema, migration, RLS policy, RPC, auth rule, role permission, wallet/commission calculation, order status transition, GPS, notification, PWA, Android wrapper or secret was changed.
- All figures shown in the new Captain summary are derived from the already-loaded orders (up to the page's existing query limit); they are clearly described as figures for the currently loaded list, not lifetime totals.
- The merchant posting guide is explanatory only; it does not alter post requirements or approval/commission rules.

### Acceptance state
- TypeScript and production build for the previous color/marketplace wave passed. The latest role-workflow commit requires a fresh CI completion and Vercel Preview readiness check.
- Authenticated smoke tests for each role and route-by-route responsive review remain pending. The 29-route checklist remains open; this wave is not a claim of full redesign completion.


## Seventh redesign wave — final card palette refinement (2026-12-09)

The previous multi-hue card rotation was too visually busy. The requested palette is now unified:
- Primary brand and action: Shakh orange.
- Main card surfaces: clean white.
- Secondary highlight: very pale, softly glowing mint green.
- Card borders and top edges: restrained orange with mint-tinted glow/shadow.
- Product, store, role dashboard, merchant, Captain, Super Admin, order, wallet, reward and checkout cards now share the same palette rather than rotating teal/gold/coral/sky/lilac backgrounds.
- Semantic alert/error/success states remain separate so users can still recognize important system statuses.
- This is a presentation-only CSS change; existing content, links, handlers, queries, authorization and business rules are unchanged.
- GitHub Actions / Vercel verification for this palette commit is pending at the time of writing.


## Eighth redesign wave — unified responsive UI/UX system (2026-12-09)

A project-wide design layer has now been added after reviewing the current route/component structure. The intended reference language is the user-approved Shakh visual concept:
- Brand/action: Shakh orange.
- Main content and cards: white.
- Calm ambient accent: luminous sky blue, used as a soft surface tint, focus ring, icon background and restrained glow.
- Typography: high-contrast dark ink headings with calmer, readable body copy and consistent Sorani line-height.
- Common component language: consistent card geometry, subtle borders, restrained shadows, rounded inputs, clear focus states and orange primary actions.
- Coverage includes the public homepage, store directory, product marketplace, product/store cards, shared dashboard shell, customer/merchant/Captain/Super Admin workspaces, orders, wallet, rewards, checkout, support and shared content forms.
- Responsive adjustments cover narrow phones, larger phones, tablets and desktop widths. Existing responsive navigation is retained.

### Scope and safety boundary
- This is a presentation-only stylesheet wave. No database schema, migrations, RLS policies, RPCs, user roles/permissions, auth flows, cart state, product data, order transitions, wallet/commission calculations, GPS/maps, notification logic, PWA registration or Android packaging was changed.
- Existing semantic alert and destructive-action colors are preserved.
- The CSS is loaded after the existing global stylesheet and design layer so these shared tokens and component treatments take precedence.
- This is not yet marked as fully accepted: CI, Preview readiness, and a real-device/responsive visual review of public and authenticated routes must pass before merge.
