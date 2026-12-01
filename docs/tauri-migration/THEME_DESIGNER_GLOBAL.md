# Theme Designer → global theme propagation

## Verified behaviour

- Changing **Primary color** in Theme Designer to `#059669` immediately updated
  `--primary` on `document.documentElement`. After navigating to Orders, the
  active status control rendered `rgb(5, 150, 105)` — the theme change was
  global, not preview-only. Test values were restored to `#2563eb` afterward.
- The shared `Select` controls in Theme Designer (scope, alignment, interaction
  states) now use the native control unified in `SELECT_CONSISTENCY.md` and
  commit their value-based onChange correctly.

## Real bug found and fixed

Theme Designer's Tabs alignment control wrote `components.tabs.light.alignment`
which maps to `data-align` (preview only). Production Tabs read the separate
global marker `data-tabs-alignment`, whose property was marked `internal` and
had no UI. The result: the control appeared to work in the studio but did not
change the app.

- `setComponentProperty("tabs", "alignment", ...)` now mirrors the edit into
  `alignmentOverride`, so one control writes both preview and global markers.
- `resetComponentProperty` removes both keys together.
- Added a test assertion that the resolved attributes contain
  `data-tabs-alignment` after a designer alignment edit.

## Reusable tabs

`DeckSegmented` (used by Orders and Tables) was a bespoke button group with
hard-coded accent colors. It now renders the shared `Tabs`, `TabsList` and
`TabsTrigger` primitives from `@restaurant-pos/ui`. Only compact geometry stays
in `service-deck.css`; color, active state and alignment come from the shared
Tabs tokens.

Runtime check after the change:

- Orders status strip exposes 8 shared `[role=tab]` triggers with `tabs__tab`.
- Changing Tabs alignment to End in the designer set `data-tabs-alignment=end`
  on `<html>`, and the Orders Tabs root reported `data-align=end`.

The "Not implemented as shared components" list in the designer contains nine
non-tab features (toast export, notification center, date picker, hover card,
context menu, carousel, button variants, snackbar, chip/menu/slider/rating/tree/
collapsible). No tab control remains outside the shared component.

## Gates

- `bun run typecheck:web`, Tauri typecheck: exit 0.
- `bun run test:web`: 93 files, 439 tests passed.
