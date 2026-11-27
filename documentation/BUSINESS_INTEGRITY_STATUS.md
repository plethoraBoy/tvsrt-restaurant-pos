# Business data integrity status (2026-11-26)

No database migration or production data change was made in this pass. Existing protections were inspected and the pure test set was run; DB-backed tests remain gated on a disposable PostgreSQL instance.

## Verified by inspection

- **Idempotent order creation** — `IdempotencyService.run` with a durable unique `(scope, key)` row, SHA-256 payload hash, 24-hour TTL and COMPLETED replay; `OrdersService.create` wraps creation and conditional inventory deduction in a Prisma transaction; P2002 order-number retries.
- **Duplicate payment prevention** — `PaymentsService.record` requires a UUID idempotency key, uses an optimistic order row lock, caps the payment at the outstanding amount, and records invoice/status in the same transaction. Refunds aggregate prior refunds before allowing another.
- **Transactions** — orders, payments, refunds, stock adjustments, batches, auth token families, automation runs and kitchen updates all use `prisma.$transaction`.
- **Refund tracking** — `Refund` model, refund actor from JWT, aggregate refund cap, conditional full-refund stock reversal, and refund report grouping.
- **Inventory consistency** — atomic conditional `updateMany` stock decrements, idempotent reversal claims in `stock-idempotency.ts` and `lib/stock.ts`, batch ledger via `IngredientBatch`/`BatchUsage`, and regression tests for repeated cancellation/refund.
- **Event delivery** — webhook HMAC verification, event de-duplication, persisted `WorkflowRun` rows with retry, and post-commit Socket.IO emits. There is no durable third-party outbox yet.

## Verified by running tests

`corepack yarn workspace @restaurant-pos/backend exec vitest run tests/config-hardening.test.ts tests/config-secrets.test.ts tests/prisma-schema.test.ts tests/observability.test.ts` — **4 files / 26 tests passed**.

## Not changed, by explicit instruction

- No new unique index on `Payment(orderId, reference)`; that needs a migration. Application-level idempotency and optimistic locking remain the enforcement points.
- No database outbox table for at-least-once webhook/socket delivery; the existing workflow-run table remains the durable retry mechanism for automations.
- No `BatchUsage` credit on full refund was added; recorded as INV-1 in `CLOUD_AUDIT_AND_ARCHITECTURE.md`.
- The legacy Express route generation remains behind `ALLOW_LEGACY_API` and was not modified.

## Blocked / not verified

- DB-backed suites (`idempotency`, `payments-idempotency-contract`, `nest-orders`, `nest-payments`, `inventory-stock`, `inventory-batches`, `e2-pos-business`) require the disposable `skyview_test` database. Running them against the live Supabase database would mutate production data, so they were not run here.
- Multiple simultaneous orders, payment race conditions and offline-to-online reconciliation therefore remain **NOT VERIFIED** in this environment.
