# Live Tables — restaurant floor plan redesign

The live screen no longer shows a grid of cards. `components/tables/LiveFloorPlan.tsx`
renders an absolute-positioned floor canvas with table blocks, chair markers and
the stored `posX`/`posY` coordinates. Grid-cell values (0–11) and pixel offsets
from seed data are both mapped onto the same canvas.

## Interactions

- **Drag a table:** pointer drag calls `PATCH /api/v1/floors/tables/:id/position`
  via the existing `updateTablePosition` helper. A drag suppresses the click so
  it does not open the order sheet.
- **Merge:** "Merge tables" turns the canvas into selection mode. Two or more
  selected tables enable "Merge selected", which calls the existing
  `POST /api/v1/floors/tables/merge` helper with the first selected table as
  primary. Existing merge groups get an Unmerge button backed by
  `POST /api/v1/floors/tables/unmerge`.
- **Open orders:** clicking a table opens the same order sheet as before.
- Status, capacity and total order value come from the live APIs, not mock data.

## Verified in browser

- Dragged table 102 from `(220px, 110px)` to `(110px, 0px)`; the position
  `PATCH` returned 200 and the tile moved. The position was restored to its
  original `(180, 40)` through the same API after the check.
- Merge mode selected two tables: both showed `aria-pressed=true`, "2 selected"
  appeared, and "Merge selected" became enabled. Cancelled without writing.
- Floor plan screenshot confirmed non-overlapping rectangular tables with chair markers.

## Drag latency fix

The first version waited for a full query invalidation before the table moved. Now:

- `pointermove` paints `translate3d` directly on the table node inside a
  `requestAnimationFrame`, so there is no React render per pointer event.
- `pointerup` writes an optimistic local position override immediately, before
  the PATCH resolves.
- The mutation only invalidates the floor list. Merge/unmerge still refresh
  groups and orders, which they actually change.

Measured in the browser: mid-drag `transform: translate3d(60px, 40px, 0)` and
the optimistic `left/top` were already updated at pointerup; the PATCH completed
in 634 ms without blocking the UI. The test position was restored afterwards.

## Gates

- `bun run typecheck:web`: exit 0.
- `bun run test:web`: 93 files, 439 tests passed.

The unslop cleanup from `LIVE_TABLES_UNSLOP.md` still applies: no subtitle,
no decorative status icons, and no chained status strings.
