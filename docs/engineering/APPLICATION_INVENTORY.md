# Application inventory — 2026-11-30

## Web routes (41 page.tsx files)

`admin/backend`, `admin/mobile`, `admin/mobile-server`, `admin`, `admin/subscriptions`,
`analytics`, `audit`, `automation`, `branches`, `business-settings`, `components`,
`customers`, `discounts`, `drafts`, `enterprise/[key]`, `integrations`, `inventory`,
`invoices`, `kitchen`, `loyalty`, `menu`, `orders`, `pos`, `purchase-orders`, `recipes`,
`refunds`, `reports`, `reservations`, `settings`, `shifts`, `staff`, `stations`,
`tables/live`, `tables`, `taxes`, `theme-builder`, `theme-designer`, `waste`,
`dashboard`, `login`, root page.

Page files contain 37 raw `<button>` elements and 87 `onClick` handlers; most
controls come from shared components under `apps/web/src/components`.

## Backend modules (Axum)

auth, users, roles, permissions, branches, menu, orders, payments, inventory,
customers, reports, reservations, recipes, settings, loyalty, waste, kot,
kitchen, kitchen_stations, floors, audit_logs, integrations, page_access,
automation, enterprise, subscriptions, saas, invoices, websocket, generic
fallback (~57 resource prefixes).

## Database

Supabase `public` schema: 58+ tables including identity, catalogue, ordering,
payments, kitchen, inventory, enterprise and audit tables. Row-level security is
enabled on all tables but has no policies; backend uses the `postgres` role.

## Cross-platform

- Mobile: `apps/mobile` (Expo 58 / RN 0.88) with offline SQLite outbox and SecureStore.
- Desktop: `apps/desktop` (Electron 45) with better-sqlite3 queue and IPC bridge.
