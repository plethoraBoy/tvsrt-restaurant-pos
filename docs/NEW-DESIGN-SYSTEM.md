# Skyview POS — Service Deck design contract

This is the visual contract for the reconstruction. It replaces the old page composition and component vocabulary while preserving every business workflow, API contract, permission check, validation rule, and platform-specific behaviour. `DESIGN.md` remains the record of the brand mark and the single brand palette; this document records how that brand is expressed in the new product.

## Concept

The product is a **service deck**, not a collection of admin cards. Staff move through workstations: a compact command header, a horizontal operations rail, a contextual section strip, and a dense work surface. Navigation changes with the task; the page owns the remaining space.

Old visual language that must not return: fixed left sidebar, stacked statistic-card grids, oversized rounded panels, repeated page headers on every screen, and identical card layouts across unrelated modules.

## Palette

Brand ink and accent come from `brand/brand.config.json`. The blue fallbacks in the legacy configuration package are not used by this contract.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--deck-bg` | `#F4F2ED` | `#101718` | Work surface background |
| `--deck-surface` | `#FFFFFF` | `#192124` | Panels, tables, sheets |
| `--deck-ink` | `#12333B` | `#E8F1F0` | Primary text |
| `--deck-muted` | `#586B70` | `#9FB2B3` | Secondary text |
| `--deck-line` | `#D9DDD7` | `#2B3A3D` | Rules, table borders, focus outlines |
| `--deck-accent` | `#0E7C86` | `#4FD1C5` | Active state, primary action |
| `--deck-accent-ink` | `#FFFFFF` | `#092A2E` | Text on accent |
| `--deck-warning` | `#A16207` | `#F5C451` | Pending / attention |
| `--deck-danger` | `#B42318` | `#FF8A80` | Cancelled / error |
| `--deck-success` | `#177245` | `#6EE7A8` | Ready / completed |

Status is never conveyed by colour alone: each state also has a label, icon, or shape.

## Typography

Use the installed Inter stack. No new font dependency.

- Eyebrow / section label: 10px, 600, uppercase, `0.14em` tracking.
- Page title: 24px / 30px, 600, `-0.02em` tracking.
- Panel title: 14px / 18px, 600.
- Body and forms: 13px / 20px.
- Data and tables: 12px / 18px, `tabular-nums` for numbers.
- Micro metadata: 11px / 16px, muted.

No display headings above 28px in operational screens.

## Spacing and grid

- Base unit: 4px.
- Work surface padding: 16px desktop, 12px tablet, 10px phone.
- Panel gap: 12px.
- Section gap: 20px.
- Tables use 8px vertical cell padding and 1px horizontal rules.
- Corner radius: 4px controls, 6px panels, 8px sheets. No pill-shaped cards.
- Elevation: borders and tonal surfaces only. One shadow maximum for overlays.

## Layout system

- `.deck-shell` owns the viewport and replaces the old sidebar shell.
- `.deck-command` is the top command band: brand, branch, business date, live status, search, notifications, account.
- `.deck-rail` is a horizontal, scrollable operations rail. It is navigation, not a sidebar. Active state uses an underline and accent text.
- `.deck-context` is the secondary route strip: breadcrumbs, local filters, and page actions.
- `.deck-main` is the scrollable work surface.
- `.deck-layout` is a 12-column grid. Pages declare their own spans so they do not all resolve to the same card grid.
- `.deck-sheet` is the only drawer pattern. It slides from the right on desktop and from the bottom on phones.

## Components

- **Command bar** — compact, 48px high. Global controls only.
- **Operations rail** — 44px high, horizontal, keyboard reachable, overflow scrolling with visible edge affordance.
- **Context header** — eyebrow, title, one-line description, and actions. It does not repeat the brand or navigation.
- **Work panel** — a flat surface with a header rule, optional toolbar, and body. It may contain tables, lists, charts, or editors.
- **Ledger table** — primary data component. Dense rows, sticky header, right-aligned numbers, inline status, no card per row.
- **Inspector** — right-hand detail panel for the selected record.
- **Timeline** — chronological operations feed with time, actor, and result.
- **Status pill** — small, square-cornered label with a leading dot.
- **Segmented filter** — a single control row for mutually exclusive states.
- **Sheet** — contextual detail and forms; never a full-page modal for small edits.
- **Button hierarchy** — primary (accent fill), secondary (outlined), quiet (text only), danger (explicit). All meet 44px touch height on phones and 32px on desktop.
- **Inputs** — 1px border, 4px radius, visible focus ring, label above, helper/error text below. No floating labels.
- **Empty, loading, and error states** — inline in the owning panel, never a replacement full-page illustration.

## Responsive behavior

- Desktop: horizontal rail plus contextual strip; multi-column workspaces; persistent inspector where useful.
- Tablet: rail remains horizontal; inspector becomes a sheet; POS keeps three zones with a narrower category column.
- Phone: command bar condenses to brand + search + account; rail becomes a horizontally scrollable strip; bottom safe-area navigation exposes only the five primary operations; tables become ledgers with a primary column and metadata, not stacked cards.
- Touch targets: minimum 44×44px. Safe-area insets are respected on all fixed chrome.

## Light and dark themes

Both themes use the same composition. Dark mode changes surfaces and text only; it never reintroduces a light sidebar or a blue accent. Focus rings use `--deck-accent` with a two-pixel offset. Contrast for body text, status labels, and primary buttons must be at least 4.5:1; large text and non-text indicators at least 3:1.

## Platform expression

- **Web** — the full service deck, with task-specific compositions for every route.
- **Electron** — starts in full-screen terminal mode on `/pos`; reuses the same renderer but hides non-terminal chrome through a validated `data-terminal` mode and keeps hardware/offline status in the command band.
- **Android** — native bottom navigation and workflows, not a scaled web layout. The same palette, type scale, radii, and state language apply through NativeWind tokens.
