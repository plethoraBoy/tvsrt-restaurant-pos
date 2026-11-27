# Restaurant POS Architecture

## Isolation boundary

Every file for this product lives under `restaurant-pos/`. The existing website at the repository
root is treated as read-only. The POS has its own package manager workspace, environment file,
dependencies, build scripts, and documentation.

## Target layout

```text
restaurant-pos/
  apps/
    web/          Next.js App Router POS and admin UI
    mobile/       Expo / React Native native clients
    desktop/      Electron shell with secure preload bridge
  backend/        Express gateway + Nest domain services, Prisma, Socket.IO
  packages/
    ui/           Web-only design system primitives
    shared/       Cross-platform constants, permissions, utilities, locales
    api-client/   Typed HTTP client with refresh rotation and idempotency
    validation/   Zod schemas shared by web, mobile, desktop, and backend
    business-logic/ Money, GST, totals, inventory, sync conflict rules
    types/        Domain contracts shared across packages
    configuration/ Environment and design token configuration
    hardware/     Printer, scanner, drawer, and display adapters
    receipts/     GST invoice, thermal, PDF, and WhatsApp document builders
  database/       PostgreSQL/SQLite Prisma schema and migrations
  documentation/  Architecture, checklist, API, database, runbooks
  scripts/        Cross-package dev/build/release helpers
  tests/          End-to-end workflow and system tests
```

## Stack decisions

- **Express gateway + Nest domain services**: Express is the single public HTTP/Socket.IO service;
  the full Nest application is mounted behind it so modular business logic, RBAC, Swagger, and tests
  remain intact.
- **Prisma**: PostgreSQL in production, SQLite only for local development/tests where the schema
  is compatible. Financial fields will use `Decimal`, never `Float`, in the production schema.
- **next-intl**: App Router localized routes for English and Tamil.
- **Theme**: exactly `light`, `dark`, and `system`, persisted and resolved before first paint.
- **Offline**: platform-specific persistence behind one shared operation/idempotency contract.
- **Hardware**: device adapters live behind an abstraction so failures degrade without crashing POS.

## Data flow

1. Web/mobile/desktop call the REST API through `@restaurant-pos/api-client`.
2. Sensitive writes are validated with `@restaurant-pos/validation` and authorized by RBAC.
3. Business calculations use `@restaurant-pos/business-logic` on both client and server where safe;
   authoritative totals, tax, payments, stock ledger, and invoices are recomputed in the backend inside
   database transactions.
4. Socket.IO broadcasts order and kitchen ticket events after transactional commits.
5. Offline operations carry a UUID operation id and idempotency key; sync reports conflicts instead of
   silently overwriting or duplicating payments.
6. Invoice rendering uses locale-aware `ReceiptSource` documents from `@restaurant-pos/receipts`;
   backend PDF output embeds Tamil fonts when Tamil text is present.

## Verification policy

No phase is marked complete without:

- relevant build/typecheck command succeeding,
- API or browser verification of the workflow,
- console/terminal errors fixed,
- checklist and documentation updated.
