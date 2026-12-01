# Unified select/input design

The app had two different select implementations: a custom listbox `Select` from
`@restaurant-pos/ui` used in settings/automation/enterprise screens, and plain
native `<select className="control-input">` used everywhere else. They differed
in height, arrow, padding and focus treatment.

## Change

- `packages/ui/src/pickers-extra.tsx`: `Select` now renders a native `<select>`
  using the shared `controlInputClassName`. Its existing value-based
  `onChange(value)` API, `options`, children, placeholder, label/error and
  variant props are preserved, so all call sites keep working.
- `packages/ui/src/styles/tokens.css`: one chevron and one padding rule for
  every non-multiple native select, with light/dark stroke colors and a
  `!important` padding-right so Tailwind `px-*` utilities cannot remove room
  for the arrow.

## Verified in the browser

Computed styles from two different modules are now identical:

| Page | Height | Radius | Font | Appearance | Chevron | Padding-right |
|---|---|---|---|---|---|---|
| Menu Engineering | 40px | 5px | 14px | none | yes | 36px |
| Theme Designer (previous custom `Select`) | 40px | 5px | 14px | none | yes | 36px |

## Gates

- `bun run typecheck:web`: exit 0.
- `bun run --filter @restaurant-pos/tauri typecheck`: exit 0.
- `bun run test:web`: 93 files, 439 tests passed. One settings test was updated
  to use `fireEvent.change` on the now-native select instead of clicking a
  custom option.
- Tauri frontend production build: success.
