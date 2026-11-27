# Runtime baseline — before Phase 1 edits

Date: 2026-11-22  
Command: `corepack yarn dev` from `restaurant-pos/`  
Browser: in-app Chromium at `http://localhost:3000`

## Startup verification

| Service | Result |
| --- | --- |
| Next.js web | Started successfully on `http://localhost:3000`; ready in 397ms |
| Express/Nest gateway | Started successfully on `http://localhost:4000` |
| Socket.IO | Initialized once by the gateway |
| Demo login | `admin@pos.com` / `password123` succeeded and redirected to `/en` |

No missing dependencies were installed. No environment values were changed. No data was reset.

## Pages opened

`/en/login`, `/en`, `/en/pos`, `/en/orders`, `/en/kitchen`, `/en/menu`, `/en/tables`,
`/en/inventory`, `/en/customers`, `/en/staff`, `/en/reports`, `/en/settings`, `/ta`.

All primary English routes rendered the application shell and reached their page content. Data-backed
pages initially show `Loading…` and resolve once their API queries complete; `/en/tables` needed a
longer wait before its floor grid appeared. API calls for tables returned HTTP 304 and populated the
grid correctly.

## Browser console

No console errors on English routes after hydration.

One error appeared on the `/ta` attempt:

> Encountered a script tag while rendering React component. Scripts inside React components are never executed when rendering on the client. Consider using template tag instead.

One `net::ERR_ABORTED` RSC request (`/en?_rsc=...`) occurred during client navigation. It did not
break the page and appears to be a superseded prefetch/navigation request.

## Terminal output

Nest started successfully and mapped all expected modules. It emitted startup warnings because `tsx`
does not emit decorator metadata for `AuthController.login()`, `refresh()`, and `logout()`, so the
global `ValidationPipe` cannot infer body DTO types in the dev runtime. Production `tsc` output does
emit metadata; this remains a dev-runtime validation gap.

## Pre-change problems observed

| ID | Area | Symptom | Initial phase assignment |
| --- | --- | --- | --- |
| R-01 | Locale routing | Navigating to `/ta` renders the Tamil document title briefly, then redirects to `/en`; the UI stays English. | Phase 3 / Phase 18 |
| R-02 | Locale switch | Clicking topbar **Language → தமிழ்** does not change the URL or labels. | Phase 3 |
| R-03 | Theme/no-flash script | React warns about a `<script>` tag rendered inside a component on the Tamil boot path. | Phase 13 / 19 |
| R-04 | App shell | Brand `Skyview POS` is rendered twice: sidebar logo and topbar breadcrumb. | Phase 1 |
| R-05 | Theme builder UI | Raw key `themeBuilder.presets.title` is visible in the Theme presets tab. | Phase 1 |
| R-06 | Loading states | Text extraction shows `Loading…`; source inspection confirmed the existing `LoadingState`/`LoadingSkeleton` components already provide `role="status"`, a spinner or skeleton, and tokenized styling. Not a defect. | Closed |
| R-07 | Currency | `₹` is hardcoded throughout the rendered UI instead of locale-aware formatting. | Phase 5 |
| R-08 | English/Tamil parity | Category names appear in Tamil on English dashboard/reports selectors. | Phase 3 / 18 |
| R-09 | Dev validation | Nest emits decorator-metadata warnings under `tsx`, leaving auth bodies unvalidated in dev. | Phase 24 |

## Baseline gates

The full baseline gates were already recorded in `documentation/PHASE0_DISCOVERY.md`: lint, typecheck,
build, tests, i18n audit, and security audit all passed before this runtime session.
