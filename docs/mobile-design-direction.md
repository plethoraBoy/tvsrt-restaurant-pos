# Mobile design direction — Night Service

> Superseded for the current reconstruction by `docs/NEW-DESIGN-SYSTEM.md`
> (Service Deck). The palette below is historical; the active native tokens are
> in `apps/mobile/src/theme/tokens.ts`.

This was the visual and interaction direction for the rebuilt native Android
POS. The web app is a functional reference only; no web layout is copied.

## 1. Visual concept and mood

**Night Service** is a dark-first, premium commercial POS aesthetic built for
busy restaurant floors: high contrast, compact information density, calm neutral
surfaces and one confident accent. The UI should feel fast and dependable, not
playful or decorative.

- Dark theme is the default; light theme is a complete, equal-quality variant.
- Surface hierarchy is expressed with three neutral levels and subtle borders,
  not heavy shadows.
- Every screen has one unmistakable primary action.
- Data is dense but scannable: tabular numerals, tight grouping, clear rules.
- No oversized illustrations, no marketing-style whitespace, no web-like cards
  floating on a grey page.

## 2. Colour system

### Neutral scale (shared)

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `background` | `#F4F6FA` | `#0A1018` | Screen canvas |
| `surface` | `#FFFFFF` | `#111B29` | Cards, lists, sheets |
| `surfaceRaised` | `#FFFFFF` | `#17243A` | Modals, sticky bars |
| `border` | `#E2E8F0` | `#25344A` | Hairline separation |
| `foreground` | `#0F172A` | `#F8FAFC` | Primary text |
| `mutedForeground` | `#64748B` | `#94A3B8` | Secondary text |
| `inverse` | `#FFFFFF` | `#0A1018` | Text on primary |

### Accent / primary (one accent only)

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `primary` | `#0E7C86` | `#5EEAD4` | Primary buttons, active tab, focus ring |
| `primaryHover` | `#0B626B` | `#99F6E4` | Press/hover |
| `primaryForeground` | `#FFFFFF` | `#042F2E` | Text on primary |

### Semantic status colours

These are functional signals, not decorative accents.

| Token | Light | Dark | Meaning |
| --- | --- | --- | --- |
| `success` | `#15803D` | `#4ADE80` | Paid, ready, synced, available |
| `warning` | `#B45309` | `#FBBF24` | Pending, low stock, preparing |
| `danger` | `#B91C1C` | `#F87171` | Failed, cancelled, conflict, offline |
| `info` | `#1D4ED8` | `#60A5FA` | Informational, syncing |

Status is always paired with text and/or a dot; colour is never the only cue.

## 3. Typography

One family only: the Android system face (no bundled font assets, so
`expo-font` is not used).

| Step | Size / line height | Weight | Use |
| --- | --- | --- | --- |
| `caption` | 12 / 16 | 500 | Metadata, timestamps |
| `label` | 13 / 18 | 600 | Input labels, chips |
| `body` | 14 / 20 | 400 | Body copy, list subtitles |
| `cardTitle` | 16 / 22 | 700 | Card and list titles |
| `title` | 18 / 24 | 700 | Screen section headings |
| `section` | 20 / 26 | 800 | Page titles |
| `display` | 30 / 36 | 800 | Login, splash, empty hero |
| `price` | 22 / 28 | 700, tabular | Line totals |
| `priceLg` | 34 / 40 | 800, tabular | Cart grand total |
| `total` | 16 / 22 | 700, tabular | Summary rows |

Text scales with Android font size settings; layouts use flexible heights and
`numberOfLines` only where truncation is meaningful.

## 4. Spacing, radius, elevation

- Spacing scale: `4, 8, 12, 16, 20, 24, 32, 40, 48` dp.
- Page gutters: 16dp phone, 24dp tablet.
- Default card gap: 12dp; section gap: 24dp.
- Radius scale: `8` controls, `12` chips/inputs, `16` cards, `20` sheets/modals,
  `9999` pills/avatars.
- Elevation: no shadow on flat lists; `shadow-sm` on cards, `shadow-md` on
  sticky bars and sheets, `shadow-lg` only on modals. Dark theme relies more on
  borders and surface level than shadow.
- Minimum touch target: 48dp; primary buttons 52dp; keypad keys 56dp.

## 5. Iconography

Use `@expo/vector-icons` `MaterialCommunityIcons` exclusively, already
installed. Inline icons are 20dp, navigation icons 24dp, hero/empty-state icons
40dp. Every icon-only control has `accessibilityLabel`.

## 6. Component style language

Variants are defined once as class maps in the design system; screens do not
repeat long class strings.

- **AppButton** — `primary` (filled accent), `secondary` (surface + border),
  `ghost` (text only), `danger` (filled semantic red). Sizes `sm` 44, `md` 48,
  `lg` 56. Loading replaces label with dots; disabled uses 40% opacity.
- **AppInput** — 52dp field, 12dp radius, label above, helper below, danger
  border and message on error, start/end slots for icons and clear buttons.
- **AppCard** — 16dp radius, border + `shadow-sm`, 16dp padding, no nested card.
- **AppChip / Tabs** — pill controls, selected = accent surface + accent text;
  unselected = surface + border. Tabs scroll horizontally, never wrap.
- **StatusBadge** — dot + short label; tone from semantic status map.
- **AppBottomSheet** — 20dp top radius, grabber, backdrop, snap points, Android
  back closes.
- **ConfirmationDialog** — native `Modal`, centred 20dp-radius card, explicit
  verb on confirm, cancel always available.
- **List rows** — 56–72dp tall, title + metadata, trailing value/chevron; no
  full-card borders inside a list.
- **Skeletons** — match the real row/card shape; no centred spinner for lists.
- **Empty/Error/Offline/Success** — icon, one-line headline, one explanatory
  line, one action button.

## 7. Motion

| Motion | Duration | Easing | Rule |
| --- | --- | --- | --- |
| Press feedback | 90ms in / 160ms out | ease-out | Scale 0.98, haptic on primary |
| Screen transition | 180ms | ease-out | Fade/slide only, no parallax |
| Sheet open/close | 260ms | ease-out | Backdrop fades with sheet |
| Toast | 220ms in, 3.2s hold | ease-out | Never blocks input |
| Skeleton shimmer | 1200ms loop | linear | Subtle, stops when data arrives |

Respect `AccessibilityInfo.isReduceMotionEnabled()` by disabling scale/shimmer
animations while keeping state changes visible.

## 8. Screen layouts

| Screen | Phone | Tablet |
| --- | --- | --- |
| **Login / connect** | Two-step single column; server card, PIN keypad, large primary button; no scroll unless keyboard requires it. | Centred 720dp card split into connection summary and PIN panel. |
| **Dashboard** | KPI stack (today's sales, orders, average), compact sales bar chart, recent orders list, quick actions row. | Two-pane: KPIs + chart left, recent orders and quick actions right. |
| **POS** | Category rail near top, 2-column product grid, sticky cart summary bar with total and Checkout; filters in a bottom sheet. | Three panes: category rail, 3–4 column product grid, persistent live cart panel. |
| **Cart** | Bottom sheet from POS or full screen with qty steppers, notes, discounts, totals, Pay button. | Right pane is the cart; edit in place, Pay stays fixed at bottom. |
| **Tables** | Floor selector, colour-coded table grid, status legend, long-press transfer/merge. | Floor rail left, larger table map right, detail panel for selected table. |
| **Orders** | Filter chips, order cards with status badge, time, total; detail as sheet/stack. | Master-detail: list left, order detail right. |
| **Kitchen** | Ticket cards with elapsed time, large `Preparing`/`Ready` buttons, station filter. | Multi-column ticket board grouped by station/status. |
| **Payment** | Step sequence: method → amount/change → summary → confirm; no simulated success. | Two-pane method list and payment summary; same step rules. |
| **Receipt** | Transaction summary, thermal-width preview, `Print via desktop` action only. | Receipt preview centred with order details alongside. |
| **Reports** | Date filter chips, KPI summary, simple bars, report list. | Filters in left rail, charts and tables in main pane. |
| **Settings** | Grouped sections: connection, appearance, permissions, terminal, about. | Two-column settings with section nav left. |

## 9. What is wrong with the current mobile UI

| Current problem | New design response |
| --- | --- |
| Three styling layers coexist | One design system and one NativeWind token set |
| Large header/top band on POS | Clamped safe-area and a single compact header component |
| Generic cards and long class strings | Purpose-built `AppCard`, variant maps, semantic tokens |
| Nested local tab state, no detail stacks | URL-synced tabs plus stack routes for detail flows |
| Product list and cart compete for space | Phone sticky cart bar; tablet persistent cart pane |
| Payment and receipt states are ambiguous | Explicit step sequence and honest status labels |
| Empty/error states are plain text | Icon + message + action components everywhere |
| Inconsistent status colours | One semantic status map shared by orders, tables, stock and payments |

## 10. Non-goals

- No WebView, HTML, DOM or CSS.
- No copied web layout.
- No new font or icon packages.
- No invented payment success, PIN provisioning, PSP adapter or printer hardware.
- No measured performance claims without terminal evidence.
