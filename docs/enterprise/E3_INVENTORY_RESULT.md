# E3 — Inventory & Procurement Result

**Date:** 2026-11-23  
**Agent:** Enterprise Agent E3 (Inventory & Stock)  
**Scope:** `backend/src/nest/inventory/**`, `backend/src/routes/ingredients.ts`, `apps/web/src/components/inventory/**`, `apps/web/src/app/[locale]/(app)/inventory/page.tsx`, `backend/tests/inventory-stock.test.ts`, and this report.  
**Not edited by E3:** Prisma schema/migrations, POS/order/payment files, auth/nav/sidebar/theme files, backend settings/enterprise files, shared locale files, or any other agent's files.

All commands below were run from `restaurant-pos/` unless the working directory is shown. Logs and screenshots are under `C:\Users\Admin\AppData\Local\Temp\opencode\`.

---

## 1. Executive summary

E3 centralized every owned stock mutation in `InventoryStockService`, added transaction/idempotency/authorization enforcement, repaired the purchase receiving UI to use the atomic backend API, replaced client-only low-stock behavior with backend reorder alerts, and removed the missing translation key that was producing repeated browser console errors.

Verified outcomes:

- **Backend focused tests:** 21/21 passed (`backend-hardening` 11 + E3 inventory 10).
- **Full backend suite:** 41 files, 260 tests passed.
- **Backend typecheck:** exit 0, no diagnostics.
- **Web lint:** exit 0, no output.
- **Web tests:** 70 files, 353 tests passed.
- **Web typecheck:** exit 0, no output.
- **Live API:** health 200; admin login 200; all exercised inventory/procurement GET endpoints returned 200.
- **Browser:** 8 viewports (320–1920 px), 0 console errors, 0 page errors, 0 document-level horizontal overflow, 0 inventory API responses ≥400.
- **No mock data:** implementation writes through Prisma; tests use the seeded temporary test DB; browser evidence uses the running seeded dev environment.
- **No destructive DB change:** live/dev DB was not migrated or cleared by E3. `yarn test:db` recreated only `backend/prisma/test.db`.
- **E3 did not edit any Prisma schema or migration.** Unrelated uncommitted schema/migration changes already present in the worktree were left untouched. Section 9 records exact additive proposals for E4/parent review.

---

## 2. Verified defects and fixes

| ID | Area | Verified defect | E3 fix | Evidence |
|---|---|---|---|---|
| E3-STK-01 | Stock writes | Stock mutations were scattered and could be applied without one shared transaction/idempotency boundary. | Added `InventoryStockService` with `run(tx?)`, `applyDelta`, and operation claims; legacy Express route now delegates to the same service. | Source inspection; focused tests. |
| E3-STK-02 | Negative stock / reasons | Decrements could drive stock below zero; `ADJUSTMENT`, `SPOILAGE`, `WASTAGE`, etc. could omit a reason. | `applyDelta` uses conditional `updateMany(... quantity >= decrement)` by default; negative stock only when `inventory.allowNegativeStock.v1` is explicitly true; mandatory reasons for manual types. | Opening/adjustment test, concurrent deduction test. |
| E3-STK-03 | Actor authorization | Body-supplied actor fields could be trusted. | Nest and Express controllers overwrite `branchId` and `actorId` from authenticated context; service records `userId` from that actor only. | `backend-hardening.test.ts` and source inspection. |
| E3-STK-04 | Sale deduction | Duplicate order deductions and partial/atomicity risks. | Order-keyed idempotency (`sale:<branch>:<orderId>`), branch/order match check, canonical sorted lines, caller transaction support, and exact decimal strings. | Sale/return test; concurrent deduction test. |
| E3-STK-05 | Customer/supplier returns | Refund could credit stock twice; supplier return could exceed received quantity. | Customer return honors both current idempotency and legacy `stock.reversal.v1:<orderId>` / `ORDER_REVERSAL:<orderId>` markers; supplier return validates branch+ingredient+PO item and decrements `receivedQty`. | Sale/return and supplier-return tests. |
| E3-STK-06 | Receiving | Client-side receipt markers could disagree with server state; receipt could be applied more than once. | UI posts to `/ingredients/purchase-orders/:id/receive`; server atomically updates inventory, `receivedQty`, PO status, ledger, optional batch, and idempotency. Removed `useReceiptMarkers.ts`. | Receiving test; browser sweep; UI source. |
| E3-STK-07 | Transfer / branch isolation | Invalid branch/product combinations and incomplete transfer ledgers were possible. | Validates source/destination branch and ingredient existence, rejects same-branch transfer, writes paired `TRANSFER_OUT`/`TRANSFER_IN` movements. | Transfer/isolation test. |
| E3-STK-08 | Reservation | A released reservation could still be committed; release could derive the wrong delta. | Release restores stored reservation movements; commit checks the release claim and rejects with 409. | Reservation test. |
| E3-STK-09 | Damaged/expired stock & reconciliation | Batch write-off could leave aggregate stock inconsistent or omit reason. | `writeOffBatch` requires reason, conditionally decrements batch quantity, writes `BatchUsage`, ledger movement, and aggregate stock change in one operation; reconciliation compares active batch totals to aggregate stock. | Write-off/reconciliation test. |
| E3-STK-10 | Movement history / status | Batch usage history had no unified branch-scoped view. | `GET /inventory/movements` merges `StockAdjustment` and `BatchUsage` records with filters and limit 1–500. Branch scoping is applied by controller. | Source inspection; live API 200. |
| E3-PO-01 | Purchase lifecycle | PO totals were client-trusting; approval/receipt/invoice/payment state was fragmented. | Server calculates GST total, stores tax metadata, supports approve→receive→invoice→payment, and exposes supplier balance. | New lifecycle test. |
| E3-PO-02 | Supplier balance | `openPurchaseOrderValue` included `RECEIVED` and `CANCELLED`-excluded rows, overstating open exposure. | Filter changed to `status: { in: ["DRAFT", "ORDERED"] }`. | Lifecycle test expects `0.00` after full receipt. |
| E3-WEB-01 | Console error | Repeated `IntlError: MISSING_MESSAGE: Could not resolve common.labels.reason`. | Replaced with existing `business.common.reason` in both supported locales. | Playwright probe after fix: `errors: []`; viewport sweep: 0 console errors at all widths. |
| E3-WEB-02 | UX permission/invalidation | Inventory write controls were not consistently gated and mutations left stale views. | Added `canManage` gating and invalidated `inventory`, `reorder-alerts`, `purchaseOrders`, and batch queries after stock changes. Nest `@Permissions` remains authoritative. | Source inspection; web tests. |

---

## 3. Files changed by E3

### Modified

- `backend/src/nest/inventory/inventory.controller.ts`
- `backend/src/nest/inventory/inventory.module.ts`
- `backend/src/routes/ingredients.ts`
- `apps/web/src/app/[locale]/(app)/inventory/page.tsx`
- `apps/web/src/components/inventory/IngredientBatchPanel.tsx`
- `apps/web/src/components/inventory/LowStockAlerts.tsx`
- `apps/web/src/components/inventory/PurchaseOrderReceivePanel.tsx`

### Added

- `backend/src/nest/inventory/stock-values.ts`
- `backend/src/nest/inventory/stock.schemas.ts`
- `backend/src/nest/inventory/stock-idempotency.ts`
- `backend/src/nest/inventory/stock.service.ts`
- `backend/tests/inventory-stock.test.ts`
- `docs/enterprise/E3_INVENTORY_RESULT.md`

### Deleted

- `apps/web/src/components/inventory/useReceiptMarkers.ts` — client receipt markers are no longer authoritative.

---

## 4. Stable contract exposed for E2

### 4.1 Preferred service boundary

Import from `backend/src/nest/inventory/stock.service.ts`:

```ts
type DecimalLike = string | number | Prisma.Decimal;

interface StockLineInput {
  ingredientId: string;
  quantity: DecimalLike;
}

interface SaleDeductionCommand {
  branchId: string;
  orderId: string;
  lines: StockLineInput[];
  actorId?: string | null; // internal service field; never trust it from HTTP
  reason?: string;
  idempotencyKey?: string;
}

interface CustomerReturnCommand extends SaleDeductionCommand {}

interface StockOperationResult {
  replayed: boolean;
  branchId: string;
  movements: Array<{
    id: string;
    ingredientId: string;
    type: string;
    quantity: string; // exact decimal string, 3 places
    reason: string | null;
  }>;
  inventory: Array<{ ingredientId: string; quantity: string }>;
}

interface SaleDeductionResult extends StockOperationResult {
  orderId: string;
  deductions: Array<{ ingredientId: string; quantity: string; remaining: string }>;
}
```

Callable methods:

```ts
inventoryStock.deductStockForSale(command: SaleDeductionCommand, tx?: Prisma.TransactionClient)
inventoryStock.returnCustomerStock(command: CustomerReturnCommand, tx?: Prisma.TransactionClient)
```

**Atomicity rule for E2:** pass the order-creation/refund Prisma transaction client as `tx` when order rows and stock must commit or roll back together. When `tx` is omitted, the service opens its own transaction. Do not wrap a service call that already receives a transaction in a second nested application-level transaction.

**Validation performed by the service:** branch exists; order exists and `order.branchId === command.branchId`; every ingredient exists; quantities are finite decimals with at most 3 places; stock cannot go negative unless explicitly configured.

### 4.2 Idempotency contract

- Scope: `inventory.stock.v1`.
- Keys are operation-namespaced, e.g.:
  - `sale:<branchId>:<orderId>`
  - `customer-return:<branchId>:<orderId>`
  - `receive:<branchId>:<purchaseOrderId>:<sourceRef>`
  - `adjust:<branchId>:<sourceRef>`
  - `transfer:<branchId>:<sourceRef>`
- `requestHash` is SHA-256 over a canonicalized payload (`stock-idempotency.ts`). Reusing a key with different details returns **409**.
- A completed replay returns the first stored response with `replayed: true` and performs no second stock write.
- An in-progress claim returns **409**; the existing unique `(scope, key)` constraint is the final concurrency authority.
- New callers must supply `sourceRef`. Legacy `adjust`/`set` callers without one get a derived reference, but new code should not rely on that.

### 4.3 HTTP endpoints

All paths are under the Nest `/api` prefix. All endpoints require `Authorization: Bearer <token>`. `actorId` sent in a body is ignored and replaced by the authenticated user id.

| Method | Path | Permission | Contract / behavior |
|---|---|---|---|
| POST | `/api/ingredients/inventory/adjust` | `inventory.manage` | Signed `quantity`, `type`, mandatory reason for manual types, `sourceRef`, optional `idempotencyKey`. Creates one ledger movement. |
| POST | `/api/ingredients/inventory/set` | `inventory.manage` | Absolute target quantity; internally writes one `RECONCILIATION` delta. |
| POST | `/api/ingredients/inventory/deduct` | `orders.create` | `{ branchId, orderId, lines: [{ ingredientId, quantity }] }`; idempotent per order; supports `tx` only via service call. |
| POST | `/api/ingredients/inventory/returns/customer` | `orders.update` | Same shape as deduct; restores stock once per order and honors legacy reversal markers. |
| POST | `/api/ingredients/inventory/transfer` | `inventory.manage` | `{ branchId, destinationBranchId, ingredientId, quantity, reason, sourceRef }`; paired movements. |
| POST | `/api/ingredients/inventory/reserve` | `inventory.manage` | `{ branchId, lines, reason, sourceRef }`; atomic hold with ledger. |
| POST | `/api/ingredients/inventory/reserve/release` | `inventory.manage` | Restores the stored reservation quantities. |
| POST | `/api/ingredients/inventory/reserve/commit` | `inventory.manage` | Closes the hold; rejected if already released. |
| POST | `/api/ingredients/inventory/supplier-return` | `inventory.manage` | `{ branchId, ingredientId, quantity, reason, sourceRef, purchaseOrderItemId? }`; decrements received qty when PO item supplied. |
| GET | `/api/ingredients/inventory/reconciliation?branchId=&ingredientId=` | `inventory.view` | Returns `{ current, batchTotal, variance, batchCount }` as decimal strings. |
| POST | `/api/ingredients/inventory/reconcile` | `inventory.manage` | `{ branchId, ingredientId, reason, sourceRef }`; applies batch-derived variance. |
| GET | `/api/ingredients/inventory/status?branchId=` | `inventory.view` | Branch-scoped status with `OK`/`LOW`/`OUT`. |
| GET | `/api/ingredients/inventory/movements?branchId=&ingredientId=&type=&from=&to=&limit=` | `inventory.view` | Unified `STOCK_ADJUSTMENT` + `BATCH_USAGE` history, newest first; `limit` 1–500. |
| GET | `/api/ingredients/reorder/alerts?branchId=` | `inventory.view` | Reorder alerts with `suggestedOrderQty` and `leadTimeDays`. |
| GET / PUT | `/api/ingredients/inventory/config/allow-negative` | view / `settings.manage` + admin | Reads/sets `inventory.allowNegativeStock.v1`; PUT requires a reason. |
| POST | `/api/ingredients/purchase-orders` | `inventory.manage` | Creates PO with server-calculated total and stored tax metadata. |
| POST | `/api/ingredients/purchase-orders/:id/approve` | `inventory.manage` | DRAFT → ORDERED; idempotent. |
| POST | `/api/ingredients/purchase-orders/:id/receive` | `inventory.manage` | `{ branchId, sourceRef, lines: [{ purchaseOrderItemId, quantity, batchCode?, expiryDate? }] }`; atomic receipt. |
| GET | `/api/ingredients/suppliers/:id/balance` | `inventory.view` | Invoices, payments, `invoiced`, `paid`, `outstanding`, `openPurchaseOrderValue`. |
| POST | `/api/ingredients/suppliers/:id/invoices` | `inventory.manage` | Provisional supplier invoice in `Setting` JSON, idempotent by supplier+reference. |
| POST | `/api/ingredients/suppliers/:id/payments` | `inventory.manage` | Provisional supplier payment in `Setting` JSON, idempotent by supplier+reference. |
| POST | `/api/ingredients/batches/:id/write-off` | `inventory.manage` | Mandatory reason; reduces batch + aggregate stock and writes `BatchUsage`. |

Legacy Express equivalents under `/api/ingredients/...` delegate to the same service: `POST /inventory/adjust`, `/inventory/set`, `/inventory/deduct`, `/inventory/returns/customer`, `/inventory/movements`, `/purchase-orders`, `/purchase-orders/:id/approve`, `/purchase-orders/:id/receive`.

### 4.4 Error semantics

- **400:** validation failure, missing reason, invalid branch/ingredient, insufficient stock, exceeding PO outstanding quantity, conflicting purchase-order item.
- **403:** missing permission or cross-branch access attempt.
- **404:** order/batch/reservation/PO not found.
- **409:** duplicate operation reference, payload hash mismatch, in-progress claim, duplicate batch code, cancelled/received PO receiving, released reservation commit, duplicate supplier reference.

---

## 5. Verification commands and exact results

### 5.1 Backend

```text
$ yarn test:db
Applied 11 migrations; backend/prisma/test.db recreated.

$ yarn typecheck
(no output)
exit=0

$ yarn vitest run tests/inventory-stock.test.ts tests/backend-hardening.test.ts --reporter=verbose
Test Files  2 passed (2)
     Tests  21 passed (21)
  Duration  2.76s
```

The 10 E3 inventory tests cover:

1. opening stock once, negative opening rejection, absolute set-stock correction;
2. atomic PO receive, `receivedQty`, PO status, optional batch, idempotent replay;
3. sale deduction, customer return once, insufficient-stock rollback;
4. one winner among two concurrent deductions exceeding stock;
5. mandatory reasons, non-negative enforcement, configured-negative behavior, duplicate blocking;
6. branch-to-branch transfer with paired movements and invalid-branch rejection;
7. reserve/release/commit with released-commit rejection;
8. supplier return against received PO quantity;
9. approve→receive→invoice→payment→supplier balance;
10. damaged batch write-off, reconciliation variance, and correction.

```text
$ yarn test
Test Files  41 passed (41)
     Tests  260 passed (260)
  Duration  57.48s
```

Final full-suite log: `C:\Users\Admin\AppData\Local\Temp\opencode\e3-backend-full.log`.

Isolated verification of files that had earlier appeared in a shared-DB-order snapshot:

```text
tests/nest-orders.test.ts         5 passed, duration 1.16s
tests/idempotency.test.ts         4 passed, duration 680ms
tests/kitchen-tickets.test.ts     2 passed, duration 1.16s
tests/nest-payments.test.ts       5 passed, duration 1.49s
tests/split-settlement.test.ts    1 passed, duration 1.04s
```

Earlier isolated `tests/api.test.ts` + `tests/e1-auth-security.test.ts` snapshot:

```text
Test Files  1 failed | 1 passed (2)
     Tests  1 failed | 15 passed (16)
  Duration  7.64s

Expected: "The request could not be completed."
Received: "The email or password is incorrect."
Test: Auth > rejects a malformed password before credential lookup
```

All `e1-auth-security.test.ts` tests passed in that run. The failure is in `tests/api.test.ts`, outside E3 scope, and did not recur in the final full-suite run. E3 does not claim ownership of it.

### 5.2 Web

```text
$ yarn lint
(no output)
exit=0

$ yarn test
Test Files  70 passed (70)
     Tests  353 passed (353)
  Duration  16.34s
```

```text
$ yarn typecheck
(no output)
exit=0
```

Logs: `C:\Users\Admin\AppData\Local\Temp\opencode\e3-web-lint.log`, `e3-web-tests.log`, and `e3-web-typecheck.log`.

After changing `common.labels.reason` → `business.common.reason`, the focused Playwright inventory probe reported:

```json
{
  "info": {
    "title": "Skyview POS",
    "url": "http://127.0.0.1:3000/en/inventory",
    "headings": ["Inventory & recipes", "Chicken", "Onion", "Paneer", "Rice", "Tomato"]
  },
  "errors": []
}
```

---

## 6. Live API evidence

Reused the running backend at `http://127.0.0.1:4000`; did not stop or restart it.

```json
{
  "health": { "status": 200, "body": { "status": "ok" } },
  "login": {
    "status": 200,
    "user": "admin@pos.com",
    "tokenLength": 223
  }
}
```

Read-only endpoint probe (`e3-api-evidence.js`, output `e3-api-evidence.json`):

| Endpoint | Status | Observed result |
|---|---:|---|
| `/api/ingredients` | 200 | 5 rows |
| `/api/ingredients/inventory` | 200 | 5 rows, first `quantity: "20"` |
| `/api/ingredients/reorder/alerts` | 200 | 0 rows |
| `/api/ingredients/suppliers` | 200 | 0 rows |
| `/api/ingredients/purchase-orders` | 200 | 0 rows |
| `/api/ingredients/inventory/config/allow-negative` | 200 | `{ "allowNegativeStock": false }` |
| `/api/ingredients/batches` | 200 | 0 rows |
| `/api/ingredients/batches/expiring` | 200 | 0 rows |
| `/api/ingredients/inventory/status?branchId=<main>` | 200 | 5 rows, first `status: "OK"` |
| `/api/ingredients/inventory/movements?branchId=<main>&limit=5` | 200 | 0 rows |
| `/api/ingredients/inventory/reconciliation?branchId=<main>&ingredientId=ing-0` | 200 | `current: "20.000"`, `batchTotal: "0.000"`, `variance: "-20.000"` |

No supplier existed in the seeded dev data, so supplier-balance HTTP was not exercised live; the service path is covered by the focused lifecycle test.

---

## 7. Browser / responsive evidence

Headless Playwright logged in as `admin@pos.com` / `password123`, visited `/en/inventory`, cycled through all five inventory tabs, and measured each viewport. Script: `C:\Users\Admin\AppData\Local\Temp\opencode\e3-viewport-evidence.js`; full report: `...\e3-viewport-evidence\report.json`.

| Width | Console errors | Page errors | Document horizontal overflow | Max outside-viewport interactive items | Max interactive overlap | Max clipped-text candidates | 5 inventory GET statuses |
|---:|---:|---:|---|---:|---:|---:|---|
| 320 | 0 | 0 | false | 3 | 3 | 0 | all 200 |
| 375 | 0 | 0 | false | 2 | 3 | 0 | all 200 |
| 430 | 0 | 0 | false | 1 | 2 | 0 | all 200 |
| 768 | 0 | 0 | false | 3 | 2 | 2 | all 200 |
| 1024 | 0 | 0 | false | 0 | 0 | 0 | all 200 |
| 1366 | 0 | 0 | false | 0 | 0 | 0 | all 200 |
| 1440 | 0 | 0 | false | 0 | 0 | 0 | all 200 |
| 1920 | 0 | 0 | false | 0 | 0 | 0 | all 200 |

Measured paths:

```text
/api/ingredients                 200
/api/ingredients/inventory       200
/api/ingredients/reorder/alerts  200
/api/ingredients/suppliers       200
/api/ingredients/purchase-orders 200
```

Additional sweep facts:

- 80 inventory API responses were observed across the 8 viewports; **none** returned status ≥400.
- Document `scrollWidth` never exceeded viewport width; page-level horizontal overflow was false for every tab at every width.
- Outside-viewport and overlap candidates at 320–768 were confined to the horizontally scrollable Radix tab strip and its scroll buttons (e.g. `Batches` / `Scroll to next tab`), not to page content. At ≥1024 these counts were 0.
- The two 768 px clipped-text candidates were the tab strip container itself (`scrollWidth 542`, `clientWidth 422`), which is intentionally horizontally scrollable.
- Screenshots: `e3-viewport-evidence\inventory-{320,375,430,768,1024,1366,1440,1920}.png`.
- Automated DOM measurements only; **no human visual approval is claimed**.

---

## 8. Remaining risks / known limitations

1. **No first-class schema for several lifecycle records.** Transfers, reservations, supplier invoices/payments, and supplier returns are persisted through `StockAdjustment`, `BatchUsage`, `IdempotencyKey`, and `Setting` JSON because schema edits were forbidden. This works and is tested, but it is not ideal for reporting or DB-enforced provenance. See Section 9.
2. **Movement history batch rows lack branch/ingredient IDs.** `BatchUsage` does not store them, so `GET /inventory/movements` returns `branchId: null` and `ingredientId: null` for `BATCH_USAGE` rows. Filtering by batch parent IDs is applied, but first-class columns require the schema proposal below.
3. **Historical isolated API-test mismatch** remains documented in Section 5.1; E3 did not modify that file and the final full suite passed.
4. **No live mutating smoke test** was run against the seeded dev DB, to avoid changing business data. Mutation behavior was verified against `backend/prisma/test.db`.

---

## 9. Proposed Prisma changes (NOT applied by E3)

E3 did not modify any schema or migration file; unrelated E4 schema/migration changes in the same worktree were not touched. The following is an exact additive proposal for E4/parent review. It is intentionally backward-compatible: new tables start empty, new columns are nullable, and no existing row is deleted or rewritten.

### 9.1 Add fields/indexes to existing `StockAdjustment`

```prisma
model StockAdjustment {
  // existing fields unchanged: id, branchId, branch, ingredientId, ingredient,
  // type, quantity, reason, userId, user, createdAt, existing indexes

  operationKey     String?  @unique
  sourceRef        String?
  orderId          String?
  purchaseOrderId  String?

  @@index([branchId, type, createdAt])
  @@index([branchId, sourceRef])
  @@index([orderId])
  @@index([purchaseOrderId])
}
```

**Reason:** first-class operation/source provenance on the ledger currently used for every stock movement; `operationKey` gives the DB a direct duplicate guard instead of relying only on the separate `IdempotencyKey` lookup.

### 9.2 Add nullable branch/ingredient columns to existing `BatchUsage`

```prisma
model BatchUsage {
  // existing fields unchanged

  branchId     String?
  branch       Branch?     @relation(fields: [branchId], references: [id])
  ingredientId String?
  ingredient   Ingredient? @relation(fields: [ingredientId], references: [id])

  @@index([branchId, createdAt])
  @@index([ingredientId, createdAt])
}
```

**Reason:** removes `null` branch/ingredient fields from unified movement history and enables direct branch-scoped usage queries.

### 9.3 Add first-class lifecycle models

```prisma
model StockTransfer {
  id                  String   @id @default(cuid())
  sourceBranchId      String
  destinationBranchId String
  ingredientId        String
  quantity            Decimal
  reason              String
  sourceRef           String
  actorId             String?
  createdAt           DateTime @default(now())

  sourceBranch        Branch     @relation("StockTransferSource", fields: [sourceBranchId], references: [id])
  destinationBranch   Branch     @relation("StockTransferDestination", fields: [destinationBranchId], references: [id])
  ingredient          Ingredient @relation(fields: [ingredientId], references: [id])
  actor               User?      @relation("StockTransferActor", fields: [actorId], references: [id], onDelete: SetNull)

  @@unique([sourceBranchId, sourceRef])
  @@index([sourceBranchId, createdAt])
  @@index([destinationBranchId, createdAt])
}

model StockReservation {
  id         String   @id @default(cuid())
  branchId   String
  sourceRef  String
  reason     String
  status     String   @default("HELD") // HELD, RELEASED, COMMITTED, CANCELLED
  actorId    String?
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  branch     Branch                @relation(fields: [branchId], references: [id])
  actor      User?                 @relation("StockReservationActor", fields: [actorId], references: [id], onDelete: SetNull)
  lines      StockReservationLine[]

  @@unique([branchId, sourceRef])
  @@index([branchId, status, createdAt])
}

model StockReservationLine {
  id             String   @id @default(cuid())
  reservationId  String
  ingredientId   String
  quantity       Decimal

  reservation    StockReservation @relation(fields: [reservationId], references: [id], onDelete: Cascade)
  ingredient     Ingredient       @relation(fields: [ingredientId], references: [id])

  @@index([reservationId])
}

model SupplierReturn {
  id                  String   @id @default(cuid())
  branchId            String
  supplierId          String?
  ingredientId        String
  purchaseOrderItemId String?
  quantity            Decimal
  reason              String
  sourceRef           String
  actorId             String?
  createdAt           DateTime @default(now())

  branch              Branch             @relation(fields: [branchId], references: [id])
  supplier            Supplier?          @relation(fields: [supplierId], references: [id], onDelete: SetNull)
  ingredient          Ingredient         @relation(fields: [ingredientId], references: [id])
  purchaseOrderItem   PurchaseOrderItem? @relation(fields: [purchaseOrderItemId], references: [id], onDelete: SetNull)
  actor               User?              @relation("SupplierReturnActor", fields: [actorId], references: [id], onDelete: SetNull)

  @@unique([branchId, sourceRef])
  @@index([branchId, createdAt])
  @@index([supplierId, createdAt])
}

model SupplierInvoice {
  id              String   @id @default(cuid())
  supplierId      String
  reference       String
  amount          Decimal
  subtotal        Decimal?
  tax             Decimal?
  cgst            Decimal  @default(0)
  sgst            Decimal  @default(0)
  igst            Decimal  @default(0)
  taxRate         Decimal  @default(0)
  interState      Boolean  @default(false)
  purchaseOrderId String?
  actorId         String?
  createdAt       DateTime @default(now())

  supplier        Supplier       @relation(fields: [supplierId], references: [id])
  purchaseOrder   PurchaseOrder? @relation(fields: [purchaseOrderId], references: [id], onDelete: SetNull)
  actor           User?          @relation("SupplierInvoiceActor", fields: [actorId], references: [id], onDelete: SetNull)

  @@unique([supplierId, reference])
  @@index([supplierId, createdAt])
}

model SupplierPayment {
  id              String   @id @default(cuid())
  supplierId      String
  reference       String
  amount          Decimal
  purchaseOrderId String?
  actorId         String?
  createdAt       DateTime @default(now())

  supplier        Supplier       @relation(fields: [supplierId], references: [id])
  purchaseOrder   PurchaseOrder? @relation(fields: [purchaseOrderId], references: [id], onDelete: SetNull)
  actor           User?          @relation("SupplierPaymentActor", fields: [actorId], references: [id], onDelete: SetNull)

  @@unique([supplierId, reference])
  @@index([supplierId, createdAt])
}
```

Required backrefs on existing models (named where needed to avoid relation-name collisions):

```prisma
// Branch
stockTransfersOut  StockTransfer[]     @relation("StockTransferSource")
stockTransfersIn   StockTransfer[]     @relation("StockTransferDestination")
stockReservations  StockReservation[]
supplierReturns    SupplierReturn[]

// Ingredient
stockTransfers     StockTransfer[]
stockReservations  StockReservationLine[]
supplierReturns    SupplierReturn[]

// User
stockTransfers     StockTransfer[]     @relation("StockTransferActor")
stockReservations  StockReservation[]  @relation("StockReservationActor")
supplierReturns    SupplierReturn[]    @relation("SupplierReturnActor")
supplierInvoices   SupplierInvoice[]   @relation("SupplierInvoiceActor")
supplierPayments   SupplierPayment[]   @relation("SupplierPaymentActor")

// Supplier
supplierReturns    SupplierReturn[]
supplierInvoices   SupplierInvoice[]
supplierPayments   SupplierPayment[]

// PurchaseOrder
supplierReturns    SupplierReturn[]
supplierInvoices   SupplierInvoice[]
supplierPayments   SupplierPayment[]

// PurchaseOrderItem
supplierReturns    SupplierReturn[]
```

### 9.4 Reason, reversibility, and data safety

**Reason:** these changes make transfer/reservation/return/supplier-document provenance first-class, queryable, FK-enforced, and uniquely constrained instead of being embedded in `Setting` JSON or inferred from `StockAdjustment.reason`. They also fix null branch/ingredient fields in movement history.

**Reversibility:** a rollback migration drops only the new models, new indexes, and the nullable columns added above. No existing table is dropped, no existing column is made required, and no pre-existing business row is rewritten.

**Data safety:**

- New tables are empty at deploy time; their unique constraints cannot conflict with historical data.
- New `StockAdjustment` columns are nullable. `operationKey` is optional and must only be backfilled after duplicate operation references are resolved; otherwise the unique index would reject the backfill.
- `BatchUsage.branchId`/`ingredientId` start `NULL`; a separate verified backfill can copy them from the parent `IngredientBatch`.
- Existing `Setting` keys (`inventory.allowNegativeStock.v1`, `inventory.purchaseTax.v1:*`, `inventory.supplierInvoice.v1:*`, `inventory.supplierPayment.v1:*`, `stock.reversal.v1:*`, `inventory.stock.v1:*`) are left untouched. A future migration should dual-write to both representations, verify row counts, then retire old keys only under explicit approval.
- No global `CHECK (quantity >= 0)` is proposed: negative stock is intentionally configurable, so a database-level non-negative check would contradict `inventory.allowNegativeStock.v1`.

---

## 10. Handoff notes

- E2 should consume `InventoryStockService.deductStockForSale(command, tx)` for order-time deduction and pass the order transaction client. HTTP `POST /api/ingredients/inventory/deduct` remains available for callers that cannot inject the service, but it cannot join an order transaction.
- E2 should treat stock operations as idempotent by `orderId`; replay responses carry `replayed: true`.
- Web permission checks are UX only. Nest `@Permissions` guards and service validation remain authoritative.
- The current implementation is production-safe for the existing schema: no E3 feature depends on an unapplied schema proposal. The proposals are hardening/reporting improvements only.
