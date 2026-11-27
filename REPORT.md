# Skyview POS — Transformation Report

**Date:** 2026-11-22  
**Branch:** `redesign/pos-v2`  
**Foundation commit:** `1f1f05f`  
**Scope:** `restaurant-pos/` Yarn 4 monorepo (Next.js web, Express/Nest gateway, Prisma/SQLite, Expo mobile, Electron desktop). The repository-root marketing site is read-only.

> Update 2026-11-25: the legacy Vite `frontend/` workspace was removed. Build/test results below are the historical evidence captured before that removal.

## Verdict

The platform is buildable, feature-complete for the existing workflows, and commercially usable with the documented limitations below. All source fixes were made at the root cause: no suppressions, no feature removal, no schema/data reset, and no API/auth contract changes. No dependencies were added for the hardening, accessibility or QA work documented here. The branch also carries concurrent feature commits that add `nodemailer` and `qrcode.react`; those additions are not part of this blocker remediation.

The baseline is “as found”: it already includes earlier uncommitted redesign work. Comparisons in this engagement start from that state, not from the original upstream commit.

## VERIFIED

### Gates (final tree)

| Gate | Command | Result |
| --- | --- | --- |
| Lint | `corepack yarn lint` | PASS (0 errors, 0 warnings) |
| Typecheck | `corepack yarn typecheck` | PASS |
| Unit/integration suite | `corepack yarn test` | PASS — 35 files / 189 tests |
| Production build | `corepack yarn build` | PASS for backend, desktop, mobile, web, frontend bundle; only pre-existing >500 kB chunk warning |
| Critical POS E2E | `corepack yarn workspace @restaurant-pos/tests test:pos` | PASS — login → real menu item → order placed → HTTP 201 + persisted record, zero console errors |
| Contrast / labels | `node tests/ui-audit.mjs` | 39 states, 0 contrast findings, 0 unlabeled controls |
| axe | `node tests/axe-audit.mjs docs/audit` | 39 states, 0 violations |
| Controls | `node tests/control-audit.mjs docs/audit` | 39 states, 0 dead links / non-focusable role buttons / aria-disabled clickables / submit-less forms |
| Viewport regression | `node tests/viewport-regression.mjs docs/regression` | 39/39 states, 0 deltas vs baseline; no horizontal overflow at 390/768/1440 |
| Responsive / touch scan | 390/768/1440 DOM scan | PASS — 0 horizontal overflow, 0 clipped controls; 0 sub-44px targets at 390/768; 1440 uses expected 40px desktop targets |

### Release-blocker remediation

| ID | Area | Status | Evidence |
| --- | --- | --- | --- |
| B-01 | Build integrity | FIXED / VERIFIED | Async table callback, stray props and stale theme tests corrected at source. Lint, typecheck and full suite pass. |
| B-02 | Security | FIXED / VERIFIED | Shared `backend/src/config/runtime.ts` fails fast in production on missing, placeholder, dev or equal JWT secrets; dev/test fallbacks preserved. `config-secrets.test.ts` (9 tests) plus production probes. Swagger is opt-in in production. |
| B-03 | Security | FIXED / VERIFIED | `/api/auth/me` uses a `toPublicUser()` whitelist in both Nest and Express; tests assert no `passwordHash`/`roleId`. |
| B-05 | Money integrity | FIXED / VERIFIED | Backend rejects negative or over-subtotal order discounts; mapped to HTTP 400. `money.test.ts` (6 tests). |
| B-06 | Data integrity | FIXED / VERIFIED | `backend/prisma/schema.prisma` declared authoritative in `backend/prisma/README.md`, `database/README.md` and `documentation/INSTALLATION.md`. No schema/data/migration was changed. |
| B-07 | Config / observability | FIXED / VERIFIED | Explicit production CORS required, Swagger opt-in, `express-rate-limit` installed in the default Nest gateway using existing `rateLimitMax` config. `config-hardening.test.ts` (9 tests). |
| B-08 | Payment/refund integrity | PARTIAL / VERIFIED | Paid-total double count and uncapped refunds fixed in both Nest and Express paths, with part-payment, over-refund and idempotency regressions. Tender/`changeDue` tracking deliberately not added (no existing schema/API field). |

### Functional and UX evidence

- Baseline captured 39 screenshots across 13 routes at 390/768/1440 with 0 console errors, 0 failed requests and 0 horizontal overflow (`docs/baseline/BASELINE.json`).
- POS no longer sends a hardcoded `branchId`; it resolves the signed-in user’s branch or the first real branch and refuses submission if none exists.
- Shared `Tabs` only emits `aria-controls` for mounted panels; scrollable table regions (including the new business-summary table) are keyboard-focusable labelled regions; the sidebar user card includes its visible text in its accessible name; dark-chrome status badges use AA-safe pairs.
- Kitchen audio waits for a user gesture before creating `AudioContext`.
- Mobile shell: compact always-visible light/dark toggle, 5-item bottom navigation with safe-area padding, and responsive dashboard/login/POS grids. The fixed nav no longer intercepts POS cart actions: the cart footer now shrinks and scrolls inside the panel; bottom-anchored toasts clear the nav; dialogs and the theme-builder drawer remain above it.
- The merged-table card uses a dashed border instead of whole-card opacity, preserving the visual distinction while keeping all text at AA contrast.
- Attendance/clock-in authorization uses shared admin-role helper and is self-only for non-admins.
- No real payment gateway exists; card/UPI flows remain record-and-confirm workflows, not live acquisition.

## PARTIAL

- **B-04 — Authorization.** `scopedBranchId()` forces non-admin orders/shifts to their assigned branch, payment recording is guarded, feedback/staff/attendance endpoints have permission decorators, and clock in/out no longer accepts arbitrary user ids for non-admins. `rbac-regressions.test.ts` (8 tests) verifies the scoping helper and controller metadata. A full negative HTTP matrix across every role is **UNTESTED**.
- **B-08 — Tender/change tracking.** Payment/refund arithmetic is fixed, but no persisted tender or `changeDue` model was invented because no schema/API contract supports it. Adding one would change protected data contracts, so this is an explicit scope boundary rather than a claimed fix.

## UNTESTED

- Lighthouse CLI audit (not installed; no dependency added).
- Pixel-level human visual sign-off of the 39 PNG captures (automated DOM/axe/contrast checks were used instead).
- Full negative HTTP RBAC matrix for every role/endpoint combination.
- Live production startup with real secrets and CORS origin.
- Actual 429 rate-limit saturation under load (configuration and unit tests only).
- Collapsed-sidebar state and real mobile-device hardware.
- Live payment gateway acquisition (none exists in this codebase).

## Preservation and scope notes

- 201 pre-existing changed/untracked files from earlier phases were carried forward, not reset or overwritten.
- Legacy POS components coexist with active ones and were not deleted without migration.
- No database migration, seed reset, schema replacement or auth-flow change was performed.
- Root `app/` marketing site was not modified.
- No npm/yarn dependencies were added for this milestone; Playwright, `axe-core` and system Chrome were already available. `lighthouse` is not installed. Concurrent feature commits add `nodemailer` and `qrcode.react`; those are outside this remediation and are documented here for transparency.

## Reproduction

```bash
# from restaurant-pos/
corepack yarn lint
corepack yarn typecheck
corepack yarn test
corepack yarn build

# with local services running (:3000 web, :4000 gateway)
node tests/axe-audit.mjs docs/audit
node tests/control-audit.mjs docs/audit
node tests/viewport-regression.mjs docs/regression

# critical POS workflow
$env:POS_E2E_BASE_URL='http://127.0.0.1:4000'
$env:POS_WEB_BASE_URL='http://127.0.0.1:3000'
corepack yarn workspace @restaurant-pos/tests test:pos
```

Demo login for local verification only: `admin@pos.com` / `password123`.

## Evidence index

- `docs/baseline/BASELINE.json` — 39 baseline captures.
- `docs/audit/UI_AUDIT.json`, `docs/audit/AXE_RESULTS.json`, `docs/audit/CONTROL_AUDIT.json` — UI, axe and control evidence.
- `docs/regression/REGRESSION.json` — 39-state viewport regression.
- `backend/tests/` — money, RBAC, config, schema, idempotency and payment/refund regressions.
- `tests/tests/pos-critical.spec.ts` — critical POS E2E.
- `docs/audit/AUDIT_SUMMARY.md` — blocker register with VERIFIED / PARTIAL / UNTESTED status.
