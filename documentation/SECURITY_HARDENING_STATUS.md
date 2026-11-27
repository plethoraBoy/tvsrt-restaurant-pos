# Security hardening status (2026-11-26)

This records the verified security surface after the cloud implementation pass. No API contract, authentication flow or deployed service was replaced.

## Already present and verified by existing tests

- **Zod / DTO validation** — shared schemas in `packages/validation`, Nest schemas per module, and global `ValidationPipe({ whitelist: true, transform: true })` in `backend/src/nest/main.ts`.
- **Rate limiting** — gateway-wide `express-rate-limit` (15-minute window, `RATE_LIMIT_MAX`) plus auth-specific lockout in `AuthService`. Production defaults are strict; dev/test defaults are relaxed.
- **CORS** — `resolveCorsOrigins()` in `backend/src/config/runtime.ts` refuses localhost-only origins in production; the same list is applied to HTTP and Socket.IO.
- **Authentication / authorization** — global `JwtAuthGuard` and `PermissionsGuard`, refresh-token rotation with persisted hashes and family revocation, branch scoping, and the new page-access resolver.
- **Secure API headers** — helmet CSP, `frame-ancestors: none`, `object-src: none`, request IDs and timeouts in `main.ts`; `x-powered-by` disabled in the gateway.
- **Secret protection** — production fails fast on missing, placeholder, equal or dev JWT secrets; `.env` files are gitignored; integration secrets are references, not literals; the redaction toolkit in `backend/src/nest/common/sensitive-data.ts` is used by errors, audit rows and Sentry envelopes.
- **Input validation** — 10 MB JSON body limit, empty-body rejection for write routes, server-side recalculation of order prices/discounts/totals, UUID idempotency keys for payments/refunds.

## Added in this pass

- `apps/web/next.config.ts` now sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `X-DNS-Prefetch-Control`, a restrictive `Permissions-Policy`, and production-only HSTS for the Next.js shell. A strict CSP was intentionally not added because Next.js inline bootstrap scripts and next-intl require a nonce strategy; the API already has a helmet CSP.
- `backend/src/lib/structured-logger.ts` emits single-line JSON logs with timestamps and redacted message text.
- `backend/src/nest/common/interceptors/structured-logging.interceptor.ts` logs one redacted line per completed Nest request with correlation ID, method, route, status and duration.
- `backend/src/nest/common/interceptors/mutation-audit.interceptor.ts` plus `backend/src/nest/audit/audit-writer.module.ts` give every service a generic audit backstop for POST/PUT/PATCH/DELETE requests, recording identifiers, body **keys** (never values), error code/message (redacted), actor and branch. Auth, audit-log and health routes are excluded to avoid recursion and duplicate auth audits. This covers menu/pricing/discount, inventory, purchase orders and settings mutations that previously had no audit call, without changing any endpoint or response.

## Verified

- `corepack yarn workspace @restaurant-pos/backend typecheck` — PASS.
- `corepack yarn workspace @restaurant-pos/backend exec vitest run tests/observability.test.ts` — 3/3 PASS, including credential redaction assertions.
- Fresh backend start against the live Supabase database — `Nest application successfully started`, `/health` 200.
- Live probe `POST /api/auth/login` — 401 with a structured JSON log line containing the request ID and no credentials.
- Live audit probe `POST /api/roles` with an invalid body — HTTP 400 and an `AuditLog` row `post.roles.failed` containing only method/path/status/request ID/body keys and a redacted error message. The first probe exposed a missing explicit `@Inject(AuditService)` (Nest under `tsx` has no `design:paramtypes`); it was fixed and re-probed successfully.

## Remaining, explicitly not changed

- Legacy Express routes are still blocked in production unless `ALLOW_LEGACY_API=true`; their validation is partial and was not expanded.
- Auth lockout and webhook event de-duplication remain process-local because moving them to Redis would change deployment dependencies.
- A DB unique constraint on `Payment(orderId, reference)` and a durable integration outbox would require a migration; migrations are out of scope for this pass.
- Full negative HTTP RBAC matrix and rate-limit saturation under load remain untested.
