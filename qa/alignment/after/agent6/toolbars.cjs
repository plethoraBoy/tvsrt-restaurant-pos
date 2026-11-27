const fs = require('node:fs');
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
for (const v of d.visits) {
  if (v.outcome !== 'ok' || !['/reports', '/customers'].includes(v.route)) continue;
  if (![320, 375, 1366].includes(v.width)) continue;
  console.log(`${v.route} @${v.width}`);
  for (const t of v.findings.toolbarCenterMismatch) {
    console.log(`  ${t.toolbar} spread=${t.spread} centers=[${t.centers}]`);
    for (const c of t.controls) console.log(`     x=${c.rect.x} y=${c.rect.y} w=${c.rect.width} h=${c.rect.height} ${c.selector.slice(0, 100)}`);
  }
}
