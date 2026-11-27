// Produce a compact before/after table for Agent 6's fixed defect types.
const fs = require('node:fs');
const dir = 'qa/alignment/after/agent6';
const before = JSON.parse(fs.readFileSync(`${dir}/before-measurements.json`, 'utf8'));
const after = JSON.parse(fs.readFileSync(`${dir}/${process.argv[2] || 'after-measurements.json'}`, 'utf8'));
const key = (v) => `${v.route}@${v.width}`;
const B = new Map(before.visits.map((v) => [key(v), v]));
const types = ['toolbarCenterMismatch', 'controlOutsideParent', 'buttonOverlap', 'cardRowMismatch', 'gapInconsistent', 'textClipped'];
const rows = [];
for (const v of after.visits) {
  const b = B.get(key(v));
  if (!b || b.outcome !== 'ok' || v.outcome !== 'ok') continue;
  const changes = [];
  for (const type of types) {
    const bf = b.findings[type] || [];
    const af = v.findings[type] || [];
    if (!bf.length && !af.length) continue;
    let detail = '';
    if (type === 'toolbarCenterMismatch') detail = `spreads ${bf.map((x) => x.spread).join('/')} -> ${af.map((x) => x.spread).join('/')}`;
    else if (type === 'cardRowMismatch') detail = `top ${bf.map((x) => x.topSpread).join('/')}->${af.map((x) => x.topSpread).join('/')} h ${bf.map((x) => x.heightSpread).join('/')}->${af.map((x) => x.heightSpread).join('/')}`;
    else detail = `count ${bf.length} -> ${af.length}`;
    changes.push(`${type}: ${detail}`);
  }
  rows.push(`${key(v)} ${changes.length ? changes.join(' | ') : 'clean both'}`);
}
console.log(rows.join('\n'));
