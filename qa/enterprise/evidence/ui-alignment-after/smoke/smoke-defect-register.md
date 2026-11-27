# UI Alignment Defect Register (QA-safe AFTER capture)

- Generated: 2026-11-23T05:43:21.138Z
- Base URL: http://127.0.0.1:3000
- Phase: `smoke`; output: `qa/enterprise/evidence/ui-alignment-after/smoke`.
- Coverage mode: `probe` (2 authenticated route visits + 1 unauthenticated login visits = 3 total captures)
- Visual pass: **NOT CLAIMED**. Rows come from DOM geometry and runtime telemetry; every row stays OPEN until a human verifies a fix.
- Screenshots: `qa/enterprise/evidence/ui-alignment-after/smoke/screenshots/<width>/<slug>.png`; login: `qa/enterprise/evidence/ui-alignment-after/smoke/screenshots/login-<width>.png`.

## Coverage

- Requested manifest routes: 158 (unique base routes: 127, hash variants: 31).
- Widths: 375px. Heights: 844px for 320/375/430, 900px otherwise.
- Executed route visits: 3; errors: 0.
  - 375px: 2 route visits (1 base, 1 hash variants), 0 defect rows.
- Coverage gaps: --routes=2 limited execution to the first 2 manifest routes; --max-visits=2 truncated the visit plan

## Counts by defect type

| Type | Rows |
| --- | ---: |

## Counts by route (top 40)

| Route | Width | Defect rows |
| --- | ---: | ---: |

## Defect register

| # | Page | Component/selector | Screenshot | Expected position | Actual position / measurements | Alignment problem | Root cause hypothesis | Responsible file (hypothesis) | Required correction | Verification status |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | - | - | - | - | - | No geometry defects detected by the rules in this harness | - | - | - | OPEN |

## Runtime / console evidence

| Page | Width | Kind | Detail |
| --- | ---: | --- | --- |
| / | 375 | console | Failed to load resource: the server responded with a status of 503 (Service Unavailable) |
| / | 375 | request | 503 http://127.0.0.1:3000/api/settings/theme-config?scope=global |

## In-app browser inspection

In-app browser evidence was not available at report generation time.

## Method limits

- Geometry is measured with getBoundingClientRect after DOMContentLoaded/network-idle settle. No pixel-level human review is implied.
- Root cause hypotheses and responsible files are inferred from selectors/routes; they are not proven source attributions.
- Hidden/inert dialogs and scroll containers are excluded from parent-bounds checks; intentionally absolute overlays can still be flagged for review.
