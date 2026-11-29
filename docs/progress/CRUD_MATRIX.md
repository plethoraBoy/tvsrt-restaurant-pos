# CRUD matrix — 2026-11-30

PASS evidence is from executed HTTP calls through `localhost:3000` → Axum `:4000` → Supabase.
`N/A` means the page does not expose that operation.

| Page | Entity/table | Create | Read | Update | Delete | Validation | Auth/RLS | Test | Result | Fix summary | Remaining risk |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `/admin` Roles | Role | PASS 201 | PASS 200 | PASS 200 | PASS 204 temp / 400 assigned | PASS | manager guard | roles HTTP script | PASS | added PUT/DELETE, role-name guard | browser click-through not run |
| `/admin` Page access | PageAccessGrant | PASS upsert | PASS matrix | PASS upsert | PASS reset | PASS | manager guard | SQL temp rows | PASS | real matrix/copy/reset | browser click-through not run |
| `/admin/subscriptions` | Plan/Tenant | PASS 201 | PASS 200 | PASS subscription | PASS cleanup | PASS | manager guard | SQL temp rows | PASS | real sub-resource handlers | browser click-through not run |
| `/menu` | MenuCategory | PASS 200→201 | PASS | PASS | PASS 204 | N/A | JWT | sweep script | PASS | generic nested fallback + 201 | fine-grained permissions untested |
| `/purchase-orders` | Supplier | PASS | PASS | PASS | PASS 204 | N/A | JWT | sweep script | PASS | generic fallback | — |
| `/customers` | Customer | PASS | PASS | PASS | PASS 204 | PASS dup phone | JWT | sweep script | PASS | added DELETE + duplicate check | — |
| `/stations` | KitchenStation | PASS | PASS | PASS | PASS 204 | PASS code | JWT | sweep script | PASS | insert required `code` | — |
| `/invoices` | Invoice | PASS | PASS list/by-order | N/A | N/A | N/A | JWT | sweep script | PASS | added list route | print endpoints unverified |
| All other pages | various | NOT_TESTED | see `PAGE_VERIFICATION_MATRIX.md` | NOT_TESTED | NOT_TESTED | NOT_TESTED | — | — | NOT_STARTED | — | full per-page E2E pending |
