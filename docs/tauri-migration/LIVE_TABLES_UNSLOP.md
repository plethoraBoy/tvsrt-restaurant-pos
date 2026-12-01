# Live Tables — unslop report and seat-map redesign

**Verdict: Heavy.** Rebuilt the table tiles as ticket-style seat maps and cut the copy/decoration below.

| Rule | Found | Fixed | Kept |
|---|---|---|---|
| U3 subtitle reflex | 1 | 1 | |
| U4 botsplaining | 1 | 1 | |
| U6 status strings | 2 | 2 | |
| U7 label/placeholder duplication | 1 | 1 | |
| U11 decorative icons | 3 | 3 | |
| U14 saying it twice | 1 | 1 | |
| U25 edges that don't agree | 1 | 1 | |
| unslop 13 em dash | 1 | 1 | |

## Rewritten

- `tables.live.subtitle` "See which tables are running, ready or paid. Tap a table to review its orders and add a new one." → deleted (U3, U4).
- Search field: sr-only "Search" + placeholder "Search" → visible label "Table number", no placeholder (U7).
- Order card "READY · 2 orders" → "READY" (U6, U14).
- Table button accessible name from `Table 101 — Served — 2 orders` → `Table 101, Served, 2 orders` (unslop 13).
- Toolbar: floor select `min-w-40` (stretched full width) → fixed `w-56` (U25).

## Kept on purpose

- Table number, capacity, status and order total: all bound to API data.
- Refresh and Floor editor buttons: real actions, labels already name them (U22 not triggered).
- Order status and item lines in the detail sheet: the information the operator acts on.

## Redesign

`components/tables/LiveSeatMap.tsx` replaces `TableFigure` on this screen only. Each tile now draws chairs around the table surface, uses status-tinted tokens (`bg-warning-bg`, `bg-success-bg`, `bg-info-bg`, `bg-muted`) and keeps the table number and capacity in the centre. The floor editor continues to use the original `TableFigure` component.

## Gates

- `bun run typecheck:web`: exit 0.
- `bun run test:web`: 93 files, 439 tests passed.
- Browser render confirmed the seat-map cards, no subtitle, and no decorative status icons.
