// Automated WCAG audit with the already-installed axe-core (no new dependency).
// Run from restaurant-pos: node tests/axe-audit.mjs [outputDir]
import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(process.argv[2] ?? 'docs/audit');
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const AXE_PATH = path.resolve(HERE, '../node_modules/axe-core/axe.min.js');
const WIDTHS = [390, 768, 1440];
const ROUTES = [
  ['login', '/en/login', false], ['dashboard', '/en', true], ['pos', '/en/pos', true],
  ['orders', '/en/orders', true], ['kitchen', '/en/kitchen', true], ['menu', '/en/menu', true],
  ['tables', '/en/tables', true], ['inventory', '/en/inventory', true],
  ['customers', '/en/customers', true], ['staff', '/en/staff', true],
  ['reports', '/en/reports', true], ['settings', '/en/settings', true], ['tamil', '/ta', false],
];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

await mkdir(OUT, { recursive: true });
const axeSource = await readFile(AXE_PATH, 'utf8');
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
    const entry = { width, name, route, violations: [], error: null };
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
      // next-intl sets <html lang> and the document title during hydration;
      // waiting avoids false positives on document-title/html-has-lang.
      await page.waitForFunction(
        () => Boolean(document.documentElement.lang) && document.title.trim().length > 0,
        undefined,
        { timeout: 10000 },
      );
      await page.waitForTimeout(500);
      await page.addScriptTag({ content: axeSource });
      const summary = await page.evaluate(async (tags) => {
        const result = await window.axe.run(document, {
          runOnly: { type: 'tag', values: tags },
          resultTypes: ['violations'],
        });
        return result.violations.map((violation) => ({
          id: violation.id,
          impact: violation.impact,
          help: violation.help,
          nodes: violation.nodes.length,
          targets: violation.nodes.slice(0, 3).map((node) => ({
            target: node.target,
            summary: (node.failureSummary ?? '').slice(0, 240),
          })),
        }));
      }, TAGS);
      entry.violations = summary;
      console.log(`${name}@${width}: ${summary.length} axe violations`);
    } catch (error) {
      entry.error = String(error);
      console.error(`FAILED ${name}@${width}: ${error}`);
    }
    results.push(entry);
  }
  await context.close();
}
await browser.close();

const totalViolations = results.reduce((sum, entry) => sum + entry.violations.length, 0);
await writeFile(
  path.join(OUT, 'AXE_RESULTS.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), tags: TAGS, totalViolations, results }, null, 2)
);
console.log(`Wrote ${results.length} axe results (${totalViolations} violations) to ${OUT}`);
