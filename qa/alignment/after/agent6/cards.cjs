const fs = require('node:fs');
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
for (const v of d.visits) {
  if (v.outcome !== 'ok' || !v.findings.cardRowMismatch?.length) continue;
  console.log(`${v.route} @${v.width}`);
  for (const row of v.findings.cardRowMismatch) {
    console.log('  ' + row.cards.map((c) => `${c.selector.slice(0, 26)} y=${c.rect.y} h=${c.rect.height} w=${c.rect.width}`).join(' | '));
  }
}
