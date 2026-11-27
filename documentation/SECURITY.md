# Security and operations

## Transport and HTTP hardening

The mounted Nest domain API uses Helmet for security headers, including a restrictive Content Security Policy. The policy
allows same-origin assets, inline Swagger UI assets, jsDelivr/Google Fonts for documentation, and the
configured `CORS_ORIGIN`. `frame-ancestors 'none'`, `object-src 'none'`, and `base-uri 'self'` are set.
COEP is disabled and COOP is set to `same-origin` by Helmet defaults so the browser POS client and
desktop WebView can load normally.

CORS is restricted to `CORS_ORIGIN` with credentials enabled. Authentication uses short-lived JWT
access tokens and rotating refresh tokens stored as hashes; reuse of a rotated refresh token revokes
the token family.

## Idempotency and audit

Order creation, payment recording, and refunds accept `Idempotency-Key`. Refund idempotency is enforced
in the Nest controller and in the Express compatibility adapter, so a retried request cannot create a
second refund or reverse stock twice. A replayed Express refund responds with `Idempotent-Replayed:
true`. Idempotency keys are transaction-scoped (`payments.record`, `payments.refund`) and reused keys
with different payloads are rejected. Sensitive operations write database-backed audit records.

## Secrets

Copy `.env.example` to `.env` (or set real environment variables in the deployment platform). Never commit
`.env` files. Use distinct, high-entropy values for `JWT_SECRET` and `JWT_REFRESH_SECRET`. Set
`DATABASE_PROVIDER=postgresql` and a PostgreSQL connection string for production; demo credentials are
development-only.

## Dependency audit

Run the workspace audit from `restaurant-pos/`:

```bash
AUDIT_LEVEL=high yarn security:audit
```

The repo's `security:audit` script uses `AUDIT_LEVEL` (default `high`) as the failure threshold and
exits nonzero when a finding at or above that level is present. Set `AUDIT_LEVEL` to change the
threshold; Yarn 4 has no equivalent CLI audit-level flag. Run it in CI and resolve high/critical
findings before release.

## Backups

SQLite development databases, WAL/SHM/journal files, backup archives, and PostgreSQL dump output are
ignored by Git. Create a timestamped backup with:

```bash
# SQLite: reads DATABASE_URL from .env or backend/.env
yarn backup:db

# PostgreSQL: pg_dump must be installed; DATABASE_URL must be set
DATABASE_PROVIDER=postgresql DATABASE_URL='postgresql://...' yarn backup:db
```

Backups are written to `backups/`. Copy them to durable, access-controlled storage; local backups are not
a disaster-recovery plan.

## Least privilege checklist

- Give the application database role only DML plus schema-migration rights in a maintenance window.
- Do not use the seed account in production; rotate seeded credentials immediately if demo data is ever
  loaded outside development.
- Restrict `payments.refund`, `users.manage`, and inventory adjustment permissions to named roles.
- Keep the API behind TLS in production and terminate TLS at the edge or load balancer.
- Run dependency audits and backup verification before each release.
