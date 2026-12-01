# End-to-end order submission verification — 2026-11-30

Flow: web UI → gateway (`http://localhost:8000/api/v1`) → orders service → Supabase PostgreSQL → web Orders screen.

## Result: passed

1. POS screen loaded live menu items from `/api/v1/menu-items` (HTTP 200).
2. Added Chicken Biryani (₹480) and clicked **Pay**.
3. `POST /api/v1/orders` returned **201 Created**, order number `ORD-ebb5da73c1da44c3b1eea24eabf6f033`, idempotency key `00526a6a-8f03-40ca-bff9-7d4283098191`.
4. Supabase row verified: `Order.id = 8c27d733-493b-4dd1-907e-2c64bbf0427c`, status `PENDING`, total `504`, branch `0001`; `OrderItem` row: `seed-item-biryani`, quantity 1, total 480.
5. The Orders screen now displays the new order with total ₹504.00 and detail panel (`Chicken Biryani x1`, status PENDING).

## Bugs found and fixed during the run

- **Stale cart state:** the browser's `pos_cart_v2` held a table ID no longer present in the `Table` table, causing a foreign-key 500 on order insert. Clearing the stale cart and rebuilding the order from live API data resolved it. No database data was deleted or changed.
- **Orders service panic:** `RecipeItem.quantity` is PostgreSQL `NUMERIC` but Rust decoded it as `f64`, panicking a tokio worker and returning 503. Fixed in `tvsrt-backend/services/orders/src/main.rs` by casting `ri.quantity::float8` in both recipe queries and `quantity::int4` for `OrderItem` reads.
- **Frontend contract mismatch:** `/api/v1/orders` returns a paginated `{items, total, page, pageSize}` envelope, but four web consumers treated the response as an array. Fixed in `orders/page.tsx`, `invoices/page.tsx`, `NavSearchDialog.tsx` and `AppLayout.tsx` by reading `.data.items`.

## Gates after fixes

- `bun run typecheck:web`: exit 0.
- `bun run test:web`: 92 files, 436 tests passed.
- `cargo build -p skyview-orders-service --release`: success.
- Gateway and all 12 services restarted; `/health` 200 on 8000–8012.

## Known gaps

- Socket.IO still fails in the local web dev server (`/socket.io/` → 404), so the WebView shows an OFFLINE badge; HTTP CRUD works.
- No physical printer/cash-drawer verification.
- The order was created with the injected local JWT because the seeded `password123` hashes do not match the live database; UI login itself remains unverified.
