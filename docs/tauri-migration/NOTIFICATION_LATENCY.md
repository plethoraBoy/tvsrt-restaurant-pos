# Notification center latency fix

The shell notification center used to wait for three heavy derived queries
(`/reports/dashboard`, `/kitchen/tickets`, `/ingredients/batches/expiring`) with
30–60 s stale times before it considered itself loaded and before any item
could render.

Changed `apps/web/src/hooks/useNotificationCenter.ts`:

- Added a dedicated read of `GET /api/v1/notifications` with `staleTime: 0` and `retry: false`, keyed by `queryKeys.notifications.all()`.
- Mapped stored notifications (`id`, `type`, `title`, `body`, `createdAt`) into center items with `db:`-prefixed IDs so they cannot collide with derived items.
- Kept the derived queries for enrichment, but they no longer block the loading state.
- `isLoading` now depends only on the fast notification query.

## Verified

- Injected a real notification through `POST /api/v1/notifications` and opened the bell: the dialog showed `Speed test notification` in 408 ms end-to-end (click plus 250 ms observation sleep).
- `GET /api/v1/notifications` completed in 232 ms including CORS preflight (HTTP 200).
- `bun run typecheck:web`: exit 0.
- `bun run test:web`: 92 files, 436 tests passed.

The test notification was deleted from the database after the check; no other notification rows were changed.
