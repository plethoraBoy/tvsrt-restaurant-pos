# Persistent checklist — started 2026-11-30

Branch: `engineering/phase0-audit` in both `tvsrt-restaurant-pos` and `tvsrt-backend`.
Main already contains the pushed repairs through POS `c1e67c1` / backend `2eca542`.

| # | Page / module | Status | Files touched | Evidence |
|---|---|---|---|---|
| 1 | Roles (`/admin`) | DONE | `rust-backend/src/modules/roles/mod.rs`, `middleware/auth.rs` | HTTP: GET 200, POST 201, PUT 200, DELETE 204 temp; DELETE 1000 → 400 reason |
| 2 | Page access (`/admin`) | DONE | `modules/page_access/mod.rs` | Matrix GET 200; SQL temp copy/reset/upsert verified |
| 3 | Plans/tenants (`/admin/subscriptions`) | DONE | `modules/saas/mod.rs` | GET 200; temp CRUD verified |
| 4 | Categories (`/menu`) | DONE | generic fallback | temp POST/PUT/DELETE 2xx |
| 5 | Suppliers (`/purchase-orders`) | DONE | generic fallback | temp POST/PUT/DELETE 2xx |
| 6 | Customers (`/customers`) | DONE | `modules/customers/mod.rs` | temp POST/PUT/DELETE 2xx |
| 7 | Kitchen stations (`/stations`) | DONE | `modules/kitchen_stations/mod.rs` | temp POST/PUT/DELETE 2xx |
| 8 | Invoices (`/invoices`) | DONE | `modules/invoices/mod.rs` | list + by-order 200 |
| 9 | Orders/POS (`/orders`, `/pos`) | DONE (API) | `modules/orders/mod.rs`, `modules/payments/mod.rs` | live workflow: create 201, read 200, status 200, cancel 200, pay 201, payments 200, refund 201 |
| 10 | Inventory (`/inventory`) | DONE (API) | `modules/inventory/mod.rs` | adjust 200, set 200, low-stock alerts 200 |
| 11 | All other 32 web pages | NOT_STARTED | — | static inventory only |
| 10 | Android screens | BLOCKED | — | no JDK/device |
| 11 | Electron screens | BLOCKED | — | hardware tests unavailable |
| 12 | Supabase local stack | BLOCKED | — | `supabase` CLI absent; using configured project |

Next: continue with remaining web pages, starting with `/orders`, `/pos`, `/inventory`.
