# Native POS UI/UX design

This document is the design contract for `apps/mobile`. It records the native UI/UX
system implemented in Phase 2 and the patterns Phase 3 screens must follow. The
web app remains a business-logic reference only; no HTML, DOM, CSS or WebView is
part of the native design.

## 1. Principles

1. **Native first.** Every surface is React Native `View`/`Text`/`Pressable`
   styled primarily with NativeWind `className`. Platform dialogs, sheets and
   safe areas use native APIs.
2. **Phone first, tablet aware.** The unqualified Tailwind classes describe the
   phone layout. `sm`/`md` classes widen or split layout on tablets. Content is
   capped at 1100dp and centred rather than stretched.
3. **One visual language.** New work uses only `src/components/design-system/`.
   The older `ui.tsx`, `kit.tsx` and `designSystem.tsx` layers are legacy and are
   not extended.
4. **Clamped safe areas.** Flexible layouts call `useClampedSafeAreaInsets()`;
   top/bottom insets are capped at 32dp so a bad Android skin value cannot push
   the POS shell a screenful down.
5. **Honest states.** Loading, empty, error, offline, pending and conflict are
   visible. The app never invents payment success, PIN provisioning, PSP
   responses or printer capability.

## 2. Information architecture

```text
Connect (server + pairing token)
  -> Login (username/ID + PIN)
    -> POS shell
         Sell | Orders | Products | Reports | Shift | Settings
```

The shell owns six permission-filtered tabs. Detail workflows (product detail,
order detail, checkout, settings sub-pages) move to URL-synced stack routes in
Phase 3; bottom sheets remain for short, modal tasks inside a tab.

## 3. Token system

`apps/mobile/src/theme/tokens.ts` is the single source of truth. Tailwind config,
runtime theme variables and components all read from it.

| Token group | NativeWind usage | Rule |
| --- | --- | --- |
| `COLOR_TOKENS` | `bg-surface`, `text-foreground`, `border-border` | Semantic names only; no raw hex in screens. |
| `SPACING` | `p-page`, `gap-3`, `px-4` | 8pt rhythm, 4pt half-steps. |
| `RADII` | `rounded-xl`, `rounded-2xl` | Cards 16–24dp, controls 8–12dp, pills full. |
| `TYPOGRAPHY` | `text-caption` … `text-display`, `text-price` | Money uses tabular steps. |
| `TOUCH_TARGET` | `min-h-12`, `min-h-14` | Every control is at least 48dp. |
| `BREAKPOINTS` | `sm:`, `md:` | Phone is default; tablet starts at 640/768. |
| `MOTION` | `motion.ts`, `PressableScale` | Press 90/160ms, sheet 260ms, toast 220ms. |
| `ELEVATION` | `shadow-sm/md/lg` | Elevation communicates layering, not decoration. |

## 4. Layout grid

### POS shell

```text
┌──────────────────────────────────────────────────────┐
│ status bar / clamped top inset                       │
│ Skyview POS        [On] [0 pending] [Sign out]       │  AppHeader
├──────────────────────────────────────────────────────┤
│ flex-1 min-h-0 screen content (max-w 1100, centred) │
├──────────────────────────────────────────────────────┤
│ Sell  Orders  Products  Reports  Shift  Settings    │  AppTabBar
│ clamped bottom inset                                 │
└──────────────────────────────────────────────────────┘
```

- Header height is content-driven with `py-2`; no extra top band.
- Tab bar chips are horizontally scrollable and never wrap to a second row.
- Content region is `flex-1 min-h-0` so inner lists scroll independently.

### Sell — phone

```text
┌──────────────────────────┐
│ [Search products]        │
│ [All][Drinks][Food]      │
│ 2-column product grid    │
│ (FlashList, 48dp+ tiles) │
│                          │
│ Cart summary bar (fixed) │
└──────────────────────────┘
```

### Sell — 768dp and wider

```text
┌──────────────────────────────────────────────────────┐
│ search + category chips                              │
├────────────────────────────┬─────────────────────────┤
│ 3–4 column product grid    │ cart panel (sticky)     │
└────────────────────────────┴─────────────────────────┘
```

## 5. Component contract

| Component | Purpose | Required states | Source |
| --- | --- | --- | --- |
| `AppHeader` | Shell title, subtitle, compact actions | default, long title truncation | `AppShell.tsx` |
| `AppTabBar` | Permission-filtered main navigation | selected, scrollable, clamped inset | `AppShell.tsx` |
| `AppCard` | Group related content | default, nested list | `AppShell.tsx` |
| `StatusBadge` | Semantic connection/sync state | online, offline, checking, pending, syncing, synced, conflict, ready, paused | `StatusBadge.tsx` |
| `Badge` | Compact numeric/text pill | all tones, dot | `Badge.tsx` |
| `Button` | Primary action | hover, press, focus, disabled, busy, danger, block | `Button.tsx` |
| `Input` / `AppInput` | Text entry | label, helper, error, focus, disabled, affixes | `Input.tsx`, `AppInput.tsx` |
| `SearchBar` | Product/customer search | empty, clear, focused | `SearchBar.tsx` |
| `Chip` / `Tabs` | Filters and segmented selection | selected, disabled, icon | `Chip.tsx` |
| `ProductCard` | Sell catalogue tile | default, pressed, unavailable | `ProductCard.tsx` |
| `CartItemRow` | Cart line | quantity, discount, remove | `CartItemRow.tsx` |
| `BottomSheet` | Short modal task | open, snap points, Android back close | `BottomSheet.tsx` |
| `ConfirmationDialog` | Destructive/irreversible confirmation | cancel, confirm, busy, Android back close | `ConfirmationDialog.tsx` |
| `Toast` | Transient feedback | info, success, warning, error | `Toast.tsx` |
| `LoadingState` | Blocking load | busy; non-blocking uses `Skeleton` | `AppShell.tsx`, `Skeleton.tsx` |
| `EmptyState` | No data / no permission | title, description, action | `EmptyState.tsx` |
| `ErrorState` | Failed load or terminal conflict | title, description, retry | `AppShell.tsx` |

## 6. Interaction and feedback

- Every interactive control renders pressed, hovered, focused and disabled
  states through the shared primitives; `Button` and `PressableScale` provide
  haptic feedback where the device supports it.
- Async actions set `busy` on the triggering control. Checkout must not accept a
  second submit while a payment is in flight.
- Destructive actions (sign out, clear cart, remove line, refund, cancel order)
  use `ConfirmationDialog` with an explicit verb on the confirm button.
- Short tasks use `BottomSheet`: cart review, product detail, line/bill discount,
  scanner. Both `BottomSheet` and `ConfirmationDialog` close on Android back.
- Transient outcomes use non-blocking toasts. Failed or conflicting operations
  use `ErrorState` or an inline alert with a retry action; toasts never carry the
  only copy of an error.
- Offline is a first-class state: `StatusBadge` shows connection and pending
  count in the shell; queued orders remain visibly pending until replay succeeds.

## 7. Accessibility

- Roles and labels: `header`, `tablist`/`tab`, `button`, `alert`, `progressbar`,
  `summary`. Every icon-only control has `accessibilityLabel`.
- State is exposed via `accessibilityState` (`selected`, `disabled`, `busy`).
- Colour is never the sole signal: badges pair colour with text, icons or dots.
- Money and counts use tabular type steps so columns stay aligned.
- Modal surfaces implement `onRequestClose`; dialog copy is sentence case and
  under two lines where possible.
- Minimum target is 48dp; keypad keys are 56dp.

## 8. Copy guidelines

- Lead with the action: `Sign out`, `Add to cart`, `Retry sync`.
- Use sentence case, plain language and no backend error codes.
- Be honest about placeholders: printer setup reads `Print via desktop`; no
  payment or printer success is implied.
- Keep labels short enough for one line on a 360dp phone; truncate the subtitle
  before truncating the action cluster.

## 9. Phone / tablet matrix

| Area | Phone | Tablet |
| --- | --- | --- |
| Shell header | One row, compact badges | Same row, wider gutters |
| Main tabs | Horizontal scroll, 112dp chips | Same chips, centred 1100dp max |
| Sell catalogue | 2 columns | 3–4 columns |
| Cart | Bottom sheet / summary bar | Persistent side panel |
| Checkout | Full-screen stacked form | Two-pane summary + form |
| Dialogs | Centred card, full-width buttons | Centred card, side-by-side buttons |
| Lists | Single column | Wider rows, no extra columns unless required |

## 10. Non-goals

- No WebView, HTML, DOM or web-specific CSS.
- No new runtime dependencies for this design work.
- No invented endpoints, data, payment success, PIN provisioning or PSP adapter.
- No printer hardware discovery; mobile printing remains `Print via desktop`.
- No backend schema changes.

## 11. Acceptance criteria

- POS shell header starts near the top with no blank band on device.
- All new controls use design-system components and semantic tokens.
- All interactive targets measure at least 48dp.
- Destructive actions require an accessible, back-closeable confirmation.
- `typecheck`, `lint` and tests pass; a fresh release APK builds.
- Phone and tablet checks are completed when the physical device reconnects.
