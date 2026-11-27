// Captures the "as found" baseline at fixed viewports using already-installed Playwright + system Chrome.
// Run: node tests/baseline-capture.mjs [outputDir]
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUT = path.resolve(process.argv[2] ?? 'docs/baseline');
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const WIDTHS = [390, 768, 1440];
const ROUTES = [
  ['login', '/en/login', false],
  ['dashboard', '/en', true],
  ['pos', '/en/pos', true],
  ['orders', '/en/orders', true],
  ['kitchen', '/en/kitchen', true],
  ['menu', '/en/menu', true],
  ['tables', '/en/tables', true],
  ['inventory', '/en/inventory', true],
  ['customers', '/en/customers', true],
  ['staff', '/en/staff', true],
  ['reports', '/en/reports', true],
  ['settings', '/en/settings', true],
  ['tamil', '/ta', false],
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
  const consoleErrors = [];
  const failedRequests = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') consoleErrors.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));
  page.on('requestfailed', (request) => failedRequests.push(`${request.method()} ${request.url()} — ${request.failure()?.errorText}`));
  page.on('response', (response) => {
    if (response.status() >= 400) failedRequests.push(`${response.status()} ${response.url()}`);
  });

  let loggedIn = false;
  for (const [name, route, needsAuth] of ROUTES) {
    const errorsBefore = consoleErrors.length;
    const failuresBefore = failedRequests.length;
    let note = '';
    try {
      if (needsAuth && !loggedIn) {
        await page.goto(`${BASE}/en/login`, { waitUntil: 'domcontentloaded' });
        await page.locator('input[name="identifier"]').first().fill('admin@pos.com');
        const inputs = page.locator('form input');
        await inputs.nth(1).fill('password123');
        await page.getByRole('button', { name: 'Sign in' }).click();
        await page.waitForURL('**/en', { timeout: 20000 });
        loggedIn = true;
      }
      await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(600);
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        bodyText: document.body.innerText.slice(0, 300),
        title: document.title,
      }));
      const file = path.join(OUT, `${name}-${width}.png`);
      await page.screenshot({ path: file, fullPage: false });
      results.push({
        width, route, name, file,
        finalUrl: page.url(),
        horizontalOverflow: metrics.scrollWidth - metrics.innerWidth,
        scrollWidth: metrics.scrollWidth,
        innerWidth: metrics.innerWidth,
        title: metrics.title,
        consoleErrors: consoleErrors.slice(errorsBefore),
        failedRequests: failedRequests.slice(failuresBefore),
        note,
      });
      console.log(`captured ${name}-${width}.png overflow=${metrics.scrollWidth - metrics.innerWidth}`);
    } catch (error) {
      results.push({ width, route, name, error: String(error), consoleErrors: consoleErrors.slice(errorsBefore), failedRequests: failedRequests.slice(failuresBefore) });
      console.error(`FAILED ${name}-${width}: ${error}`);
    }
  }
  await context.close();
}
await browser.close();
await writeFile(path.join(OUT, 'BASELINE.json'), JSON.stringify(results, null, 2));
console.log(`Wrote ${results.length} baseline entries to ${OUT}`);
