# Checkpoints (append-only)

## 2026-11-30 — Phase 0 baseline
- Repos: `tvsrt-backend`, `tvsrt-restaurant-pos` on new branch `engineering/phase0-audit`; `tsvrt-website` clean on main.
- Gates: `cargo check/test/clippy/build` PASS (16 tests); web typecheck PASS; web tests 91 files / 433 tests PASS.
- Supabase CLI absent; Docker present. Using configured production project via MCP + process-env override for local backend.
- `.env.example` updated with SUPABASE_URL / ANON_KEY / SERVICE_ROLE_KEY placeholders (service-role marked server-only).
- Next: resume CRUD loop at `/orders` and `/pos`.

## 2026-11-30 — Orders/POS and inventory workflow
- Order create → read → status → cancel: all 2xx; stock restored on cancel.
- Payment POST initially 500: structured log identified unquoted `requestHash` column
  in `IdempotencyKey` insert. Fixed quoting in payments + common idempotency helper.
- Re-run: payment 201, payments-by-order 200, refund 201; inventory adjust/set/alerts 200.
- Next: remaining 32 web pages.

## 2026-11-30 — Live module sweep
- 51/51 GET endpoints 2xx through web proxy → Axum → Supabase.
- Temporary CRUD rows created/updated/deleted for categories, suppliers, customers, kitchen stations.
- Roles CRUD verified end to end; delete of role 1000 correctly rejected (assigned user).
- Fixed generic nested fallback, POST 201, customer delete/duplicate validation, station code, invoice list.
