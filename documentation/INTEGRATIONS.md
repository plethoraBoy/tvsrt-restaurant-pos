# Integrations — Configuration Framework and Status

**Date:** 2026-11-22  
**Status:** The **framework is implemented but disabled by default**. Configuration registry, provider adapter boundary, raw-body webhook verification, event deduplication, audit hooks and a secret-free status endpoint are in code. **WhatsApp Business Cloud API and live payment acquisition remain Pending / Not configured** until credentials and a real PSP adapter are supplied.  
**Code:** `backend/src/config/integrations.ts`, `backend/src/integrations/*`, registered by `backend/src/nest/app.module.ts`; raw-body capture in `backend/src/nest/main.ts`.  
**Related audit:** `documentation/MISSING_MODULE_INVENTORY.md`, `documentation/PHASE0_DISCOVERY.md`, `documentation/SECURITY.md`, `documentation/OFFLINE.md`.

## 1. Current state (verified)

| Capability | Current behavior | Status |
|---|---|---|
| WhatsApp | `GET /api/invoices/:id/share/whatsapp` and `buildWhatsAppShareUrl()` produce an **`https://wa.me/...` share URL** with a localized text template. The user must open WhatsApp and send the message manually. There is no Business Cloud API client, no message send, no template management, and no webhook. | **Pending / Not configured** (WhatsApp Business Cloud API) |
| Card payments | Operator records a card payment through `/api/payments` after confirming an external terminal result. No authorization, capture, tokenization, or settlement with an acquirer. | **Record-and-confirm only**; real gateway **Pending / Not configured** |
| UPI payments | Operator records a UPI payment after confirming an external app/terminal result. No VPA verification, collect request, or payment-status callback. | **Record-and-confirm only**; real gateway **Pending / Not configured** |
| Payment webhooks | Framework endpoints verify raw-body HMAC signatures, deduplicate event IDs and audit failures, but apply no business effect. | **Framework implemented / provider Pending** |
| WhatsApp webhooks | Framework endpoints handle the GET challenge and signed POST callbacks; no message/template business effect is applied. | **Framework implemented / Cloud API Pending** |
| Integration status | `GET /api/integrations/status` (settings.view) exposes a secret-free capability snapshot. | **Implemented** |
| Push notifications | No push provider configured; Expo Go does not provide production push. | **Pending / Not configured** |
| Password-reset email | Optional Gmail SMTP via `GMAIL_USER`, `GMAIL_PASS`, `MAIL_FROM`; fails soft when absent. | Implemented, optional |
| Offline mutation retries | Existing offline queue sends `Idempotency-Key` and retries with exponential backoff; it is not an integration outbox for third-party calls. | Implemented for local API sync only |

**Explicit caveat:** current WhatsApp is only a `wa.me` share URL. Card and UPI are record-and-confirm. **No live payment acquisition exists in this codebase.**

## 2. Status register

| Integration | Required for | Status |
|---|---|---|
| WhatsApp Business Cloud API | Outbound invoice/order messages, delivery receipts, inbound replies | **Pending / Not configured** |
| Real payment gateway / PSP | Live card/UPI authorization, capture, refund, webhook reconciliation | **Pending / Not configured** |
| Webhook signature/verification layer | Trusting any provider callback | **Framework implemented** (HMAC + timestamp + dedup; no business effect) |
| Integration outbox and retry worker | Durable third-party delivery and reconciliation | **Pending / Not configured** |
| Push notification provider | Mobile/desktop alerts | **Pending / Not configured** |
| Secrets manager integration | Production credential storage and rotation | **Pending / Not configured** |

## 3. Configuration-driven framework (implemented, disabled by default)

The runtime shape implemented in this phase is:

1. **Config registry** — `resolveIntegrationConfig()` validates all opt-in integrations from environment variables. Any enabled provider with missing or placeholder credentials fails fast at startup. `INTEGRATIONS_ENABLED=false` is the default and disables every provider.
2. **Provider adapters** — `backend/src/integrations/adapters.ts` defines `WhatsAppAdapter` and `PaymentAdapter` interfaces. A configurable Cloud API template-message adapter exists; payments expose only the disabled adapter because no real PSP adapter has been implemented. Disabled adapters throw `IntegrationNotConfiguredError` rather than faking success.
3. **Inbound webhook verifier** — `POST /api/integrations/webhooks/whatsapp` and `POST /api/integrations/webhooks/payments` verify HMAC signatures against the exact raw bytes captured in `main.ts`. Payment callbacks also accept timestamped `t=…,v1=…` signatures with tolerance enforcement. WhatsApp GET challenge verification uses constant-time token comparison.
4. **Event deduplication and audit** — verified event IDs are claimed once per `(provider, eventId)` within `INTEGRATION_EVENT_DEDUP_TTL_SECONDS`; verification failures and accepted events write `AuditLog` entries when `INTEGRATION_AUDIT_ENABLED=true`.
5. **Business-effect boundary** — webhook responses are `{ received: true, duplicate, applied: false }`. No order, payment, invoice, loyalty, or table state is changed by these endpoints. This prevents an unverified or partial provider from marking an order paid.
6. **Operator visibility** — `GET /api/integrations/status` requires `settings.view` and returns only booleans, provider names and retry settings; no tokens, secrets or signatures are exposed.

**Still pending:** the durable outbox/retry worker, real PSP adapters, reconciliation of payment intents, and any business effect from webhook events. The in-memory dedup store is process-local; a multi-instance deployment must replace it with Redis or a database-backed table before relying on it for production deduplication.

## 4. Required configuration values

### 4.1 Existing runtime values (already read by code)

These are not integration features, but they are prerequisites for safe external connectivity. Exact names as used in the repository:

| Variable | Required value / constraint |
|---|---|
| `NODE_ENV` | `production` in deployment; triggers strict JWT and CORS validation. |
| `CORS_ORIGIN` | Explicit frontend origin(s), comma-separated; must not be a localhost fallback in production. |
| `JWT_SECRET` | Distinct, high-entropy, non-placeholder value; required in production. |
| `JWT_REFRESH_SECRET` | Different high-entropy value; must not equal `JWT_SECRET`. |
| `JWT_ACCESS_TTL` | e.g. `15m`. |
| `JWT_REFRESH_TTL` | e.g. `7d`. |
| `DATABASE_PROVIDER` | `sqlite` for local dev; `postgresql` for production. |
| `DATABASE_URL` | Connection string for the authoritative schema (`backend/prisma/schema.prisma`). |
| `REDIS_URL` | e.g. `redis://localhost:6379`; optional cache/idempotency backend. |
| `RATE_LIMIT_MAX` | Production default `1000`; read by `backend/src/config/runtime.ts` but absent from `.env.example` — set explicitly. |
| `SWAGGER_ENABLED` | Opt-in in production (`true`/`1`); default off in production, on in dev unless `false`. Absent from `.env.example` — set explicitly. |
| `NEXT_PUBLIC_API_BASE_URL` | `/api` (web proxy). |
| `NEXT_PUBLIC_SOCKET_URL` | e.g. `http://localhost:4000`. |
| `NEXT_PUBLIC_DEFAULT_LOCALE` | `en` (supported: `en`, `ta`). |
| `NEXT_PUBLIC_DEFAULT_APPEARANCE` | `system` (supported: `light`, `dark`, `system`). |
| `EXPO_PUBLIC_API_BASE_URL` | e.g. `http://localhost:4000/api`. |
| `EXPO_PUBLIC_SOCKET_URL` | e.g. `http://localhost:4000`. |
| `DESKTOP_WEB_URL` | e.g. `http://localhost:3000`. |
| `GMAIL_USER`, `GMAIL_PASS`, `MAIL_FROM` | Optional SMTP password-reset configuration; use an app password, never the account password. |
| `DEV_CONTROL_TOKEN`, `NEXT_PUBLIC_ENABLE_API_TESTER_WRITES`, `BACKEND_CONTROL_URL`, `WORKSPACE_ROOT` | Development-only backend controls; must not be set in production. |

### 4.2 Proposed external-integration values — Not configured

**All values below are read by `backend/src/config/integrations.ts`. They are present in `.env.example` with disabled defaults, but remain `Not configured` until real credentials/providers are supplied.**

| Variable | Example value | Purpose |
|---|---|---|
| `INTEGRATIONS_ENABLED` | `false` | Global kill switch for all outbound integration calls. |
| `WEBHOOK_PUBLIC_BASE_URL` | `https://api.example.com` | Public HTTPS origin used for provider webhook registration. |
| `INTEGRATION_AUDIT_ENABLED` | `true` | Write integration events to `AuditLog`. |
| `INTEGRATION_OUTBOX_ENABLED` | `false` | Enable durable outbox/retry worker. |
| `INTEGRATION_RETRY_MAX_ATTEMPTS` | `5` | Maximum delivery attempts (matches offline sync rule). |
| `INTEGRATION_RETRY_BASE_MS` | `1000` | Initial backoff. |
| `INTEGRATION_RETRY_MAX_MS` | `60000` | Backoff ceiling. |
| `INTEGRATION_EVENT_DEDUP_TTL_SECONDS` | `86400` | Webhook event-id retention window. |

**WhatsApp Business Cloud API — Pending / Not configured**

| Variable | Example value | Purpose |
|---|---|---|
| `WHATSAPP_ENABLED` | `false` | Per-integration flag. |
| `WHATSAPP_API_VERSION` | `v21.0` | Graph API version; pin explicitly. |
| `WHATSAPP_BASE_URL` | `https://graph.facebook.com` | API origin. |
| `WHATSAPP_PHONE_NUMBER_ID` | `<phone-number-id>` | Sender phone-number identifier. |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | `<waba-id>` | Business account identifier. |
| `WHATSAPP_ACCESS_TOKEN` | `<long-lived-token>` | System-user token with message send/template permissions. |
| `WHATSAPP_APP_SECRET` | `<app-secret>` | HMAC secret for `X-Hub-Signature-256`. |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | `<random-verify-token>` | GET challenge verification token. |
| `WHATSAPP_TEMPLATE_NAMESPACE` | `<namespace>` | Approved template namespace, where applicable. |
| `WHATSAPP_DEFAULT_LOCALE` | `en` | Fallback template locale; `ta` templates require separate approval. |

**Real payment gateway / PSP — Pending / Not configured**

| Variable | Example value | Purpose |
|---|---|---|
| `PAYMENTS_PROVIDER` | `none` | Provider selector: `none`, or one explicitly supported adapter. |
| `PAYMENTS_ENABLED` | `false` | Per-integration flag; `false` preserves record-and-confirm behavior. |
| `PAYMENTS_PROVIDER_BASE_URL` | `<provider-api-origin>` | Provider API origin. |
| `PAYMENTS_MERCHANT_ID` | `<merchant-id>` | Merchant/account identifier. |
| `PAYMENTS_API_KEY` | `<key-id>` | Public/key identifier. |
| `PAYMENTS_API_SECRET` | `<secret>` | Server-side API secret. |
| `PAYMENTS_WEBHOOK_SECRET` | `<webhook-secret>` | Provider webhook signing secret. |
| `PAYMENTS_WEBHOOK_TOLERANCE_SECONDS` | `300` | Maximum accepted signature age. |
| `PAYMENTS_CURRENCY` | `INR` | Expected currency for amount validation. |
| `PAYMENTS_TIMEOUT_MS` | `5000` | Outbound request timeout. |
| `PAYMENTS_MAX_ATTEMPTS` | `5` | Retry ceiling for safe/idempotent calls. |
| `PAYMENTS_CAPTURE_MODE` | `manual` | Capture policy; default to manual review until reconciliation is proven. |

## 5. Webhook and signature requirements (future implementation)

The framework endpoints exist, but they only verify, deduplicate and acknowledge events. The items below describe the enforced rules plus the remaining production acceptance gates.

- **Transport:** HTTPS only, public origin from `WEBHOOK_PUBLIC_BASE_URL`; no token in the URL.
- **Raw body:** verify signatures against the exact raw request bytes before JSON parsing or any body transformation.
- **WhatsApp challenge:** handle the subscription handshake using `hub.mode=subscribe`, `hub.verify_token` compared with `WHATSAPP_WEBHOOK_VERIFY_TOKEN` in constant time, and echo `hub.challenge` only on success.
- **WhatsApp signature:** require `X-Hub-Signature-256: sha256=<hex>`; compute HMAC-SHA256 with `WHATSAPP_APP_SECRET` over the raw body and compare in constant time. Reject missing, malformed or mismatched signatures.
- **Payment signature:** verify the provider's signature header (for example `X-Razorpay-Signature` HMAC-SHA256 or `Stripe-Signature` timestamped scheme) with `PAYMENTS_WEBHOOK_SECRET`, enforce `PAYMENTS_WEBHOOK_TOLERANCE_SECONDS`, and reject stale or unsigned events.
- **Event deduplication:** key by `(provider, eventId)` (and WhatsApp message/status id where applicable); replayed events must return success without a second business effect.
- **Payload validation:** never trust client-reported success. Confirm amount, currency, order/payment reference and merchant id against local records before changing order, payment, table or invoice state.
- **Acknowledgement:** persist the event durably first, then return `2xx`. Unverifiable events return `4xx` and are never processed.
- **Out-of-order events:** states must be idempotent and monotonic; a delayed failure must not overwrite a confirmed terminal state without reconciliation.

## 6. Idempotency and audit requirements

- Reuse the existing `Idempotency-Key` convention and store (`IdempotencyKey` table / Redis) with payload hashing; a replay with a different body must be rejected.
- For webhooks, derive the deduplication key from `(provider, eventId)`; for outbound calls, reuse the stable offline operation key. **Never generate a new key for a retried payment** (existing `documentation/OFFLINE.md` rule).
- One external effect per key: no duplicate gateway charges, duplicate refunds, duplicate loyalty adjustments, or duplicate WhatsApp messages.
- Write `AuditLog` records for: integration config changes, webhook verification failures, payment create/capture/refund attempts and outcomes, message send attempts and outcomes, manual overrides, and retries/dead-lettering.
- Audit fields should include actor/system, branch, provider, event/idempotency key, entity reference, amount/currency where relevant, outcome, and timestamp. Never store raw tokens, signatures, secrets, or full customer PII in audit records.

## 7. Secrets handling

- Inject secrets as environment variables from a secret manager in production; never commit `.env` or place secrets in `NEXT_PUBLIC_*` / `EXPO_PUBLIC_*` variables.
- Keep WhatsApp access token/app secret, gateway API secret and webhook secret server-side only.
- Rotate provider credentials and webhook secrets on a defined schedule and immediately on suspected exposure; support two active webhook secrets during rotation.
- Follow existing production fail-fast behavior: missing, placeholder, equal or localhost-fallback values must prevent startup rather than silently degrade.
- Redact secrets, signatures and card/UPI identifiers in logs and error responses. Local record-and-confirm flows must not begin logging sensitive instrument data.
- Desktop credential storage should continue to use the existing Electron `safeStorage` approach; mobile should use secure token storage.

## 8. Retries, reconciliation, and failure handling

- Retry safe/idempotent calls with exponential backoff between `1000` and `60000` ms, at most `5` attempts, with jitter.
- Respect provider rate limits and `429`/`Retry-After`; do not retry non-idempotent capture/refund without the original idempotency key.
- Persist intended calls in a future outbox; dead-letter after the retry ceiling and surface failures in operations tooling.
- Run a reconciliation pass for payments stuck between “created” and “captured/failed”; compare local `Payment` rows with provider status and correct state through audited operations.
- On integration failure, preserve current behavior: local record-and-confirm remains usable, with clear operator messaging that no live acquisition or message delivery occurred.
- Do not mark an order settled, invoice final, or table released solely on an unverified webhook.

## 9. Test checklist (future implementation gates)

- [x] Config validation: missing/placeholder secrets and disabled flags behave correctly (unit coverage in `backend/tests/integrations.test.ts`).
- [x] WhatsApp handshake: valid verify token echoes challenge; invalid token is rejected.
- [x] WhatsApp signature: valid HMAC accepted; malformed, missing and modified-body signatures rejected.
- [x] Payment signature: valid signature and timestamp accepted; stale and tampered payloads rejected.
- [x] Event deduplication: repeated provider event IDs are acknowledged as duplicates without a second effect.
- [ ] Idempotency: replay returns original result; different payload for the same key is rejected; concurrent duplicates create one effect.
- [ ] Payments: authorization success, decline, timeout, partial capture, full/partial refund, over-refund rejection, and no paid-total double count.
- [ ] State integrity: order/payment/table/invoice transitions remain correct under out-of-order webhooks.
- [ ] WhatsApp send: success, provider error, rate limit, opt-out, phone normalization, EN/TA template text, and Tamil rendering.
- [ ] Audit: every required event is recorded; secrets and PII are redacted from logs and audit fields.
- [ ] Retry: backoff bounds, max attempts, dead-lettering, and reconciliation of stuck payment intents.
- [ ] Failover: with integrations disabled or the network down, record-and-confirm flows still work and no live delivery is claimed.
- [ ] Regression: `yarn lint`, `yarn typecheck`, `yarn test`, `yarn build`, `yarn i18n:audit`, POS critical E2E, and `yarn security:audit` remain green.
- [x] EN/TA catalog review for any newly introduced user-facing strings, including identical-value entries (38 new shared keys in each catalog, no missing counterparts and no identical EN/TA values; 12 new builder labels, no identical values).

## 10. Scope statement

This phase created the framework code, webhook routes, config template entries and tests listed above; no commit was made. WhatsApp Business Cloud API and real payment gateways remain **Pending / Not configured**: the only current WhatsApp behavior in POS flows is a `wa.me` share URL, webhook callbacks apply no business effect, and card/UPI remain record-and-confirm with no live acquisition.
