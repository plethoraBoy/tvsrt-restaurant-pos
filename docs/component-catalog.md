# Component catalog (Storybook equivalent)

A **live catalog** is available at `/[locale]/components` (for example `http://localhost:3000/en/components`).
It renders every primitive at real breakpoints and is included in the responsive sweep.

All web components live in `@restaurant-pos/ui` (`packages/ui/src`), except app-shell and
screen-specific pieces under `apps/web/src/components`. Every visual value resolves through a
CSS custom property in `packages/ui/src/styles/tokens.css`, which is generated from
`packages/configuration/src/tokens.ts`.

| Component | Source | Notes |
| --- | --- | --- |
| Button | `button.tsx`, `buttons-extra.tsx` | variants primary/secondary/ghost/danger, loading, asChild |
| Input / Textarea / Select / Checkbox / Switch | `form.tsx`, `forms-extra.tsx`, `pickers-extra.tsx` | labelled, invalid and disabled states |
| Card / StatCard | `card.tsx`, `primitives.tsx` | one radius and shadow scale |
| DataTable | `data-table.tsx` | sticky header, sorting, search, pagination, empty state |
| Tabs / VerticalTabs | `tabs.tsx`, `vertical-tabs.tsx` | animated indicator, keyboard navigation |
| Sheet / Drawer | `sheet.tsx`, `overlays-extra.tsx` | side drawer on desktop, bottom sheet on mobile |
| Dialog / AlertDialog | `dialog.tsx`, `confirmation.tsx` | Escape close, focus return |
| Toast | `toast.tsx` | success/warning/danger/info, queue and viewport |
| CommandPalette | `apps/web/src/components/layout/NavSearchDialog.tsx` | ⌘/Ctrl+K, grouped results |
| EmptyState / ErrorState | `primitives.tsx` | `compact`, `tone="danger"`, retry action |
| Skeleton | `skeleton.tsx` | shimmer, reduced-motion safe |
| Badge | `data-display.tsx` | semantic tones, tabular numerals |
| Stepper / QuantityStepper | `quantity-stepper.tsx`, `layout-extra.tsx` | touch sizes |
| **Numpad** | `numpad.tsx` | numeric keypad, quick values, 44/48px targets |
| Charts | `apps/web/src/components/dashboard` + recharts | area/bar wrappers use CSS-variable colours |
| Tooltip / Dropdown | `tooltip.tsx`, `dropdown.tsx` | Radix primitives, token-driven surfaces |
| Breadcrumbs | `breadcrumbs.tsx` | compact trail lives in the app top bar |

Shell-specific classes: `.sv-sidebar`, `.sv-topbar`, `.sv-mobile-nav` in
`apps/web/src/app/service-deck.css`; `.sv-bento*` in `apps/web/src/app/globals.css`.

## Density and theming

- `html[data-theme="light"|"dark"]` selects the semantic palette.
- `html[data-density="comfortable"|"compact"|"touch"]` changes control height, card padding,
  grid gap and page padding without touching component code.
- `prefers-reduced-motion: reduce` disables all transitions and animations.
