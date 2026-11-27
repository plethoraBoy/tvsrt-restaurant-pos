// Summarize an agent6 probe JSON into a compact defect list.
const fs = require('node:fs');
const file = process.argv[2] || 'qa/alignment/after/agent6/before-measurements.json';
const d = JSON.parse(fs.readFileSync(file, 'utf8'));
const out = [];
for (const v of d.visits) {
  if (v.outcome !== 'ok') { out.push(`${v.route} @${v.width}: ERROR ${String(v.error).slice(0, 90)}`); continue; }
  const f = v.findings;
  const parts = [];
  if (f.toolbarCenterMismatch?.length) parts.push('TOOLBAR[' + f.toolbarCenterMismatch.map((t) => `${t.toolbar.slice(0, 34)} n=${t.controlCount} spread=${t.spread} centers=[${t.centers}]`).join('; ') + ']');
  if (f.gapInconsistent?.length) parts.push('GAP[' + f.gapInconsistent.map((g) => `parent=${g.parent.classes.slice(0, 30)} gaps=[${g.gaps}] spread=${g.spread} first=${g.controls[0].slice(0, 55)}`).join('; ') + ']');
  if (f.controlOutsideParent?.length) parts.push('OUTSIDE[' + f.controlOutsideParent.slice(0, 3).map((o) => `${o.selector.slice(0, 70)} L=${o.overflow.left} R=${o.overflow.right} T=${o.overflow.top} parent=${o.parent.width}x${o.parent.height}`).join('; ') + ` total=${f.controlOutsideParent.length}]`);
  if (f.buttonOverlap?.length) parts.push('OVERLAP[' + f.buttonOverlap.slice(0, 4).map((o) => `${o.first.slice(0, 34)} vs ${o.second.slice(0, 28)} ${o.overlapX}x${o.overlapY}`).join('; ') + ` total=${f.buttonOverlap.length}]`);
  if (f.cardRowMismatch?.length) parts.push('CARD[' + f.cardRowMismatch.map((c) => `${c.count}cards top=${c.topSpread} h=${c.heightSpread} first=${c.cards[0].selector.slice(0, 52)}`).join('; ') + ']');
  if (f.textClipped?.length) parts.push('CLIP[' + f.textClipped.slice(0, 4).map((c) => `${c.selector.slice(0, 40)} ${c.scrollWidth}>${c.clientWidth}`).join('; ') + ` total=${f.textClipped.length}]`);
  out.push(`${v.route} @${v.width}: ${parts.length ? parts.join(' | ') : 'clean'}`);
}
console.log(out.join('\n'));
