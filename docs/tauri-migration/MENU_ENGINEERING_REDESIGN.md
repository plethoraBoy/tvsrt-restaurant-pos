# Menu Engineering redesign

The old page was the generic enterprise report workspace pointed at
`/api/v1/enterprise/reports/menuEngineering`, which does not exist — hence
"Something went wrong". The filter and reset controls also sat visually apart
from the data.

## What changed

- New dedicated `MenuEngineeringWorkspace` (`apps/web/src/components/menu/MenuEngineeringWorkspace.tsx`), routed from both the web and Tauri enterprise workspaces for `menuEngineering`.
- Uses real endpoints: `GET /menu-items`, `GET /categories`, `POST /menu-items`, `PUT /menu-items/:id`, and `POST /menu-csv/import`. No report endpoint, no mock data.
- Excel import: `.xlsx/.xls` is parsed in-browser with SheetJS, friendly headers (`Item Name`, `Group`, `Rate`, `Cost`, `Veg`, …) are normalised to the existing menu CSV contract, a preview is shown, and the rows are imported through the existing server-side CSV importer (create/update counts come from the API).
- Manual add/edit dialog backed by the menu API.
- One inline filter panel: search, category, date range and availability in a single grid, with **Apply** and **Reset** in the same panel footer — not a detached control row.
- Item table shows real price, cost, computed margin, station, availability and an Edit action.

## Backend fix found during verification

- The running catalog and gateway binaries were stale: `/api/v1/menu-csv/*` existed in source but returned 404. Rebuilt both and restarted the stack.
- `GET /api/v1/menu-items` returned only id/name/category/price/available, so cost and margin could not be shown. It now also returns `cost`, `taxRate`, `station`, `isVeg`, `description` and `createdAt` (additive contract change).

## Verified

- Page renders with three real menu items, no error banner and no raw translation keys.
- Filter "biryani" + Apply → 1 row; Reset → 3 rows.
- Add item dialog opens with all required fields.
- A sample `.xlsx` with friendly headers produced the expected CSV preview; import returned HTTP 200 and created the item with category resolved.
- After the additive API change, the table showed real costs/margins (e.g. Biryani ₹480 / ₹220 / 54.2%) and the category name instead of a raw ID.
- `bun run typecheck:web` and Tauri typecheck: exit 0. `bun run test:web`: 93 files, 439 tests passed (3 new Excel header tests).

The test item and its test category were deleted from Supabase after verification.
