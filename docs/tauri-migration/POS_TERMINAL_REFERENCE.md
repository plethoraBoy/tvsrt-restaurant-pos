# POS terminal — reference design replication

The desktop POS page now follows the supplied reference layout with real data:

- **Order Line**: pastel order cards (mint / peach / lavender), dot filters
  (All, Dine In, Wait List, Take Away, Served), status pill, item count,
  elapsed time and total. Left/right chevrons scroll the strip.
- **Order controls**: the dark POS header was removed; Dashboard, Held orders,
  Touch layout and the mobile cart toggle remain in a compact light row.
- **Foodies Menu**: horizontal category pills with an emoji and live item
  count. Menu tiles use the existing `PosMenuItemGrid` data with a category
  label, name, price and a `- count +` stepper backed by the cart store.
- **Order panel**: table number, order number and people count in the header;
  "Ordered Items", "Payment Summary", "Total Payable" and "Payment Method"
  headings; notes/discount/service/delivery fields moved into a collapsed
  "Notes and charges" disclosure so the main panel matches the reference.
  Print and Place order actions remain available.

`GET /api/v1/menu-items` also returns `imageUrl` from the catalogue service,
so product photos can render when present in the database.

## Responsive fixes

- Removed a leftover `grid-area: cart` that created four implicit grid columns
  on wide screens. The workspace is now a clean two-column grid (menu + order
  panel) from 1280px up.
- On phones the POS shell no longer uses a nested fixed-height scroll box.
  The workspace scrolls with the main area, and the menu floor gets a real
  `60dvh` minimum height so product tiles are visible instead of collapsing to
  one row.
- Order-line strip and category pills hide their scrollbars but keep horizontal
  scrolling; order cards snap to the start.

Measured no horizontal overflow at 390, 768, 1024, 1366 and 1920px. At 1920px
the workspace has two tracks (`1182px 380px`) and the order panel is visible.

## Gates

- `bun run typecheck:web`: exit 0.
- `bun run test:web`: 93 files, 439 tests passed. One responsive test was
  updated from "vertical rail on desktop" to "categories horizontal at every
  width" to match the reference design.

## Verified in browser

The rendered page shows the light layout, pastel order cards, Foodies Menu
pills and right-hand order panel. No raw translation keys remain on the strip.
