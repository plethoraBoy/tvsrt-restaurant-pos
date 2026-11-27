# Offline-first architecture

## Operation contract

Every offline mutation is represented by `OfflineOperation<T>` from `@restaurant-pos/types` with:

- `id`: unique operation identifier
- `idempotencyKey`: stable UUID used by the API to deduplicate writes
- `type`: `CREATE_ORDER`, `UPDATE_KITCHEN_STATUS`, `RECORD_PAYMENT`, `UPDATE_TABLE`, `STOCK_ADJUSTMENT`
- `payload`: validated request body
- `attempts`, `status`, `lastError`: sync telemetry

Use `createOfflineOperation()` from `@restaurant-pos/business-logic`; never generate keys manually.

## Platform persistence

| Platform | Current store | Notes |
| --- | --- | --- |
| Web | IndexedDB queue in `apps/web/src/lib/queueStore.ts`, exposed through `offlineQueue.ts` | Durable entries, synchronous in-memory mirror, and one-time migration from the legacy `localStorage` queue |
| Mobile | Expo SQLite queue in `apps/mobile` | Durable native queue |
| Desktop | Electron main-process local store; secrets via `safeStorage` | Durable main-process queue and encrypted credentials |

The web queue stores entries under the `pos-offline-queue` IndexedDB database. `hydrateQueue()`
loads durable entries on startup, `enqueueEntryAsync()` writes through to IndexedDB, and legacy
`localStorage` records are imported once without changing their idempotency keys.

## Implemented behavior today

- The api-client attaches `Idempotency-Key` to every mutation.
- Backend order create, payment record, refund, refresh-token rotation, and stock reversal are
  idempotent.
- Mobile and desktop persist queued operations locally for retry.
- Web queue operations can be enqueued, listed, retried, cleared, and flushed through `syncQueue()`.
- `createSyncEngine()` retries with exponential backoff, records attempts and last errors, and emits a
  sync report instead of silently dropping failures.
- Conflicts support `SERVER_WINS`, `LOCAL_WINS`, and `MANUAL` policies; equal versions go to `MANUAL`.
- `SyncStatus` is mounted in web Settings and displays pending, syncing, synced, conflict, and failed
  states.
- Retry/backoff, conflict-resolution, queue durability, and duplicate-prevention tests live under
  `apps/web/tests/offline/`.

## Sync rules

1. Validate the queued payload with shared Zod schemas before enqueueing.
2. Send `Idempotency-Key` on every mutation; never generate a new key for a retried operation.
3. Retry with exponential backoff between 1s and 60s, maximum 5 attempts.
4. Payment operations are never retried with a new idempotency key.
5. Conflicts use explicit rules: `SERVER_WINS`, `LOCAL_WINS`, or `MANUAL`. Equal versions go to `MANUAL`.
6. The UI displays pending, syncing, synced, conflict, and failed states; failures are never silent.

## Conflict examples

- Kitchen status: server wins by default because kitchen truth is authoritative.
- Cart/order draft: local wins until the order is submitted.
- Payment: manual review; automatic overwrite is forbidden.
- Stock adjustment: manual review when both local and server versions changed the same ingredient.

## Verification

```bash
yarn workspace @restaurant-pos/web test
yarn workspace @restaurant-pos/mobile test
yarn workspace @restaurant-pos/desktop test
```

Real offline/network-transition testing on physical devices and the packaged desktop runtime remains
environment-dependent and is not claimed by these unit tests.
