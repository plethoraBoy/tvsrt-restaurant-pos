# Hardware integration

Hardware access is isolated in `@restaurant-pos/hardware` so the POS keeps working when a device is
unavailable. The Electron desktop app owns the native bridge; web and mobile use the same logical
device statuses and print payloads through their platform adapters.

## Supported device categories

- 58mm thermal printer (32 columns)
- 80mm thermal printer (48 columns)
- USB, Bluetooth, and network printer transports
- Kitchen printers by station
- Barcode / QR scanner (keyboard-wedge and HID-capable adapters)
- Cash drawer
- Customer display

## Package layout

- `packages/hardware/src/adapters` — printer, scanner, drawer, and display adapters
- `packages/hardware/src/transports` — web, Electron IPC, network, and mock transports
- `packages/hardware/src` — device manager, status contracts, and receipt job helpers
- `packages/hardware/tests` — 29 unit tests for routing, retries, and graceful degradation

## Print payloads

Receipts are generated as structured, locale-aware documents with EN/TA text and Unicode-capable
fonts. Thermal output uses 32 columns for 58mm and 48 columns for 80mm. A4 and thermal PDFs are
rendered by the backend using embedded Noto Sans Tamil fonts where Tamil text is present.

Tamil thermal printing requires a Unicode-capable printer or a raster fallback. If a printer cannot
render Tamil, the system records a device status message and offers A4/PDF or Unicode plain text
rather than dropping the receipt.

## Failure behavior

Hardware calls return `{ ok, status, message?, retryable }`. Failures never throw into renderer UI
paths. Receipt jobs are persisted for retry and exposed in the sync/hardware status screens.

## Security

- The renderer cannot access the filesystem, serial ports, or raw USB APIs.
- IPC channels are allow-listed and payloads are validated with shared Zod schemas.
- Only the main process can call native printing/hardware modules.
