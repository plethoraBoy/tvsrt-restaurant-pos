// Full viewport regression against the "as found" baseline: 13 routes × 390/768/1440.
// Recaptures runtime evidence and compares the baseline's hard gates. Screenshots are
// for human review; this model cannot visually inspect PNGs.
// Run from restaurant-pos: node tests/viewport-regression.mjs [outputDir]
import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUT = path.resolve(process.argv[2] ?? 'docs/regression');
const BASELINE_PATH = path.resolve('docs/baseline/BASELINE.json');
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const WIDTHS = [390, 768, 1440];
const ROUTES = [
  ['login', '/en/login', false], ['dashboard', '/en', true], ['pos', '/en/pos', true],
  ['orders', '/en/orders', true], ['kitchen', '/en/kitchen', true], ['menu', '/en/menu', true],
  ['tables', '/en/tables', true], ['inventory', '/en/inventory', true],
  ['customers', '/en/customers', true], ['staff', '/en/staff', true],
  ['reports', '/en/reports', true], ['settings', '/en/settings', true], ['tamil', '/ta', false],
];

const baseline = JSON.parse(await readFile(BASELINE_PATH, 'utf8'));
const byState = new Map(baseline.map((entry) => [`${entry.name}@${entry.width}`, entry]));
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const current = [];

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
    let errorsBefore = consoleErrors.length;
    let failuresBefore = failedRequests.length;
    const entry = { width, route, name, error: null };
    try {
      if (needsAuth && !loggedIn) {
        await page.goto(`${BASE}/en/login`, { waitUntil: 'domcontentloaded' });
        const identifier = page.locator('input[name="identifier"]').first();
        await identifier.waitFor({ state: 'visible', timeout: 20000 });
        await identifier.fill('admin@pos.com');
        await page.locator('input[name="password"]').fill('password123');
        await page.getByRole('button', { name: 'Sign in' }).click();
        await page.waitForURL('**/en', { timeout: 20000 });
        // Let the post-login transition settle before measuring the dashboard.
        // Otherwise the next goto() aborts in-flight requests and they are
        // incorrectly attributed to the dashboard state.
        await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
        loggedIn = true;
        errorsBefore = consoleErrors.length;
        failuresBefore = failedRequests.length;
      }
      await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
      await page.waitForFunction(
        () => Boolean(document.documentElement.lang) && document.title.trim().length > 0,
        undefined,
        { timeout: 10000 },
      );
      await page.waitForTimeout(600);
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        title: document.title,
      }));
      const file = path.join(OUT, `${name}-${width}.png`);
      await page.screenshot({ path: file, fullPage: false });
      Object.assign(entry, {
        file,
        finalUrl: page.url(),
        horizontalOverflow: metrics.scrollWidth - metrics.innerWidth,
        scrollWidth: metrics.scrollWidth,
        innerWidth: metrics.innerWidth,
        title: metrics.title,
        consoleErrors: consoleErrors.slice(errorsBefore),
        failedRequests: failedRequests.slice(failuresBefore),
      });
    } catch (error) {
      entry.error = String(error);
      entry.consoleErrors = consoleErrors.slice(errorsBefore);
      entry.failedRequests = failedRequests.slice(failuresBefore);
      console.error(`FAILED ${name}@${width}: ${error}`);
    }
    current.push(entry);
    const baselineEntry = byState.get(`${name}@${width}`);
    const deltas = [];
    if (!baselineEntry) deltas.push('missing-baseline');
    else {
      if (entry.horizontalOverflow !== baselineEntry.horizontalOverflow) deltas.push(`overflow ${baselineEntry.horizontalOverflow}→${entry.horizontalOverflow}`);
      if (entry.consoleErrors?.length !== baselineEntry.consoleErrors?.length) deltas.push(`console ${baselineEntry.consoleErrors?.length}→${entry.consoleErrors?.length}`);
      if (entry.failedRequests?.length !== baselineEntry.failedRequests?.length) deltas.push(`requests ${baselineEntry.failedRequests?.length}→${entry.failedRequests?.length}`);
      if (entry.title !== baselineEntry.title) deltas.push(`title ${baselineEntry.title}→${entry.title}`);
    }
    console.log(`${name}@${width}: ${deltas.length ? deltas.join(', ') : 'matches baseline'}`);
  }
  await context.close();
}
await browser.close();

const regressions = [];
for (const entry of current) {
  const baselineEntry = byState.get(`${entry.name}@${entry.width}`);
  if (!baselineEntry || entry.error || baselineEntry.horizontalOverflow !== entry.horizontalOverflow) {
    regressions.push({ state: `${entry.name}@${entry.width}`, reason: 'missing/error/overflow', baseline: baselineEntry?.horizontalOverflow, current: entry.horizontalOverflow });
  }
  if ((baselineEntry?.consoleErrors?.length ?? 0) !== (entry.consoleErrors?.length ?? 0)) {
    regressions.push({ state: `${entry.name}@${entry.width}`, reason: 'console errors', baseline: baselineEntry?.consoleErrors?.length, current: entry.consoleErrors?.length });
  }
  if ((baselineEntry?.failedRequests?.length ?? 0) !== (entry.failedRequests?.length ?? 0)) {
    regressions.push({ state: `${entry.name}@${entry.width}`, reason: 'failed requests', baseline: baselineEntry?.failedRequests?.length, current: entry.failedRequests?.length });
  }
}

const summary = {
  generatedAt: new Date().toISOString(),
  baselineStates: baseline.length,
  currentStates: current.length,
  regressions,
  passed: regressions.length === 0 && current.length === baseline.length,
};
await writeFile(path.join(OUT, 'REGRESSION.json'), JSON.stringify({ summary, current }, null, 2));
console.log(`Regression ${summary.passed ? 'PASSED' : 'FAILED'}: ${regressions.length} deltas over ${current.length} states → ${OUT}`);
if (!summary.passed) process.exitCode = 1;
