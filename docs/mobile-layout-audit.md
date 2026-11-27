# Mobile layout and responsiveness audit

Scope: `apps/mobile`. NativeWind v4 / Tailwind v3 setup verified:
`tailwind.config.js` content covers `./src/**/*`, `babel.config.js` has
`nativewind/babel`, `global.css` is imported by `src/app/_layout.tsx`, and
`metro.config.js` uses `withNativeWind`.

## Problems found

### POS shell and Sell home
- Header action cluster (two status badges + three buttons) consumed the whole
  phone width, so the title/subtitle disappeared and buttons wrapped into a
  second empty-looking row.
- Sell screen rendered a second `AppHeader` with a duplicate connection badge,
  two text buttons and a refresh button. This produced the stacked header rows
  and blank grey area in the screenshot.
- Search field, category chips and product grid had uneven top spacing.
- Cart summary bar put the icon, total and Checkout in one cramped row; the
  disabled Checkout button looked like a pale block.
- Footer icon buttons were static; selection jumped instantly.

### Other screens
- Checkout rendered its own header under the shell header and had no
  `KeyboardAvoidingView` for the tendered-amount input on Android.
- Connect/Login used `KeyboardAvoidingView` with no Android behavior.
- ProductCard used fixed image heights (`h-24`/`h-32`) instead of a square,
  and the price was not bottom-aligned.
- Tailwind fontSize aliases `xs/sm/lg/xl/2xl` were not mapped to the design
  scale, so screens using them fell back to Tailwind defaults.

## Fixes

| File | What was fixed |
| --- | --- |
| `src/app/(app)/_layout.tsx` | Removed header badges/sign-out; title now uses `SECONDARY_TITLES` for detail routes; header is one clean row. |
| `src/app/(app)/pos.tsx` | Removed duplicate header; compact 48dp scan/refresh icon buttons sit beside search; consistent `px-4 pt-3` spacing; no unused safe-area/layout vars. |
| `src/components/design-system/AppShell.tsx` | Footer is icon-only with 44dp targets, accent pill, and a Reanimated sliding indicator (220ms cubic ease). |
| `src/features/sell/components/CartSummaryBar.tsx` | Two-row summary: cart details + total, then a full-width primary Checkout button above the safe area. |
| `src/components/design-system/ProductCard.tsx` | Square image, two-line name, description clipped to one line, bottom-aligned tabular price, 48dp quick-add. |
| `src/features/checkout/CheckoutScreen.tsx` | Removed duplicate header; added `KeyboardAvoidingView` (`height` on Android); compact step/back row. |
| `src/app/(onboarding)/login.tsx`, `connect.tsx` | Added Android `height` keyboard behavior with `keyboardVerticalOffset`. |
| `src/features/profile/ProfileScreen.tsx` | Sign-out moved here with an accessible confirmation dialog. |
| `tailwind.config.js` | Added `xs/sm/lg/xl/2xl` aliases mapped to the semantic type scale. |

## Checklist

- [x] Alignment: one header row, no wrapped action cluster
- [x] Spacing: 4/8dp scale, consistent `px-4`, `pt-3`, `gap-2/3`
- [x] Scrolling: FlashList for products/cart/orders; no map-in-ScrollView lists
- [x] Keyboard: `KeyboardAvoidingView` on Login, Connect and Checkout
- [x] Safe area: shell header top inset, footer bottom inset, cart bottom-safe
- [x] Small screen (360dp): search flexes, icon buttons stay 48dp, cart full-width button
- [x] Large phone / tablet: `useWindowDimensions` columns and 65/35 split panel
- [x] Landscape: flex layouts and max-width 1100 container
- [x] Buttons: 48dp minimum, `rounded-xl`, shared Button variants
- [x] No business logic, API calls, state management or navigation changes
