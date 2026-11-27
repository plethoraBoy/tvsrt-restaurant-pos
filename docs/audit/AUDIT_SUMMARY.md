# Phase-1 audit summary (baseline "as found", 2026-11-22)

Scope: active Next.js web app + backend gateway. Evidence: `docs/baseline/BASELINE.json` (39 captures; zero console errors, failed requests, or horizontal overflow), `docs/audit/UI_AUDIT.json` (39 DOM audits), `documentation/PHASE0_DISCOVERY.md`, `documentation/RUNTIME_BASELINE.md`, and direct source review. All findings below describe the pre-change state unless marked VERIFIED PARTIAL or FIXED.

## RELEASE BLOCKERS (fix before commercial use)

| ID | Area | Finding | Evidence | Status / fix approach |
|---|---|---|---|---|
| B-01 | Build integrity | `yarn typecheck` failed with 7 errors: async table dialog callback, stray `locale` prop, and stale tests for removed palette helpers / renamed action. | Baseline gate output | FIXED at source, no suppressions: async wrapper in `tables/page.tsx`, removed stray prop/state, updated theme tests to current API/labels. VERIFIED: lint, typecheck and full test suite pass. |
| B-02 | Security | JWT dev-secret fallbacks are active in runtime config (`dev-secret`/`dev-refresh`). A default deployment can accept forged tokens if env is omitted. | `backend/src/config.ts`, `backend/src/nest/config/configuration.ts`; `.env.example` | FIXED / VERIFIED: shared `backend/src/config/runtime.ts` fails fast in production on missing, placeholder/dev or equal secrets; dev/test fallbacks preserved; `config-secrets.test.ts` (9 tests) and manual production probes. |
| B-03 | Security | `GET /api/auth/me` may expose `passwordHash`. | `PHASE0_DISCOVERY.md` R-01; `backend/src/nest/auth/auth.service.ts` | FIXED / VERIFIED: `toPublicUser()` whitelist used by both Nest and Express `/me`; `nest-api.test.ts` and `api.test.ts` assert no `passwordHash`/`roleId` and an exact public key set. |
| B-04 | Authorization | HTTP branch scoping trusts client `branchId` for orders/shifts; payment recording requires only `payments.view`; customers feedback and several user endpoints have no permission decorator. | Nest controllers; `PHASE0_DISCOVERY.md` R-02 | PARTIAL / VERIFIED UNIT: `scopedBranchId()` forces non-admin orders/shifts to their assigned branch, `payments.create` guards payment recording, feedback/staff/attendance endpoints carry permission decorators, and clock in/out no longer accepts arbitrary user ids for non-admins. `rbac-regressions.test.ts` (8 tests) verifies the scoping helper and controller metadata; a full negative HTTP matrix across every role remains UNTESTED. |
| B-05 | Money integrity | Backend `calculateOrderTotals` caps order discount per line but does not reject an order discount larger than gross subtotal; shared `pos-core` logic rejects it. | `backend/src/nest/common/money.ts`; `packages/business-logic/src/order.ts` | FIXED / VERIFIED: backend rejects negative or over-subtotal order discounts; `orders.service.ts` maps this to HTTP 400; regression tests in `money.test.ts` (6 tests) pass. |
| B-06 | Data integrity | Three conflicting Prisma schemas; two use unsafe `Float` money and the Postgres variant diverges. Only `backend/prisma/schema.prisma` is active. | `backend/prisma/schema.prisma`, `database/schema*.prisma` | FIXED / VERIFIED: `backend/prisma/schema.prisma` declared authoritative in new `backend/prisma/README.md` and `database/README.md`; `documentation/INSTALLATION.md` no longer instructs copying the stale Postgres schema; `prisma-schema.test.ts` (3 filesystem tests) passes. No schema/data/migration was changed. |
| B-07 | Observability/config | Swagger enabled by default; CORS falls back to localhost; rate limiting exists only in the legacy Express app, not the default gateway. | `nest/main.ts`, `config.ts`, `gateway.ts` | FIXED / VERIFIED: production Swagger opt-in only, explicit production `CORS_ORIGIN` required, `express-rate-limit` added in `createNestApp()` with the existing `rateLimitMax` config; `config-hardening.test.ts` (9 tests) passes. Live 429 saturation UNTESTED. |
| B-08 | Calculations | No `changeDue`/tender tracking; UI advertises "cash change". Paid-total double count and refund cap issues also remain. | `RUNTIME_BASELINE.md` R-04/R-05 | PARTIAL: paid-total double count and uncapped refunds are fixed in both Nest and Express payment paths, with part-payment, over-refund and idempotency regression tests. No persisted tender/`changeDue` model was added: there is no existing API/schema field for it and adding one would change the protected data contract. Documented as a deliberate scope boundary, not claimed as fixed. |

## ACCESSIBILITY / UI RISK (Milestone 1)

- FIXED / VERIFIED: two genuine 1.01:1 heading failures (POS header and login hero) caused by the global heading rule overriding dark-surface inheritance. Scoped CSS restores the dark-surface foreground token.
- FIXED / VERIFIED: light-theme muted/success/warning/danger/info defaults failed AA on tinted badge backgrounds. Defaults were darkened in `tokens.css` and `themeBuilderStore.ts`; the dark theme was left unchanged.
- FIXED / VERIFIED: outline neutral badges used the theme builder's neutral *text* token as an opaque *background*, producing dark-on-dark text and nested-badge failures. `tokens.css` now applies that token as foreground only and keeps soft/outline backgrounds semantic.
- VERIFIED: `tests/ui-audit.mjs` now composites translucent background layers before computing contrast. The final 39-entry audit (`docs/audit/UI_AUDIT.json`) reports **0 contrast findings and 0 unlabeled controls** on every route at 390/768/1440.
- FIXED / VERIFIED: merged guest-table cards no longer use whole-card `opacity-75`, which reduced text contrast below AA. A dashed border preserves the visual distinction while keeping foreground tokens at full strength; `docs/audit/AXE_RESULTS.json` now reports **0 violations across all 39 states**.
- FIXED / VERIFIED: the fixed mobile bottom navigation no longer intercepts POS cart actions. The cart footer shrinks and scrolls inside the panel, bottom-anchored toasts clear the nav with safe-area padding, and dialogs/drawers remain stacked above it. Final responsive scan: 0 overflow, 0 clipped controls, and no sub-44px targets at 390/768.
- INFORMATIONAL: the 44×44 CSS target heuristic flags sidebar/nav rows and small icon buttons at 1440. WCAG 2.5.8 AA requires 24×24; the desktop controls are 40px and pass AA. No dead controls were found by the static audit.
- Screenshots exist for every route at 390/768/1440 for visual review. This model cannot view images, so visual sign-off remains delegated to DOM/axe checks and user review.

## QUALITY / MAINTENANCE

- Dead legacy POS components (`PosTerminal.tsx`, `CartPanel.tsx`, `MenuBrowser.tsx`, `ItemCustomizer.tsx`, `ui.tsx`) coexist with active ones; do not delete without migration/approval.
- Earlier uncommitted redesign work is part of the baseline and must be preserved.
- VERIFIED: lint warning for unused `locale` was removed with B-01 work.
- The legacy Express auth/routes are weaker but not mounted by the default gateway; they remain a risk for alternate entrypoints (`dev:express`, tests). Any hardening must preserve API contracts.

## SCOPE NOTES

- No real payment gateway integration exists in the default runtime. Do not claim live card/UPI acquisition.
- VERIFIED: full monorepo suite passed after the fixes (35 test files / 189 tests), and `corepack yarn build` completed successfully for all workspaces. The only build warning is a pre-existing large frontend chunk (>500 kB).
- No dependencies were added for these fixes.
