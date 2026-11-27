# Database documentation

## Engines

- **Production:** PostgreSQL 15+ with Prisma migrations.
- **Development/testing:** SQLite is supported where the schema is compatible.

Financial fields must be `Decimal` in PostgreSQL. Shared business logic uses integer minor units
(paise), and the backend converts at the boundary so `0.1 + 0.2` style float errors never affect
billing.

## Core entities

| Domain | Models |
| --- | --- |
| Identity | Restaurant, Branch, User, Role, Permission, RolePermission, Shift, Attendance, AuditLog |
| Dining | Floor, DiningTable, Reservation |
| Menu | MenuCategory, MenuItem, MenuVariant, AddonGroup, Addon, MenuItemAddonGroup |
| Recipes/inventory | Ingredient, Inventory, Recipe, RecipeItem, Supplier, PurchaseOrder, PurchaseOrderItem, StockAdjustment, IngredientBatch, BatchUsage |
| Customers | Customer, Feedback, LoyaltyTransaction |
| Orders | Order, OrderItem, OrderItemAddon, KitchenTicket |
| Finance | Payment, Invoice, TaxConfig, Discount, Refund |
| Configuration | Setting |

## Integrity rules

- Money fields are non-negative `Decimal` values in production.
- Quantities are integers for sellable units and controlled precision for recipe quantities.
- Every order item belongs to exactly one order; order item add-ons belong to one order item.
- Payments are idempotent by `(idempotencyKey)` and must not exceed the outstanding order amount.
- Stock movements are recorded as ledger-style adjustments; order cancellation and refunds create reversing movements.
- `IngredientBatch` rows are branch-scoped lots keyed by `(branchId, ingredientId, batchCode)` and indexed by expiry date.
- `BatchUsage` is an immutable `USAGE`/`WASTAGE`/`SPOILAGE` ledger; recording usage decrements the batch in the same transaction. Batch quantities are deliberately separate from aggregate `Inventory.quantity`.
- Soft-delete fields are used where historical records must remain queryable.
- Indexes cover common filters: branch, status, date, order number, customer phone, invoice number, ingredient/branch stock, supplier, purchase order, and batch expiry.

## Migrations

```bash
yarn prisma:generate
yarn prisma:migrate       # development
yarn workspace @restaurant-pos/backend exec prisma migrate deploy  # production/CI
yarn prisma:seed          # development only
```

If a SQLite-to-PostgreSQL migration is required, use the PostgreSQL schema variant in `database/`
and generate a fresh initial migration rather than reusing SQLite migration SQL. Additive migrations
that ship `migration.postgres.sql` beside the SQLite `migration.sql` (menu scheduling/branch pricing
and ingredient batches) must be applied to PostgreSQL in timestamp order.

## Backups

Production deployments must schedule encrypted PostgreSQL backups (for example `pg_dump` to object
storage) and test restoration regularly. Never store database credentials in the repository.
