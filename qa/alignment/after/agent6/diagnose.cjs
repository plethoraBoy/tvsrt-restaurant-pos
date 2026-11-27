// One-off DOM dump for a specific button geometry finding.
const { chromium } = require('@playwright/test');
(async () => {
  const route = process.argv[2] || '/audit';
  const width = Number(process.argv[3] || 768);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 } });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:3000/en/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[name="identifier"]').first().fill('admin@pos.com');
  await page.locator('input[name="password"]').fill('password123');
  await page.locator('button[type="submit"]').first().click();
  await page.waitForFunction(() => !location.pathname.includes('/login') && !!document.querySelector('a[href^="/en/"]'), undefined, { timeout: 25000 });
  await page.goto(`http://127.0.0.1:3000/en${route}`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
  const info = await page.evaluate(() => {
    const out = [];
    const r = (el) => { const x = el.getBoundingClientRect(); return { x: Math.round(x.x), y: Math.round(x.y), w: Math.round(x.width), h: Math.round(x.height) }; };
    for (const b of document.querySelectorAll('button')) {
      const pr = b.getBoundingClientRect();
      const parent = b.parentElement;
      if (!parent) continue;
      const p = parent.getBoundingClientRect();
      const L = p.left - pr.left, R = pr.right - p.right;
      if (L > 4 || R > 4) {
        const cs = getComputedStyle(b), ps = getComputedStyle(parent);
        out.push({
          button: b.outerHTML.slice(0, 320),
          buttonRect: r(b), parentTag: parent.tagName, parentClass: parent.className,
          parentRect: r(parent), L: Math.round(L * 10) / 10, R: Math.round(R * 10) / 10,
          buttonStyle: { minWidth: cs.minWidth, width: cs.width, margin: cs.margin, transform: cs.transform, position: cs.position, textAlign: cs.textAlign, display: cs.display },
          parentStyle: { display: ps.display, justifyContent: ps.justifyContent, gap: ps.gap, overflowX: ps.overflowX, textAlign: ps.textAlign, padding: ps.padding },
          ancestors: [parent, parent.parentElement, parent.parentElement?.parentElement].filter(Boolean).map((e) => `${e.tagName}.${String(e.className).slice(0, 90)}`),
        });
      }
    }
    return out;
  });
  console.log(JSON.stringify(info, null, 2));
  await browser.close();
})();
