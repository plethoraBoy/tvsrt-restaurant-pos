# Page verification matrix — 2026-11-30

Statuses: FIXED AND VERIFIED (FV), FIXED BUT NOT VERIFIED (FNV), NOT FIXED (NF),
BLOCKED BY EXTERNAL DEPENDENCY (BED), NOT APPLICABLE (NA).

| Platform | Module | Page | Read | Create/Update/Delete | Buttons | DB | Status |
|---|---|---|---|---|---|---|---|
| Web | Roles | `/admin` | 200 + real rows | temp role C/U/D verified | 3 | PostgreSQL | FV |
| Web | Page access | `/admin` matrix | 200 full matrix | copy/reset/upsert SQL verified | shared | PostgreSQL | FV |
| Web | Plans/Tenants | `/admin/subscriptions` | 200 + real rows | temp plan/feature/device verified | shared | PostgreSQL | FV |
| Web | Dashboard | `/` | report endpoints 200 | NA | 2 | PostgreSQL | FV (data), NF (browser) |
| Web | Menu/Categories | `/menu` | 200 | temp category C/U/D verified | 7 | PostgreSQL | FV |
| Web | Suppliers | `/purchase-orders` | 200 | temp supplier C/U/D verified | 3 | PostgreSQL | FV |
| Web | Customers | `/customers` | 200 | temp customer C/U/D verified | 4 | PostgreSQL | FV |
| Web | Stations | `/stations` | 200 | temp station C/U/D verified | 0 | PostgreSQL | FV |
| Web | Invoices | `/invoices` | 200 list + by-order | invoice create verified earlier | 3 | PostgreSQL | FV |
| Web | Kitchen/KOT | `/kitchen` | 200 tickets, stations, KOT | PATCH/POST handlers tested earlier | shared | PostgreSQL | FNV |
| Web | Orders/Payments | `/orders`, `/pos` | 200 | order/payment handlers tested earlier | shared | PostgreSQL | FNV |
| Web | Inventory | `/inventory` | 200 adjust + alerts | adjust/set handlers tested earlier | 4 | PostgreSQL | FNV |
| Web | Remaining 27 pages | various | static inventory only | not exercised | unknown | — | NF |
| Mobile | Orders/auth | Expo app | source reviewed only | not exercised | — | — | BED |
| Electron | Billing/printing | desktop app | build + 84 tests passed | hardware untested | — | — | BED |

Live sweep: 51/51 GET endpoints returned 2xx through web proxy → Axum → Supabase.
Temporary CRUD rows were created and removed for categories, suppliers, customers and kitchen stations.
