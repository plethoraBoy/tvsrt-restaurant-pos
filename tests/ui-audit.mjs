// Static DOM/CSS accessibility + responsive heuristics across every major route.
// Run: node tests/ui-audit.mjs [outputDir]
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUT = path.resolve(process.argv[2] ?? 'docs/audit');
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const WIDTHS = [390, 768, 1440];
const ROUTES = [
  ['login', '/en/login', false], ['dashboard', '/en', true], ['pos', '/en/pos', true],
  ['orders', '/en/orders', true], ['kitchen', '/en/kitchen', true], ['menu', '/en/menu', true],
  ['tables', '/en/tables', true], ['inventory', '/en/inventory', true],
  ['customers', '/en/customers', true], ['staff', '/en/staff', true],
  ['reports', '/en/reports', true], ['settings', '/en/settings', true], ['tamil', '/ta', false],
];

const AUDIT = `(() => {
  const vis = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0 && r.width > 0 && r.height > 0; };
  const text = (el) => (el.innerText || el.textContent || '').trim().slice(0, 60);
  const parse = (c) => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] }; };
  const lum = (c) => { const s = [c.r, c.g, c.b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const bgOf = (el) => {
    const layers = [];
    let n = el;
    while (n) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c && c.a > 0) layers.push(c);
      n = n.parentElement;
    }
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) {
      const c = layers[i];
      bg = {
        r: c.r * c.a + bg.r * (1 - c.a),
        g: c.g * c.a + bg.g * (1 - c.a),
        b: c.b * c.a + bg.b * (1 - c.a),
        a: 1,
      };
    }
    return bg;
  };
  const out = { unlabeledButtons: [], unlabeledInputs: [], imagesWithoutAlt: [], headingJumps: [], duplicateIds: [], smallTargets: [], contrast: [] };
  const seenIds = new Set();
  for (const el of document.querySelectorAll('[id]')) { if (seenIds.has(el.id)) out.duplicateIds.push(el.id); seenIds.add(el.id); }
  for (const el of document.querySelectorAll('button,[role=button],a[href]')) {
    if (!vis(el)) continue;
    const label = (el.getAttribute('aria-label') || el.getAttribute('title') || text(el) || el.querySelector('img[alt]')?.getAttribute('alt') || '').trim();
    if (!label) out.unlabeledButtons.push(el.outerHTML.slice(0, 160));
    const r = el.getBoundingClientRect();
    if (r.width < 44 || r.height < 44) out.smallTargets.push({ tag: el.tagName, label: label.slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) });
  }
  for (const el of document.querySelectorAll('input,select,textarea')) {
    if (!vis(el) || el.type === 'hidden') continue;
    const labelled = el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby');
    if (!labelled) out.unlabeledInputs.push(el.outerHTML.slice(0, 160));
  }
  for (const el of document.querySelectorAll('img')) if (vis(el) && !el.hasAttribute('alt')) out.imagesWithoutAlt.push(el.outerHTML.slice(0, 160));
  let prev = 0;
  for (const el of document.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
    const level = +el.tagName[1];
    if (prev && level > prev + 1) out.headingJumps.push({ from: prev, to: level, text: text(el) });
    prev = level;
  }
  const contrastSeen = new Set();
  for (const el of document.querySelectorAll('p,span,div,button,a,label,li,td,th,h1,h2,h3,h4,h5,h6')) {
    if (!vis(el) || el.children.length) continue;
    const t = text(el); if (!t) continue;
    const s = getComputedStyle(el);
    const fg = parse(s.color); const bg = bgOf(el);
    if (!fg || fg.a < 0.99) continue;
    const r = ratio(fg, bg);
    const size = parseFloat(s.fontSize); const bold = +s.fontWeight >= 700;
    const large = size >= 24 || (size >= 18.66 && bold);
    const need = large ? 3 : 4.5;
    if (r < need) {
      const key = t + '|' + s.color + '|' + JSON.stringify(bg);
      if (!contrastSeen.has(key)) { contrastSeen.add(key); out.contrast.push({ text: t, color: s.color, bg, size, bold, ratio: +r.toFixed(2), need }); }
    }
  }
  for (const k of Object.keys(out)) out[k] = out[k].slice(0, 25);
  return out;
})()`;

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];
for (const width of WIDTHS) {
  const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : width === 768 ? 1024 : 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(e.message));
  let loggedIn = false;
  for (const [name, route, needsAuth] of ROUTES) {
    const errorsBefore = errors.length;
    try {
      if (needsAuth && !loggedIn) {
        await page.goto(`${BASE}/en/login`, { waitUntil: 'domcontentloaded' });
        await page.locator('input[name="identifier"]').first().fill('admin@pos.com');
        await page.locator('form input').nth(1).fill('password123');
        await page.getByRole('button', { name: 'Sign in' }).click();
        await page.waitForURL('**/en', { timeout: 20000 });
        loggedIn = true;
      }
      await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(400);
      const audit = await page.evaluate(AUDIT);
      results.push({ width, route, name, ...audit, consoleErrors: errors.slice(errorsBefore) });
      console.log(`audited ${name}-${width}: contrast=${audit.contrast.length} labels=${audit.unlabeledButtons.length + audit.unlabeledInputs.length} small=${audit.smallTargets.length}`);
    } catch (e) { results.push({ width, route, name, error: String(e) }); console.error(`FAILED ${name}-${width}: ${e}`); }
  }
  await context.close();
}
await browser.close();
await writeFile(path.join(OUT, 'UI_AUDIT.json'), JSON.stringify(results, null, 2));
console.log(`Wrote ${results.length} audit entries to ${OUT}`);
