// Runtime control-integrity audit: finds obviously dead/inert controls across
// every major route and viewport. Run: node tests/control-audit.mjs [outputDir]
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUT = path.resolve(process.argv[2] ?? 'docs/audit');
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3000';
const WIDTHS = [390, 768, 1440];
const ROUTES = [
  ['login', '/en/login', false], ['dashboard', '/en', true], ['pos', '/en/pos', true],
  ['orders', '/en/orders', true], ['kitchen', '/en/kitchen', true], ['menu', '/en/menu', true],
  ['tables', '/en/tables', true], ['inventory', '/en/inventory', true],
  ['customers', '/en/customers', true], ['staff', '/en/staff', true],
  ['reports', '/en/reports', true], ['settings', '/en/settings', true], ['tamil', '/ta', false],
];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];

for (const width of WIDTHS) {
  const context = await browser.newContext({
    viewport: { width, height: width === 390 ? 844 : width === 768 ? 1024 : 900 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  let loggedIn = false;
  for (const [name, route, needsAuth] of ROUTES) {
    const entry = { width, name, route, error: null };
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
      const found = await page.evaluate(() => {
        const vis = (el) => {
          const s = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0 && r.width > 0 && r.height > 0;
        };
        const out = { deadLinks: [], roleButtonsNotFocusable: [], ariaDisabledButClickable: [], formsWithoutSubmit: [] };
        for (const el of document.querySelectorAll('a[href]')) {
          if (!vis(el)) continue;
          const href = (el.getAttribute('href') ?? '').trim().toLowerCase();
          if (href === '' || href === '#' || href.startsWith('javascript:')) {
            out.deadLinks.push((el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 60));
          }
        }
        for (const el of document.querySelectorAll('[role="button"]')) {
          if (!vis(el)) continue;
          const focusable = el.tabIndex >= 0 || el.matches('button,a[href],input,select,textarea');
          if (!focusable) out.roleButtonsNotFocusable.push((el.getAttribute('aria-label') || el.innerText || '').trim().slice(0, 60));
        }
        for (const el of document.querySelectorAll('[aria-disabled="true"]')) {
          if (!vis(el) || el.matches(':disabled')) continue;
          const s = getComputedStyle(el);
          if (s.pointerEvents !== 'none') out.ariaDisabledButClickable.push((el.getAttribute('aria-label') || el.innerText || '').trim().slice(0, 60));
        }
        for (const form of document.querySelectorAll('form')) {
          if (!vis(form)) continue;
          const submit = form.querySelector('[type="submit"],button:not([type="button"]):not([type="reset"])');
          if (!submit) out.formsWithoutSubmit.push((form.getAttribute('aria-label') || form.className || '').slice(0, 60));
        }
        return out;
      });
      Object.assign(entry, found);
      const total = Object.values(found).reduce((sum, list) => sum + list.length, 0);
      console.log(`${name}@${width}: ${total} control findings`);
    } catch (error) {
      entry.error = String(error);
      console.error(`FAILED ${name}@${width}: ${error}`);
    }
    results.push(entry);
  }
  await context.close();
}
await browser.close();

await writeFile(path.join(OUT, 'CONTROL_AUDIT.json'), JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2));
console.log(`Wrote ${results.length} control audit states to ${OUT}`);
