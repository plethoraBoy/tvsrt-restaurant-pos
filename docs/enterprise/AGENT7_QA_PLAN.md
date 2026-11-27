# Agent 7 — Independent QA plan (PREPARATION ONLY)

Date: 2026-11-23
Root: `restaurant-pos/`
Author: Agent 7 — Independent Testing & Quality Assurance
Status: **PREPARATION COMPLETE / FINAL QA EXECUTION PENDING**

> This document prepares the independent QA harness and checklist. Implementation
> agents (E1–E4, Agent 2/3) are still editing source. **No final build/test gate has
> been run, no final approval is given, and no production-readiness claim is made.**
> The only execution performed so far is a read-only service sanity check and a
> minimal *harness validation* probe run; neither is a QA result.

---

## 1. Inputs reviewed

| Document | Purpose in this plan |
| --- | --- |
| `docs/enterprise/IMPLEMENTATION_PLAN.md` | Ownership map, E1–E4 requirements, 10 integration gates |
| `docs/enterprise/PROGRESS.md` | Service URLs, demo credentials, gate policy |
| `docs/rework/ARCHITECTURE_AUDIT.md` | Route tree, nav chain, D1–D11 defects, API/schema reality |
| `docs/rework/THEME_AUDIT.md` | One theme engine, token cascade, theme defects, backend contract |
| `docs/rework/AGENT2_RESULT.md` | Nav/breadcrumb/sidebar fixes, 128-path sweep, geometry evidence |
| `docs/rework/AGENT4_RESULT.md` | Lifecycle-only ThemeBuilder, removed duplicate drawer |
| `docs/rework/AGENT5_RESULT.md` | Scoped theme persistence contract, settings keys, 409 semantics |
| `docs/rework/AGENT6_RESULT.md` | Responsive repairs, deferred pagination ellipsis, probe pattern |
| `docs/ui-alignment/DEFECT_REGISTER.md` | BEFORE defect taxonomy and 8-width coverage |
| `package.json` | Gate command definitions |
| `apps/web/AGENTS.md`, `apps/web/package.json`, `backend/package.json`, `tests/package.json` | Correct tool invocations and script names |

No application source, schema, API, UI, theme, or test file was edited by Agent 7.

---

## 2. Baseline sanity check (read-only, performed 2026-11-23 ~05:32–05:36 UTC)

Commands run from `restaurant-pos/` on Windows/PowerShell (`curl.exe` avoids the
PowerShell `curl` → `Invoke-WebRequest` alias):

```
curl.exe -s -o NUL -w "web_status=%{http_code}\n" http://127.0.0.1:3000/
  -> web_status=307

curl.exe -s -L -o NUL -w "web_final=%{http_code} redirects=%{num_redirects} url=%{url_effective}\n" http://127.0.0.1:3000/
  -> web_final=200 redirects=1 url=http://127.0.0.1:3000/en

curl.exe -s -w "`nhealth_status=%{http_code}`n" http://127.0.0.1:4000/health
  -> {"status":"ok"}
     health_status=200
```

Verdict: **baseline services reachable**. Web `/` → `/en` 307 is the expected
locale redirect (not a routing defect). Backend health matches the required
`{"status":"ok"}` exactly.

Harness validation only (NOT a QA result): `qa/enterprise/evidence/harness-smoke*/**`.
The first three smoke attempts hit a transient `POST /api/auth/login` 500 while
implementation agents were editing; direct `curl` against both `:3000/api/auth/login`
and `:4000/api/auth/login` returned 200, and `harness-smoke-4` signed in and
completed its single route successfully. This is recorded as a mid-implementation
transient, not a final finding. The final run must have **zero** failed auth requests.

Evidence copied into this plan's harness:
`qa/enterprise/evidence/harness-smoke-4/{baseline.json,probe.json,summary.json}`.

---

## 3. Execution safety rules

1. **Services are already running. Do not stop, restart, or start another backend on
   `:4000`** (`EADDRINUSE`). Web `:3000` and backend `:4000` must remain up for the
   whole final run.
2. **Never write to `qa/alignment/before/**`.** Those are Agent 1 baseline captures
   and are read-only for this workstream. All Agent 7 output goes to
   `qa/enterprise/**`.
3. **The original gate 9 harness is unsafe.** `scripts/ui-alignment-audit.mjs`
   hard-codes writes to `qa/alignment/before/**`,
   `qa/alignment/before-report.json`, `docs/ui-alignment/DEFECT_REGISTER.md`,
   `qa/alignment/audit-summary.json` and `qa/alignment/browser-evidence.json`, with
   no output-path override. Do **not** run it. Use the QA-owned redirected runner
   `qa/enterprise/ui-alignment-safe.mjs` documented in §5.4. The original remains
   unchanged; the safe copy has been guard-verified and smoke-tested.
4. `qa/enterprise/qa-probe.mjs` refuses any `--out` that resolves outside
   `qa/enterprise/`. Keep that guard.
5. The probe performs no business mutations (no checkout, refund, receiving,
   transfer, adjustment, settings write). Negative credential attempts are
   deliberately excluded to avoid triggering E1 lockout/rate limiting; those cases
   are covered by the E1 unit/integration suites.
6. Record exact command, exit code, stdout/stderr tail, and UTC timestamp for every
   gate. Capture logs with `Tee-Object`; check `$LASTEXITCODE` after each pipeline.
7. Mechanical DOM/screenshot evidence is **not** human visual approval. The final
   report must state this explicitly.

---

## 4. Evidence layout

Replace `<RUN>` with the final run id, e.g. `final-20261123T060000Z`.

```
qa/enterprise/
├── qa-probe.mjs                                  # reusable read-only probe (created)
├── ui-alignment-safe.mjs                         # gate 9 safe redirected runner (created)
├── evidence/
│   ├── harness-smoke/                            # harness validation only, not QA
│   ├── harness-smoke-2/
│   ├── harness-smoke-3/
│   ├── harness-smoke-4/
│   ├── ui-alignment-after/                       # safe harness smoke + guard evidence
│   │   ├── guard/
│   │   │   ├── protected-hashes-before.json
│   │   │   └── guard-verification.json
│   │   ├── smoke/
│   │   │   ├── smoke-report.json
│   │   │   ├── smoke-summary.json
│   │   │   ├── smoke-defect-register.md
│   │   │   └── screenshots/**
│   │   └── smoke-cli.log
│   └── final-<RUN>/
│       ├── gates/
│       │   ├── 01-lint.log
│       │   ├── 02-typecheck.log
│       │   ├── 03-test.log
│       │   ├── 04-build.log
│       │   ├── 05-workflow.log
│       │   ├── 06-data-integrity.log
│       │   ├── 07-enterprise-coverage.log
│       │   ├── 08-enterprise-browser.log
│       │   ├── 09-ui-alignment-safe.log
│       │   └── 10-theme-persistence.log
│       ├── focused/
│       │   ├── E1-auth.log
│       │   ├── E2-pos.log
│       │   ├── E3-inventory.log
│       │   └── E4-backend-db.log
│       ├── probe/
│       │   ├── baseline.json
│       │   ├── summary.json
│       │   ├── probe.json
│       │   ├── console-errors.jsonl
│       │   ├── page-errors.jsonl
│       │   ├── failed-api.jsonl
│       │   └── screenshots/<group>-<route>-w<width>-<theme>.png
│       ├── ui-alignment-safe/                    # gate 9 redirected output
│       ├── theme-db/theme-persistence.json       # gate 10 manual results
│       └── reports/final-summary.md
```

Screenshot file naming from the probe: `<group>-<route slug>-w<width>-<theme>.png`,
e.g. `pos-pos-PENDING-w1440-dark.png`, `theme-theme-designer-w375-light.png`.

---

## 5. Gate commands — exact, from `restaurant-pos/`

PowerShell convention:

```
corepack yarn lint 2>&1 | Tee-Object qa/enterprise/evidence/final-<RUN>/gates/01-lint.log
if ($LASTEXITCODE -ne 0) { throw "Gate 1 failed" }
```

Bash equivalent: `corepack yarn lint 2>&1 | tee .../01-lint.log` then check `${PIPESTATUS[0]}`.

### 5.1 Integration gates (implementation plan §"Integration gates")

| # | Command | Log |
| --- | --- | --- |
| 1 | `corepack yarn lint` | `gates/01-lint.log` |
| 2 | `corepack yarn typecheck` | `gates/02-typecheck.log` |
| 3 | `corepack yarn test` | `gates/03-test.log` |
| 4 | `corepack yarn build` | `gates/04-build.log` |
| 5 | `$env:POS_E2E_BASE_URL="http://127.0.0.1:4000"; corepack yarn test:workflow` | `gates/05-workflow.log` |
| 6 | `corepack yarn test:data:integrity` | `gates/06-data-integrity.log` |
| 7 | `corepack yarn test:enterprise:coverage` | `gates/07-enterprise-coverage.log` |
| 8 | `corepack yarn test:enterprise:browser` | `gates/08-enterprise-browser.log` |
| 9 | **Do not run the original.** Use `qa/enterprise/ui-alignment-safe.mjs` per §5.4. | `gates/09-ui-alignment-safe.log` |
| 10 | Manual theme DB persistence procedure, §7 THEME-08..10 | `gates/10-theme-persistence.log`, `theme-db/theme-persistence.json` |

Gate 5 in bash: `POS_E2E_BASE_URL=http://127.0.0.1:4000 corepack yarn test:workflow`.

Supplementary (not a replacing gate): `node scripts/security-audit.mjs` — record under
`focused/E4-backend-db.log` as an extra E4 check.

### 5.2 Focused probes for the QA harness

```
# Full 8-width, light+dark authenticated sweep (final evidence)
node qa/enterprise/qa-probe.mjs --out=evidence/final-<RUN>/probe --run-id=run --shots=all

# Fast regression sweep while agents are still integrating (not final evidence)
node qa/enterprise/qa-probe.mjs --quick

# Area-focused reruns
node qa/enterprise/qa-probe.mjs --groups=auth,pos --widths=375,1440 --themes=light,dark
node qa/enterprise/qa-probe.mjs --groups=inventory --widths=320,768,1366 --shots=key
node qa/enterprise/qa-probe.mjs --groups=theme --widths=320,375,430,768,1024,1366,1440,1920 --themes=light,dark
node qa/enterprise/qa-probe.mjs --routes=/orders#PENDING,/pos,/inventory#batches,/admin/backend
```

### 5.3 Focused test commands for E1–E4

Run after each agent reports completion, and again as part of the final pass. Append
any new test files named in the agent's result document to the relevant command.

**E1 — AUTH & security** → `focused/E1-auth.log`

```
corepack yarn workspace @restaurant-pos/backend exec vitest run tests/nest-auth.test.ts tests/password-reset.test.ts tests/rbac-regressions.test.ts tests/permissions.test.ts tests/socket-auth.test.ts tests/legacy-users-api.test.ts --silent
corepack yarn workspace @restaurant-pos/web test --run tests/auth/apiSession.test.ts
```

Expect coverage of: valid/invalid/empty credentials, disabled/locked users,
post-logout protection, unauthorized API access, refresh after login, identical
error for bad password vs bad identifier, branch/org scoping, audit logging.

**E2 — POS business logic** → `focused/E2-pos.log`

```
corepack yarn workspace @restaurant-pos/backend exec vitest run tests/nest-orders.test.ts tests/nest-payments.test.ts tests/order.test.ts tests/money.test.ts tests/split-settlement.test.ts tests/payments-idempotency-contract.test.ts tests/idempotency.test.ts tests/receipt-tamil-pdf.test.ts --silent
corepack yarn workspace @restaurant-pos/web test --run tests/pos/terminal.test.tsx tests/pos/cartIdempotency.test.ts tests/pos/heldDrafts.test.ts tests/pos/customization.test.tsx tests/pos/layout.test.tsx tests/business/paymentIdempotency.test.ts tests/tables/split-allocation.test.ts
```

Expect coverage of: cart add/update/remove, server-side tax/discount/total
recalculation, cash/UPI/split, duplicate checkout idempotency, receipts, full and
partial refund, draft sync, stock deduction inside the order transaction boundary.

**E3 — Inventory & purchase** → `focused/E3-inventory.log`

```
corepack yarn workspace @restaurant-pos/backend exec vitest run tests/inventory-batches.test.ts --silent
corepack yarn workspace @restaurant-pos/web test --run tests/inventory/lowStock.test.ts tests/inventory/expiry.test.ts tests/inventory/batchForm.test.ts tests/inventory/supplierSummary.test.ts
```

Expect coverage of: receiving, adjustment, transfer, return-to-stock, insufficient
stock, duplicate movement prevention, concurrent-safe deduction, branch isolation.
If E3 reports new files (e.g. `backend/tests/inventory-*.test.ts`), re-run with those
paths appended before signing off.

**E4 — Backend & database** → `focused/E4-backend-db.log`

```
corepack yarn workspace @restaurant-pos/backend exec vitest run tests/prisma-schema.test.ts tests/backend-hardening.test.ts tests/hardening-regressions.test.ts tests/api.test.ts tests/nest-api.test.ts tests/enterprise-api.test.ts tests/theme-config.test.ts --silent
corepack yarn test:data:integrity
node scripts/security-audit.mjs
```

Expect coverage of: schema relationships/constraints/indexes/timestamps/soft delete,
branch/org isolation, transaction consistency, duplicate prevention, error
sanitization, shared validation, additive/reversible migrations on a temporary
seeded database.

### 5.4 Gate 9 safe runner (created and smoke-tested; full audit still pending)

`qa/enterprise/ui-alignment-safe.mjs` is now a QA-owned, parameterized copy of
`scripts/ui-alignment-audit.mjs`. The original harness is unchanged. The copy:

- defaults its output to `qa/enterprise/evidence/ui-alignment-after/<phase>/`;
- accepts `--out=<dir>` (or `--out-dir=<dir>`) and `--phase=<label>`;
- accepts `--widths=...`, `--mode=...`, `--routes=<n>`, `--max-visits=<n>` for small
  smoke runs without doing the full 1,272-visit audit;
- writes report/summary/register/browser-evidence files named after the phase inside
  that output directory;
- has a fail-fast guard: any resolved output path inside `qa/alignment/before/**`,
  equal to `docs/ui-alignment/DEFECT_REGISTER.md`, or outside `qa/enterprise/**`
  throws before browser launch. Screenshot writes are guarded at call time too.

Do **not** run `node scripts/ui-alignment-audit.mjs` directly.

Guard verification (already executed):

```
node qa/enterprise/ui-alignment-safe.mjs --out=qa/alignment/before --phase=guard-test --mode=probe --routes=1 --max-visits=1 --widths=375
  -> exit=1
  -> Error: REFUSED: OUT_DIR resolves to protected path ...\qa\alignment\before
  -> no files written
```

Small smoke test against the running app (already executed; **not** final QA evidence):

```
node qa/enterprise/ui-alignment-safe.mjs --phase=smoke --mode=probe --routes=2 --max-visits=2 --widths=375 --settle-timeout=1500 --nav-timeout=30000 2>&1 | Tee-Object qa/enterprise/evidence/ui-alignment-after/smoke-cli.log
  -> exit=0
  -> qa/enterprise/evidence/ui-alignment-after/smoke/smoke-report.json
     qa/enterprise/evidence/ui-alignment-after/smoke/smoke-summary.json
     qa/enterprise/evidence/ui-alignment-after/smoke/smoke-defect-register.md
     qa/enterprise/evidence/ui-alignment-after/smoke/screenshots/**
```

Smoke result: 3 visits (login + `/` + `/#live-operations`), 3 captured, 0 failed
visits, 0 defect rows, 0 page errors, 0 harness errors. One transient
`503 GET /api/settings/theme-config?scope=global` was recorded on `/`; this is a
mid-implementation smoke observation, not a final defect. All 1,275 protected files
under `qa/alignment/before/**` plus `docs/ui-alignment/DEFECT_REGISTER.md` and
`scripts/ui-alignment-audit.mjs` remained byte-identical (SHA-256 comparison).
Details: `qa/enterprise/evidence/ui-alignment-after/guard/guard-verification.json`.

Final gate 9 command (run only after implementation is complete):

```
node qa/enterprise/ui-alignment-safe.mjs --phase=final --mode=full 2>&1 | Tee-Object qa/enterprise/evidence/final-<RUN>/gates/09-ui-alignment-safe.log
```

Optional explicit output override (must stay under `qa/enterprise/`):

```
node qa/enterprise/ui-alignment-safe.mjs --phase=final --mode=full --out=qa/enterprise/evidence/final-<RUN>/ui-alignment-safe
```

If the guard fires, stop and escalate to the parent; never run the original.

---

## 6. Test matrix

All rows block acceptance unless the §8 allowlist applies; any exception requires an
explicit parent decision. Evidence paths are relative to
`qa/enterprise/evidence/final-<RUN>/`.

### 6.1 AUTH

| ID | Scenario | Method | Pass criterion (P0 unless noted) | Evidence |
| --- | --- | --- | --- | --- |
| AUTH-01 | Valid login with `admin@pos.com` / `password123` | Probe sign-in + E1 suite | Redirect off `/login`, session established, no 4xx/5xx auth response | `probe/probe.json` `group:auth`, `focused/E1-auth.log` |
| AUTH-02 | Empty/invalid credentials produce one generic error | E1 backend + web tests | No disclosure of password vs identifier; no 500 | `focused/E1-auth.log` |
| AUTH-03 | Disabled/locked user rejected | E1 suite | 401/423 per contract, no token issued | `focused/E1-auth.log` |
| AUTH-04 | Protected routes redirect when anonymous | Probe `auth-anon:*` | `/pos`, `/inventory`, `/theme-designer` land on `/en/login`; `redirectedToLogin=true` | `probe/probe.json` records `anonymous:true` |
| AUTH-05 | Logout invalidates session; protected API rejected | E1 suite + manual browser | 401 after logout; no silent re-auth | `focused/E1-auth.log`, `theme-db/theme-persistence.json` |
| AUTH-06 | Refresh after login rotates usable tokens | E1 suite | New access token accepted; no logout loop | `focused/E1-auth.log` |
| AUTH-07 | RBAC/branch isolation on API | E1 + E4 suites | Unauthorized role/branch gets 403; no cross-branch data | `focused/E1-auth.log`, `focused/E4-backend-db.log` |
| AUTH-08 | Audit log written for auth events | E1 suite + `/audit` probe | Events present after login/logout; no console errors | `focused/E1-auth.log`, `probe/probe.json` route `/audit` |
| AUTH-09 | No brute-force side effect from QA | Probe design | Probe never submits bad credentials | `qa/enterprise/qa-probe.mjs` source |

### 6.2 POS

| ID | Scenario | Method | Pass criterion | Evidence |
| --- | --- | --- | --- | --- |
| POS-01 | Product selection, qty/unit validation | E2 web suite + probe `/pos` | Invalid qty rejected; product list loads | `focused/E2-pos.log`, `probe/screenshots/pos-pos-w*-*.png` |
| POS-02 | Cart add/update/remove | E2 suite | Cart state matches operations; no negative totals | `focused/E2-pos.log` |
| POS-03 | Server-side discount/tax/total recalculation | E2 backend suite | Client-supplied totals ignored; arithmetic exact | `focused/E2-pos.log` |
| POS-04 | Cash / UPI / split payment | E2 suite | All three settle; split sums equal total | `focused/E2-pos.log` |
| POS-05 | Duplicate checkout idempotency | E2 suite | One order per idempotency key; no double payment | `focused/E2-pos.log` |
| POS-06 | Stock deduction boundary | E2 + E3 suites | Deduction occurs via inventory API/service in order transaction | `focused/E2-pos.log`, `focused/E3-inventory.log` |
| POS-07 | Receipt generation | E2 suite + probe `/orders` | Receipt renders/export succeeds, no 500 | `focused/E2-pos.log` |
| POS-08 | Full/partial refund and cancellation | E2 suite + probe `/refunds` | Stock restored only on valid refund; totals correct | `focused/E2-pos.log`, `probe/probe.json` route `/refunds` |
| POS-09 | Held drafts | E2 web suite + probe `/drafts` | Draft persists and resumes; no duplicate order | `focused/E2-pos.log`, `probe/probe.json` route `/drafts` |
| POS-10 | Hash deep link `/orders#PENDING` | Probe + nav check | PENDING section active; breadcrumb includes Pending Orders | `probe/probe.json` route `/orders#PENDING` |

### 6.3 INVENTORY

| ID | Scenario | Method | Pass criterion | Evidence |
| --- | --- | --- | --- | --- |
| INV-01 | Ingredients/stock/batches screens load | Probe `/inventory`, `#batches`, `#stock` | HTTP 200, data rows present, no page errors | `probe/probe.json` |
| INV-02 | Opening stock / receiving | E3 suite | Quantity and cost recorded once; no double receive | `focused/E3-inventory.log` |
| INV-03 | Adjustment with authorization | E3 suite | Unauthorized 403; authorized movement recorded | `focused/E3-inventory.log` |
| INV-04 | Transfer between branches | E3 suite | Source decremented, destination incremented, branch isolation held | `focused/E3-inventory.log` |
| INV-05 | Return-to-stock | E3 + E2 suites | Atomic with refund; no orphan movement | `focused/E3-inventory.log` |
| INV-06 | Insufficient stock | E3 suite | Rejected; no negative stock unless configured | `focused/E3-inventory.log` |
| INV-07 | Duplicate movement prevention | E3 suite | Second identical request rejected/deduped | `focused/E3-inventory.log` |
| INV-08 | Purchase orders / waste pages | Probe `/purchase-orders`, `/waste` | HTTP 200, no console/page errors | `probe/probe.json` |
| INV-09 | Movement history & reconciliation | E3 suite + probe `/inventory#batches` | History matches movements; no gap | `focused/E3-inventory.log` |

### 6.4 BACKEND / DB

| ID | Scenario | Method | Pass criterion | Evidence |
| --- | --- | --- | --- | --- |
| DB-01 | Schema integrity | E4 suite | Relationships/constraints/indexes/timestamps/soft delete valid | `focused/E4-backend-db.log` |
| DB-02 | Data integrity audit | Gate 6 | Exit 0, no orphan/invalid records in seeded DB | `gates/06-data-integrity.log` |
| DB-03 | Enterprise catalog/registry parity | Gate 7 | 8/8 checks, 164 keys match | `gates/07-enterprise-coverage.log` |
| DB-04 | API validation & error sanitization | E4 suites | Invalid bodies 400; no stack/SQL/secret in response | `focused/E4-backend-db.log` |
| DB-05 | Transaction consistency | E4 + E2/E3 suites | No partial writes on failure | `focused/E4-backend-db.log` |
| DB-06 | Duplicate prevention / optimistic concurrency | E4 suite + theme 409 test | Duplicate keys rejected; stale version 409 | `focused/E4-backend-db.log` |
| DB-07 | Migrations additive/reversible | E4 result + temporary seeded DB | `prisma migrate deploy` succeeds on fresh DB; no data loss | `focused/E4-backend-db.log` |
| DB-08 | Branch/org isolation | E4 + E1 suites | Cross-branch reads/writes denied | `focused/E4-backend-db.log` |
| DB-09 | No duplicate theme table/engine | Source audit + E4/theme tests | `Setting` + `EnterpriseRecord` only; one store/registry | `gates/02-typecheck.log`, `focused/E4-backend-db.log` |
| DB-10 | Security audit | `node scripts/security-audit.mjs` | Exit 0 or documented accepted findings | `focused/E4-backend-db.log` |

### 6.5 UI / UX

| ID | Scenario | Method | Pass criterion | Evidence |
| --- | --- | --- | --- | --- |
| UI-01 | Zero uncaught page errors | Probe `pageErrors` | `summary.pageErrors = 0` | `probe/page-errors.jsonl` |
| UI-02 | Zero console errors | Probe `console` | `summary.consoleErrors = 0` after allowlist (§8) | `probe/console-errors.jsonl` |
| UI-03 | Zero failed API responses | Probe `failedApi` | No status ≥ 400 after allowlist | `probe/failed-api.jsonl` |
| UI-04 | Page-level horizontal overflow | Probe `scroll.overflowX` | `<= 1px` at all 8 widths; toolbars may scroll internally | `probe/probe.json` |
| UI-05 | Sibling button overlap | Probe `buttonOverlap` | 0 outside allowlist | `probe/probe.json` |
| UI-06 | Control outside parent | Probe `controlOutsideParent` | 0 outside allowlist | `probe/probe.json` |
| UI-07 | Toolbar gap spread | Probe `toolbarGapSpread` | 0 outside pagination ellipsis allowlist | `probe/probe.json` |
| UI-08 | Clipped text | Probe `clippedText` | No clipped primary heading/action label; intentional `truncate` allowed | `probe/probe.json` |
| UI-09 | Dashboard cards render | Probe `/` + `moduleCards.test.ts` | 10 real catalog-keyed cards visible | `probe/screenshots/nav-root-w*-*.png` |
| UI-10 | Human screenshot review | Screenshots | Reviewer signs off visually; Agent 7 does **not** claim human approval | `probe/screenshots/**` |

### 6.6 THEME

| ID | Scenario | Method | Pass criterion | Evidence |
| --- | --- | --- | --- | --- |
| THEME-01 | One lifecycle panel, one preset UI | Probe `/theme-designer` | 1 `[data-testid="theme-lifecycle"]`, 1 library, 0 global-setting controls | `probe/probe.json`, screenshots |
| THEME-02 | `/theme-builder` alias redirects | Probe `/theme-builder` | Final URL `/en/theme-designer` | `probe/probe.json` route `/theme-builder` |
| THEME-03 | Light/dark data attribute matches request | Probe `theme.dataTheme` | `summary.themeMismatches = 0` | `probe/probe.json` |
| THEME-04 | Computed styles differ by mode | Probe `theme.cssVars` | `--background`/`--card`/`bodyColor` change light→dark; contrast maintained | `probe/screenshots/theme-*-w*-{light,dark}.png` |
| THEME-05 | No duplicate engine | Source/theme suites | One `themeBuilderStore` + one `componentRegistry`; one `themeStore` mode authority | `focused/E2-pos.log` theme file list, `gates/03-test.log` |
| THEME-06 | Preset apply updates active theme | Theme web suite + manual probe | `themeName` updated, status "Theme applied." | `gates/03-test.log`, screenshots |
| THEME-07 | Import/export/reset validation | Theme web suite | Strict validation rejects malformed bundles; reset restores defaults | `gates/03-test.log` |
| THEME-08 | Global scope persistence | Gate 10 API/DB check | `theme:global` written; survives refresh + logout/login | `theme-db/theme-persistence.json` |
| THEME-09 | Module/page/component scope persistence and precedence | Gate 10 API/DB check | `theme:module:*`, `theme:page:*`, `theme:component:*` isolated; precedence component > page > module > global > default | `theme-db/theme-persistence.json` |
| THEME-10 | Reset + optimistic concurrency | Gate 10 API/DB check | DELETE removes only selected scope; stale `expectedVersion` = 409 | `theme-db/theme-persistence.json` |
| THEME-11 | Theme profile payload contract | Agent 5 backend test | `{schema, version:number, config, library}` persisted intact | `focused/E4-backend-db.log` |

### 6.7 NAVIGATION / ROUTING

| ID | Scenario | Method | Pass criterion | Evidence |
| --- | --- | --- | --- | --- |
| NAV-01 | All rendered nav links resolve | Gate 8 + probe sweep | HTTP < 400 for all 128 unique nav paths | `gates/08-enterprise-browser.log` |
| NAV-02 | Active nav state | Probe `activeNav` | ≥1 active entry on authenticated nav routes; duplicate surface entries allowed (§8) | `probe/probe.json` |
| NAV-03 | Breadcrumb route-derived | Probe `breadcrumb` + nav tests | `/orders#PENDING` → Home › Service Operations › Order Management › Pending Orders; `/admin/backend` → Home › System Administration › Backend & API Management | `probe/probe.json`, `gates/03-test.log` |
| NAV-04 | Mobile bottom nav has 4 real items | Probe at 320/375/430 | `executiveDashboard`, `posTerminal`, `orderManagement`, `kitchenDisplaySystem` | `probe/screenshots/nav-*-w320-light.png` |
| NAV-05 | Dashboard cards use real catalog keys | `moduleCards.test.ts` | 10 cards render | `gates/03-test.log` |
| NAV-06 | Duplicate nav targets deduped | Navigation tests | One rendered link per destination; catalog frozen at 164 | `gates/03-test.log`, `gates/07-enterprise-coverage.log` |
| NAV-07 | Sidebar dark in both themes | Probe `theme.sidebarBackgroundColor` | `rgb(11, 11, 15)` in light and dark | `probe/probe.json` |
| NAV-08 | Unknown enterprise key 404s | Probe/manual | `/enterprise/<unknown>` → 404, no crash | `qa/enterprise/evidence/.../reports/final-summary.md` |
| NAV-09 | Sidebar collapsed mode | Manual browser + screenshot | Icons only, tooltips, no horizontal overflow | screenshots stored in `probe/screenshots/**` |

### 6.8 RESPONSIVE

| ID | Scenario | Method | Pass criterion | Evidence |
| --- | --- | --- | --- | --- |
| RESP-01 | Required widths | Probe `widths` | 320, 375, 430, 768, 1024, 1366, 1440, 1920 all visited | `probe/summary.json` |
| RESP-02 | Required themes | Probe `themes` | light **and** dark at every width | `probe/summary.json`, screenshots |
| RESP-03 | Screenshot coverage | Probe files | Every selected route × width × theme has a PNG (`--shots=all` final) | `probe/screenshots/**` |
| RESP-04 | Specific Agent 6 repairs | Probe routes | No TOOLBAR_CENTER_MISMATCH / CONTROL_OUTSIDE_PARENT / CARD_ROW_MISMATCH / BUTTON_OVERLAP on `/reports`, `/audit`, `/customers`, `/automation`, `/integrations`, `/tables`, `/kitchen` outside §8 | `probe/probe.json` |
| RESP-05 | Enterprise responsive gate | `node tests/enterprise-responsive.mjs` (read-only manifest) | 158 routes enumerated, no generation error | `gates/09-ui-alignment-safe.log` |
| RESP-06 | Pagination ellipsis | Probe `/audit` | Only known 36px spread with uniform 4px button gaps (§8) | `probe/probe.json` route `/audit` |

### 6.9 BUILD / DEPLOY

| ID | Scenario | Method | Pass criterion | Evidence |
| --- | --- | --- | --- | --- |
| BUILD-01 | Lint | Gate 1 | Exit 0, 0 errors/warnings | `gates/01-lint.log` |
| BUILD-02 | Typecheck | Gate 2 | Exit 0, no TS errors (including all test files) | `gates/02-typecheck.log` |
| BUILD-03 | Unit/integration suite | Gate 3 | All workspace suites pass; record file/test counts | `gates/03-test.log` |
| BUILD-04 | Production build | Gate 4 | Exit 0; web + backend build artifacts produced | `gates/04-build.log` |
| BUILD-05 | Workflow E2E against live backend | Gate 5 | Exit 0 with `POS_E2E_BASE_URL=http://127.0.0.1:4000` | `gates/05-workflow.log` |
| BUILD-06 | Enterprise browser QA | Gate 8 | Exit 0; no unexplained browser errors | `gates/08-enterprise-browser.log` |
| BUILD-07 | Brand/deploy invariants | Source check + desktop config | `Sky View`, `Skyview POS`, `brand/source/logo-white.svg`, `com.restaurantpos.desktop` unchanged | `gates/04-build.log` + result docs |
| BUILD-08 | No production-ready claim | Final report | Report explicitly says execution results only, no approval | `reports/final-summary.md` |

---

## 7. Gate 10 — theme persistence verification procedure

Use the existing API (no new tables). From `restaurant-pos/`, using a temporary token
from a fresh login (do not print the token into evidence):

1. `GET /api/settings/theme-config?scope=global` → record `effective.themeName`,
   `layers.global.version`.
2. `PUT /api/settings/theme-config` with a distinctive `themeName` and
   `value.components.button.light.radius` under `scope=global` → record envelope.
3. Repeat for `scope=module&moduleId=serviceOperations`,
   `scope=page&pageKey=posTerminal`, and
   `scope=component&pageKey=posTerminal&componentId=button`.
4. `GET` each selector → assert effective precedence:
   component > page > module > global > system default, and that
   `layers.sources` attributes each resolved key to the expected scope.
5. Reload `/en/theme-designer`, then sign out and sign in again → values unchanged.
6. `PUT` with stale `expectedVersion` → 409; correct version → 200, version +1.
7. `DELETE` the component scope only → effective falls back to page; other scopes
   still present.
8. Restore any verification rows via the same API and confirm no leftover
   `theme:*` rows beyond the pre-existing baseline. Record all outcomes in
   `theme-db/theme-persistence.json`.

---

## 8. Defects that may legitimately remain (false-positive suppression)

These are documented/intentional and must **not** be raised as new blocking defects
during final QA unless they regress from the recorded baseline.

| # | Observation | Why it is acceptable |
| --- | --- | --- |
| 1 | `GAP_INCONSISTENT` on `/audit` and `/audit#activity`: `gaps=[4,4,40,4]`, spread 36px at all widths | Intentional 32px `…` ellipsis plus two 4px gutters in shared `packages/ui/src/pagination.tsx`; the four *button* gaps are uniformly 4px. Agent 6 explicitly deferred it. Track as P1, not a new defect. |
| 2 | Two identical active nav links on `/` at mobile widths | Sidebar/drawer and bottom nav are separate rendered surfaces; `aria-current` appears once per surface. Deduplicate by `href` per surface when assessing D4. |
| 3 | `net::ERR_ABORTED` on in-flight `/api/*` requests during rapid route navigation | Harness artifact from moving to the next route before all queries finish. Only a `response.status >= 400` or a request that stays failed after settle is actionable. |
| 4 | `clippedText` rows on long sidebar labels / card titles | `truncate`/ellipsis is intentional at narrow widths. Fail only if a primary `h1`/`h2` or action label is clipped without ellipsis or becomes unreadable. |
| 5 | Web `/` responds 307 → `/en` 200 | Expected locale redirect; do not report as broken routing. |
| 6 | `/en/theme-builder` redirects to `/en/theme-designer` | Documented compatibility alias. |
| 7 | `/enterprise/theme-profiles` page 404s while API works | API-only descriptor excluded from the public catalog (ARCHITECTURE_AUDIT §1, D4). Not a rendered nav link. |
| 8 | Only 128 unique nav paths rendered from a 164-item catalog | Five duplicate targets are deduped in `navigation.ts` while catalog/backend parity is frozen; at most one active item per pair is expected. |
| 9 | `--tabs-radius: 999px` (tokens.css) vs runtime `8px` registry default; dead `--tabs-alignment`; boot/runtime token divergence | Known pre-existing theme divergence documented in THEME_AUDIT §5–6. Record as known; only block if Agent 3/4 acceptance explicitly requires it fixed or if it causes a visible regression. |
| 10 | `data-appearance` / `data-builder-appearance` value drift; boot-only dead vars | Documented attribute drift, no CSS consumer. Not a functional failure. |
| 11 | Studio favorites/recent/device/state not persisted | Local-only by design; scoped **theme config** persistence is the contractual requirement. |
| 12 | 24px touch targets in the `/tables` move pad at <1024px | Intentional scoped WCAG 2.5.8 smaller-target exception (arrow keys also supported). Do not apply the generic 44px rule here. |
| 13 | Horizontally scrollable report/audit toolbars | Agent 6's deliberate repair for matching control baselines. Only page-level `document.scrollWidth - innerWidth` counts as overflow. |
| 14 | Dark-theme probe visits that time out during sign-in | Existing harness/auth flake seen in Agent 6 evidence. Retry once at the same width/route before recording; classify as harness error, not geometry failure. |
| 15 | Enterprise archive DELETE response stringifies nested arrays | Agent 5 note: POST/GET preserve the exact payload used by the web flow. Persistence is validated on POST/GET. |
| 16 | Legacy permission strings (`manage_menu`, …) in seed data | Compensated by `backend/src/nest/common/effective-permissions.ts`; not a new RBAC system. |
| 17 | Navigation layout/favorites/pinned/recent still localStorage-only | Documented D9; persistence scope for this rework is theme config, not nav preferences. |
| 18 | Transient mid-implementation `POST /api/auth/login` 500 during smoke runs | Not present in direct curl checks; `harness-smoke-4` succeeded. Must be absent in the final run, but do not report as a final defect from preparation evidence. |

---

## 9. Final execution order

1. Confirm all implementation agents (E1–E4, Agent 2/3) report completion and list
   final test files.
2. Re-check services (§2 commands); stop if either is down and escalate — do **not**
   restart backend `:4000` yourself.
3. Run focused E1–E4 commands (§5.3), saving logs.
4. Run gates 1–4 (§5.1); fix/report failures before continuing.
5. Run gate 5 with `POS_E2E_BASE_URL`, then gates 6–8.
6. Re-confirm the gate 9 safe runner guard (§5.4), then run the full safe audit.
7. Run the full probe:
   `node qa/enterprise/qa-probe.mjs --out=evidence/final-<RUN>/probe --run-id=run --shots=all`.
8. Execute gate 10 theme persistence procedure (§7).
9. Triage findings against §8; open new defects only for regressions outside the
   allowlist; re-run the affected focused probe/group to confirm.
10. Write `qa/enterprise/evidence/final-<RUN>/reports/final-summary.md` with gate
    exit codes, test counts, summary.json numbers, screenshot inventory, open
    defects and explicit statement that no human visual approval is claimed.
11. Append the final result to `docs/enterprise/PROGRESS.md` (parent-owned) and hand
    the consolidated acceptance decision to the parent. **Agent 7 does not mark the
    application production-ready.**

---

## 10. Current status

- Harness prepared: `docs/enterprise/AGENT7_QA_PLAN.md`, `qa/enterprise/qa-probe.mjs`,
  `qa/enterprise/ui-alignment-safe.mjs`.
- Baseline services verified: web 307 → 200, backend health 200 `{"status":"ok"}`.
- Harness validation: `qa/enterprise/evidence/harness-smoke*/**` and
  `qa/enterprise/evidence/ui-alignment-after/**` (not QA results).
- Gate 9 safe runner is created, guard-verified and smoke-tested; original harness
  unchanged and 1,275 protected files byte-identical.
- **Final QA execution: PENDING.** No final build, test, browser, full alignment, or
  theme-persistence gate has been run or approved. Final production-readiness
  decision remains with the parent.
