# Restaurant POS transformation progress

Branch: `feat/network-modes`. Work is committed incrementally with conventional commits.

## Completed changes

### Phase 1 and 2, discovery and architecture

- Audited backend, web, mobile, database, permissions, integrations and offline systems.
- Confirmed the existing project is a real POS implementation, not a mock.
- Identified the missing SaaS tenant, plan, subscription, credit and feature flag layer.
- Identified the two required operating modes and the need for server-side enforcement.

### Phase 3 and 4, design system and frontend

- Native mobile uses the Night Service design system with NativeWind tokens, icon-only footer navigation and clamped safe areas.
- Web super admin gained a subscription workspace for plans, tenants, plan features and registered floor devices.
- All new UI uses real API calls, TanStack Query, loading, empty and error states.

### Phase 6, network modes

- Captain, waiter, cashier and kitchen staff roles are restricted to the authorized restaurant LAN.
- Backend `RestaurantNetworkGuard` validates client IP against configured CIDRs and requires a registered device ID.
- Admin roles keep secure remote access.
- Mobile derives operating mode from role and blocks order operations when the restaurant server is unreachable.
- Device ID is generated, persisted in secure storage and sent on every paired request.

### Phase 7 and 8, database and security

- Added tenant, plan, plan feature, subscription, feature grant, usage record and credit balance models.
- Added registered device model and additive PostgreSQL migrations with a safe default tenant and Base plan bootstrap.
- JWT access and refresh payloads now carry tenant ID.
- Backend `PlanFeatureGuard` checks active subscriptions and tenant feature overrides. Report export is the first gated feature.
- Super admin can manage plans, tenant subscriptions, plan features and device registration without source edits.

## Verification

- Root typecheck PASS.
- Root lint PASS.
- Mobile tests PASS, 32 files and 192 tests.
- Web tests PASS, 89 files and 420 tests.
- Backend pure policy tests PASS, 2 files and 7 tests.
- Backend build PASS.
- Web production build PASS with the new `/admin/subscriptions` route.
- Metro Android bundle export PASS.
- Release APK build PASS.
- expo-doctor reports minor SDK package version drift. Build still succeeds.

## Remaining work and blockers

- Captain dedicated app and full KDS hardware behavior need device verification.
- QR customer ordering, wallet, WABA, Tally, SAP and Meta Ads need external credentials and approved API contracts.
- AI assistant features need an approved model provider.
- Marketing Manager prices remain admin-configurable because they were not supplied.
- Production migration needs a staging run before deployment.
- Physical printer, haptics, tablet rendering and realtime timing remain NOT VERIFIED.
