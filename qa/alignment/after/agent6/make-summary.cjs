// Write a compact before/after measurement summary for the fixed defect types.
const fs = require('node:fs');
const dir = 'qa/alignment/after/agent6';
const load = (f) => JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
const before = load('before-measurements.json');
const afterLight = load('after-measurements.json');
const afterDark = load('after-measurements-dark.json');

// key: route@width -> visit (only successful visits)
const index = (report) => new Map(report.visits.filter((v) => v.outcome === 'ok').map((v) => [`${v.route}@${v.width}`, v]));
const B = index(before);
const L = index(afterLight);
const D = index(afterDark);

const cases = [
  { type: 'TOOLBAR_CENTER_MISMATCH', label: 'reports toolbar pair', route: '/reports', widths: [320, 375, 430, 768, 1024, 1366, 1440, 1920], field: 'toolbarCenterMismatch', metric: 'spreads' },
  { type: 'TOOLBAR_CENTER_MISMATCH', label: 'customers card actions', route: '/customers', widths: [320, 375], field: 'toolbarCenterMismatch', metric: 'spreads' },
  { type: 'CONTROL_OUTSIDE_PARENT', label: 'audit filter actions', route: '/audit', widths: [768], field: 'controlOutsideParent', metric: 'count' },
  { type: 'CONTROL_OUTSIDE_PARENT', label: 'audit#activity filter actions', route: '/audit#activity', widths: [768], field: 'controlOutsideParent', metric: 'count' },
  { type: 'CARD_ROW_MISMATCH', label: 'automation summary cards', route: '/automation', widths: [320, 1024], field: 'cardRowMismatch', metric: 'spreads' },
  { type: 'CARD_ROW_MISMATCH', label: 'integration summary cards', route: '/integrations', widths: [375, 1024], field: 'cardRowMismatch', metric: 'spreads' },
  { type: 'CARD_ROW_MISMATCH', label: 'kitchen tickets', route: '/kitchen', widths: [768], field: 'cardRowMismatch', metric: 'spreads' },
  { type: 'BUTTON_OVERLAP', label: 'tables move pad', route: '/tables', widths: [768], field: 'buttonOverlap', metric: 'count' },
  { type: 'CONTROL_OUTSIDE_PARENT', label: 'tables header + move pad', route: '/tables', widths: [768], field: 'controlOutsideParent', metric: 'count' },
  { type: 'GAP_INCONSISTENT', label: 'audit pagination (deferred)', route: '/audit', widths: [1366], field: 'gapInconsistent', metric: 'gaps' },
];

const metric = (v, field, kind) => {
  if (!v) return null;
  const f = v.findings[field] || [];
  if (kind === 'count') return f.length;
  if (kind === 'spreads') return f.map((x) => x.spread ?? `top:${x.topSpread}/h:${x.heightSpread}`);
  return f.map((x) => x.gaps || x.spread);
};

const out = {
  schema: 'skyview.ui-alignment.agent6-before-after/v1',
  generatedAt: new Date().toISOString(),
  note: 'Mechanical DOM geometry only; no human visual approval. before = fresh probe of the pre-fix tree (Agent 1 before-report is untouched).',
  beforeFile: 'qa/alignment/after/agent6/before-measurements.json',
  afterFiles: ['qa/alignment/after/agent6/after-measurements.json', 'qa/alignment/after/agent6/after-measurements-dark.json'],
  cases: [],
};
for (const c of cases) {
  for (const width of c.widths) {
    const k = `${c.route}@${width}`;
    out.cases.push({
      defectType: c.type, label: c.label, route: c.route, width,
      before: metric(B.get(k), c.field, c.metric),
      afterLight: metric(L.get(k), c.field, c.metric),
      afterDark: metric(D.get(k), c.field, c.metric),
      status: c.type === 'GAP_INCONSISTENT' ? 'deferred' : 'fixed',
    });
  }
}
fs.writeFileSync(`${dir}/agent6-before-after.json`, JSON.stringify(out, null, 2));
console.log(`Wrote agent6-before-after.json (${out.cases.length} cases)`);
