# POS terminal redesign

The terminal now follows the reference layout with three working areas:

- **Order Line** (`components/pos/PosOrderLine.tsx`): real orders from
  `GET /api/v1/orders`, shared Tabs filter (All, Dine In, Wait List, Take Away,
  Served), and horizontal order cards with order number, table, item count,
  elapsed time and total. Cards link to the real order detail view.
- **Menu**: compact order setup row plus the existing `PosMenuGrid`. Product
  tiles now show a circular image when `imageUrl` exists and a `- count +`
  stepper once an item is in the cart; decrement uses the existing cart store.
- **Order panel**: the existing `PosCartPanel` sits in a right column from
  1280px up and becomes the bottom sheet below that width. It keeps the real
  totals, payment methods, print actions and Place order action.

`GET /api/v1/menu-items` now also returns `imageUrl`, so catalogue photos can
render without changing the order contract.

## Verified in browser

- Order Line rendered with 8 real order cards and filter chips.
- Item counts now read from the order items array (`Item: 2x`, `Item: 1x`).
- Menu tiles show the new circular image / stepper treatment.
- Typecheck exit 0; 93 files, 439 tests passed.

Known limitation: the screenshot viewport was 1256px wide, below the 1280px
breakpoint, so the right order panel was in sheet mode during the capture. The
CSS breakpoint was corrected to a plain two-column grid without conflicting
`grid-template-areas`.


## Print actions (current)

The separate "Printing and billing" panel (Print KOT / Print receipt / receipt
format / print queue / Printer devices / Billing and receipts links) was removed
from the POS terminal. The order panel ends with three actions backed by the real
order state:

- **Save order** - persists the current cart as a held draft.
- **Print KOT** - prints the kitchen ticket for the cart or the last submitted order.
- **Print & KOT** - saves the order as a held draft, then prints its kitchen ticket.

Receipts are produced from the backend invoice at `/invoices`; the terminal no
longer rebuilds or reprints customer receipts. `PosPrintActions.tsx` was deleted
and the KOT text/print-window helpers moved to `apps/web/src/lib/pos/kot.ts`.
