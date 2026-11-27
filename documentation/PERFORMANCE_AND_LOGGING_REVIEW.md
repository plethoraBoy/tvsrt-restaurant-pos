# Performance and logging review (2026-11-26)

## Index review

The authoritative `backend/prisma/schema.prisma` already defines indexes for the high-traffic filters: branch/date order lookups, order status, payment/refund links, audit log actor/date/entity, kitchen tickets, stock batches, workflow runs, integrations, enterprise resources and idempotency keys. No schema or index was changed because database migrations are explicitly out of scope for this pass.

Known gap captured from the earlier audit: some menu, floor, staff, supplier and report endpoints still call `findMany` without an explicit `take`. Bounding those queries safely needs API pagination changes, so it is recorded rather than silently altered.

## Connection pooling

Production uses the Supabase transaction pooler (`DATABASE_URL`/`POSTGRES_URL`, port 6543, `pgbouncer=true`) for runtime traffic and the direct session URL (`DIRECT_URL`, port 5432) only for schema operations. `resolveDatabaseUrl()` in `backend/src/config/runtime.ts` honours `DATABASE_PROVIDER=postgresql`; `PrismaService` connects explicitly and disconnects on shutdown. Five Render services each maintain their own process-local Prisma pool; no PgBouncer process was introduced because the managed pooler already provides this.

Redis is optional (`ioredis` is an optional dependency) and is currently used only as a fast cache in front of the durable `IdempotencyKey` table, with an in-memory fallback. A Redis-backed rate limiter, distributed lock or query cache was evaluated and **not** introduced: it would add an operational dependency without evidence of a current bottleneck.

## Structured logs

`backend/src/lib/structured-logger.ts` emits one JSON object per line with ISO timestamp, level, message, request ID, method, route, status and duration. All string fields pass through `safeLogMessage()`, which removes database URLs, JWTs, Basic/Bearer headers, key=value secrets and card-like numbers. The global `StructuredLoggingInterceptor` records successful and failed Nest requests; guard failures happen before interceptors and continue to be recorded by the existing exception filter and Sentry reporter.

Verified with a live probe: `POST /api/auth/login` produced a redacted `http.request.failed` JSON line with a valid request ID.

## Audit trail

`AuditService.record()` remains the single writer, with first-class `userId`, `branchId`, `transactionRef`, `ip` and `userAgent` columns and redacted JSON for details/before/after. The new `MutationAuditInterceptor` is a backstop for write endpoints that do not call it directly, so menu/pricing, inventory, purchase orders and settings changes are now recorded without duplicating the detailed order/payment/auth audits.

## Not changed

- No database migration, index creation, or Prisma schema edit.
- No Redis service, queue or pub/sub added.
- No existing API response shape changed.
