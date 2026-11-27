// Enterprise responsive QA harness. Default mode emits a deterministic URL and
// localStorage fixture manifest without launching a browser:
//   node tests/enterprise-responsive.mjs
// Optional mechanical execution (never a visual pass claim):
//   BASE_URL=http://127.0.0.1:3000 node tests/enterprise-responsive.mjs --execute --widths=390,768,1440 --routes=/enterprise
// Output is JSON on stdout; --out=<file> also writes the same document.
import fs from 'node:fs';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIDTHS = [320, 360, 375, 390, 414, 430, 600, 768, 820, 1024, 1280, 1366, 1440, 1536, 1600, 1920, 2560];
const LOCALES = ['en', 'ta'];
const CATALOG_PATH = 'packages/shared/src/enterpriseCatalog.ts';

// Mirrors the persisted shape in apps/web/src/store/navigationStore.ts.
function navigationStorage(collapsed) {
  return {
    collapsed,
    expanded: {},
    layout: 'standard',
    mobileMode: 'bottom',
    surface: 'solid',
    favorites: [],
    pinned: [],
    recent: [],
  };
}

const STATES = [
  { id: 'light-sidebar-expanded', theme: 'light', sidebar: 'expanded', storage: { theme: 'light', pos_navigation_v1: navigationStorage(false) } },
  { id: 'light-sidebar-collapsed', theme: 'light', sidebar: 'collapsed', storage: { theme: 'light', pos_navigation_v1: navigationStorage(true) } },
  { id: 'dark-sidebar-expanded', theme: 'dark', sidebar: 'expanded', storage: { theme: 'dark', pos_navigation_v1: navigationStorage(false) } },
  { id: 'dark-sidebar-collapsed', theme: 'dark', sidebar: 'collapsed', storage: { theme: 'dark', pos_navigation_v1: navigationStorage(true) } },
];

const args = process.argv.slice(2);
const option = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
const shouldExecute = args.includes('--execute');
const outFile = option('out');
const screenshotDir = option('screenshots');
const widthFilter = option('widths')?.split(',').map(Number).filter(Number.isFinite);
const routeFilter = option('routes')?.split(',').map((value) => value.trim()).filter(Boolean);
const maxFixtures = Number(option('max-fixtures') ?? 100);

function readText(relative) {
  const file = path.join(ROOT, relative);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

function kebab(key) {
  return key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

function parseCatalog() {
  const source = readText(CATALOG_PATH);
  const start = source.indexOf('export const ENTERPRISE_NAV_ITEMS');
  const end = source.indexOf('export const ENTERPRISE_NAV_KEYS', start);
  if (start < 0 || end < 0) return [];
  const block = source.slice(start, end);
  const items = [];
  for (const match of block.matchAll(/define\(\s*"([^"]+)"\s*,\s*"([^"]*)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"([\s\S]*?)\)\s*,/g)) {
    const [, key, label, section, surface, rest] = match;
    const declared = /route:\s*"([^"]*)"/.exec(rest)?.[1] ?? null;
    const route = declared ?? (surface === 'action' ? '' : `/enterprise/${kebab(key)}`);
    if (surface === 'action' || !route) continue;
    items.push({ key, label, section, surface, route });
  }
  return items;
}

const catalogItems = parseCatalog();
const routeMap = new Map();
for (const item of catalogItems) {
  if (!routeMap.has(item.route)) {
    routeMap.set(item.route, {
      route: item.route,
      baseRoute: item.route.split('#')[0] || '/',
      hash: item.route.includes('#') ? item.route.slice(item.route.indexOf('#')) : null,
      keys: [],
      sections: [],
      surfaces: [],
      isNew: false,
    });
  }
  const entry = routeMap.get(item.route);
  entry.keys.push(item.key);
  if (!entry.sections.includes(item.section)) entry.sections.push(item.section);
  if (!entry.surfaces.includes(item.surface)) entry.surfaces.push(item.surface);
  if (item.surface !== 'existing') entry.isNew = true;
}
const routes = [...routeMap.values()].sort((a, b) => a.route.localeCompare(b.route));

const fixtures = [];
for (const route of routes) {
  for (const state of STATES) {
    fixtures.push({
      id: `${route.keys[0]}@${state.id}`,
      keys: route.keys,
      route: route.route,
      baseRoute: route.baseRoute,
      isNewEnterpriseRoute: route.isNew,
      theme: state.theme,
      sidebar: state.sidebar,
      locales: LOCALES,
      widths: WIDTHS,
      urlTemplate: '/{locale}' + route.route,
      localStorage: {
        theme: state.storage.theme,
        pos_navigation_v1: JSON.stringify(state.storage.pos_navigation_v1),
      },
    });
  }
}

const manifest = {
  schema: 'skyview.enterprise.responsive-manifest/v1',
  source: CATALOG_PATH,
  catalogItemCount: catalogItems.length,
  widths: WIDTHS,
  locales: LOCALES,
  states: STATES.map(({ id, theme, sidebar }) => ({ id, theme, sidebar })),
  storageKeys: ['theme', 'pos_navigation_v1'],
  routes,
  fixtures,
  counts: {
    catalogItems: catalogItems.length,
    uniqueRoutes: routes.length,
    newEnterpriseRoutes: routes.filter((route) => route.isNew).length,
    fixtures: fixtures.length,
    viewportFixtures: fixtures.length * LOCALES.length * WIDTHS.length,
  },
  execution: {
    executed: false,
    status: 'PENDING_EXECUTION',
    visualPass: null,
    note: 'Generated without launching a browser. No visual or mechanical result is asserted.',
  },
};

function redact(value) {
  return String(value)
    .replace(/(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s"'`]+/gi, '[URL_REDACTED]')
    .replace(/file:[^\s"'`]+/gi, '[FILE_URL_REDACTED]');
}

async function executeFixtures() {
  const base = process.env.BASE_URL;
  if (!base) {
    manifest.execution = {
      executed: false,
      status: 'NOT_EXECUTED',
      visualPass: null,
      reason: 'BASE_URL is not set',
    };
    return;
  }
  let chromium;
  try {
    ({ chromium } = await import('@playwright/test'));
  } catch (error) {
    manifest.execution = {
      executed: false,
      status: 'NOT_EXECUTED',
      visualPass: null,
      reason: `@playwright/test unavailable: ${redact(error?.message ?? error)}`,
    };
    return;
  }

  const selectedWidths = widthFilter?.length ? WIDTHS.filter((width) => widthFilter.includes(width)) : [390, 768, 1440];
  const selectedRoutes = routeFilter?.length
    ? fixtures.filter((fixture) => routeFilter.some((filter) => fixture.route.includes(filter)))
    : fixtures.filter((fixture) => fixture.isNewEnterpriseRoute);
  const selected = [];
  for (const fixture of selectedRoutes) {
    for (const width of selectedWidths) {
      selected.push({ fixture, width });
      if (selected.length >= maxFixtures) break;
    }
    if (selected.length >= maxFixtures) break;
  }

  const executedAt = new Date().toISOString();
  if (screenshotDir) await mkdir(path.resolve(ROOT, screenshotDir), { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  const email = process.env.QA_EMAIL ?? 'admin@pos.com';
  const password = process.env.QA_PASSWORD ?? 'password123';

  try {
    for (const { fixture, width } of selected) {
      const context = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 } });
      await context.addInitScript((storage) => {
        for (const [key, value] of Object.entries(storage)) window.localStorage.setItem(key, value);
      }, fixture.localStorage);
      const page = await context.newPage();
      const consoleErrors = [];
      const failedRequests = [];
      page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(redact(message.text())); });
      page.on('pageerror', (error) => consoleErrors.push(redact(error?.message ?? error)));
      page.on('requestfailed', (request) => failedRequests.push(`${request.method()} ${redact(request.url())}`));
      page.on('response', (response) => {
        if (response.status() >= 400) failedRequests.push(`${response.status()} ${redact(response.url())}`);
      });

      const result = {
        fixtureId: fixture.id,
        route: fixture.route,
        width,
        theme: fixture.theme,
        sidebar: fixture.sidebar,
        locale: 'en',
        error: null,
      };
      try {
        await page.goto(`${base}/en/login`, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.locator('input[name="identifier"]').first().fill(email);
        await page.locator('input[name="password"]').fill(password);
        await page.getByRole('button', { name: 'Sign in' }).click();
        await page.waitForURL(/\/(en)?\/?$/, { timeout: 30000 });
        await page.goto(`${base}/en${fixture.route}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          title: document.title,
          resolvedTheme: document.documentElement.dataset.theme ?? null,
        }));
        Object.assign(result, {
          finalUrl: redact(page.url()),
          ...metrics,
          horizontalOverflow: metrics.scrollWidth - metrics.innerWidth,
          consoleErrors,
          failedRequests,
          mechanicalPass: metrics.scrollWidth - metrics.innerWidth <= 1
            && consoleErrors.length === 0
            && failedRequests.length === 0
            && !page.url().includes('/login'),
        });
        if (screenshotDir) {
          const file = path.resolve(ROOT, screenshotDir, `${fixture.keys[0]}-${fixture.theme}-${fixture.sidebar}-${width}.png`);
          await page.screenshot({ path: file, fullPage: false });
          result.screenshot = path.relative(ROOT, file);
        }
      } catch (error) {
        result.error = redact(error?.message ?? error);
      }
      results.push(result);
      await context.close();
    }
  } finally {
    await browser.close();
  }

  manifest.execution = {
    executed: true,
    executedAt,
    baseUrlConfigured: true,
    status: 'EXECUTED_NEEDS_HUMAN_REVIEW',
    visualPass: null,
    note: 'Mechanical metrics only. Screenshots require human visual review; no visual pass is asserted.',
    requested: selected.length,
    completed: results.length,
    mechanicalPassCount: results.filter((result) => result.mechanicalPass === true).length,
    mechanicalFailCount: results.filter((result) => result.mechanicalPass === false || result.error).length,
    results,
  };
}

if (shouldExecute) await executeFixtures();

const serialized = `${JSON.stringify(manifest, null, 2)}\n`;
if (outFile) await writeFile(path.resolve(ROOT, outFile), serialized, 'utf8');
process.stdout.write(serialized);
