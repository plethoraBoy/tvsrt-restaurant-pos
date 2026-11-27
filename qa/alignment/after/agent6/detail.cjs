const fs = require('node:fs');
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const [route, width] = [process.argv[3], Number(process.argv[4])];
const v = d.visits.find((x) => x.route === route && x.width === width);
if (!v) { console.log('no visit'); process.exit(0); }
console.log(JSON.stringify(v.findings, null, 2));
