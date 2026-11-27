// Phase 2 coverage contract. Runs with the Node built-in test runner:
//   node tests/enterprise-coverage.test.mjs
//   node --test tests/enterprise-coverage.test.mjs
// It reads source as text on purpose: the catalog and permission graphs are the
// frozen contract, and this test must not import application runtime code.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = {
  catalog: 'packages/shared/src/enterpriseCatalog.ts',
  sharedPermissions: 'packages/shared/src/permissions.ts',
  backendPermissions: '../backend/src/nest/common/permissions.ts',
  en: 'packages/shared/src/locales/en.json',
  ta: 'packages/shared/src/locales/ta.json',
  webAppRoot: '../pos-web/src/app/[locale]/(app)',
  enterpriseDir: '../backend/src/nest/enterprise',
};

// The catalog intentionally reuses a handful of routes for several labelled
// surfaces. These are the only permitted duplicates; anything else is a bug.
const ALLOWED_REPEATED_HASH_ROUTES = new Set([
  '/inventory#batches',
  '/automation#approvals',
  '/automation#execution-history',
  '/integrations#messaging',
]);
const ALLOWED_REPEATED_NON_HASH_ROUTES = new Set([
  '/business-settings',
]);

// QA baseline for the shared enterprise workspace chrome. The locale owner
// must provide these under `enterprise.common` in both en.json and ta.json.
const REQUIRED_ENTERPRISE_COMMON_KEYS = [
  'title', 'search', 'filter', 'add', 'edit', 'delete', 'save', 'cancel',
  'view', 'status', 'branch', 'empty', 'loading', 'restore', 'noPermission',
];

const EXPECTED_SURFACE_COUNTS = {
  existing: 68,
  action: 1,
  resource: 39,
  report: 46,
  system: 10,
};

function absolute(relative) {
  return path.join(ROOT, relative);
}

function readText(relative) {
  const file = absolute(relative);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}

function readJson(relative) {
  const text = readText(relative);
  if (text === null) return null;
  return JSON.parse(text);
}

function exists(relative) {
  return fs.existsSync(absolute(relative));
}

function kebab(key) {
  return key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

/** Split a call's arguments without being fooled by commas in objects/arrays. */
function splitCallArguments(source, openIndex) {
  const args = [];
  let start = openIndex + 1;
  let parens = 0;
  let braces = 0;
  let brackets = 0;
  let quote = null;
  let escaped = false;

  for (let i = openIndex; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '(') parens += 1;
    else if (ch === '{') braces += 1;
    else if (ch === '[') brackets += 1;
    else if (ch === ')') {
      parens -= 1;
      if (parens === 0) {
        args.push(source.slice(start, i).trim());
        return args;
      }
    } else if (ch === '}') braces -= 1;
    else if (ch === ']') brackets -= 1;
    else if (ch === ',' && parens === 1 && braces === 0 && brackets === 0) {
      args.push(source.slice(start, i).trim());
      start = i + 1;
    }
  }
  throw new Error('Unterminated call in catalog source');
}

function stringArgument(argument) {
  const match = /^(["'])([\s\S]*)\1$/.exec((argument ?? '').trim());
  if (!match) return null;
  return match[2].replace(/\\(["'\\])/g, '$1');
}

function parseSections(source) {
  const start = source.indexOf('export const ENTERPRISE_SECTIONS');
  const end = source.indexOf('] as const', start);
  assert.ok(start >= 0 && end > start, 'ENTERPRISE_SECTIONS declaration not found');
  const block = source.slice(start, end);
  const sections = [...block.matchAll(/\{\s*id:\s*"([^"]+)",\s*label:\s*"([^"]+)",\s*labelKey:\s*"([^"]+)"\s*\}/g)]
    .map((match) => ({ id: match[1], label: match[2], labelKey: match[3] }));
  return sections;
}

function parseCatalogItems(source) {
  const start = source.indexOf('export const ENTERPRISE_NAV_ITEMS');
  const end = source.indexOf('export const ENTERPRISE_NAV_KEYS', start);
  assert.ok(start >= 0 && end > start, 'ENTERPRISE_NAV_ITEMS declaration not found');
  const block = source.slice(start, end);
  const items = [];
  const definePattern = /\bdefine\s*\(/g;
  let match;

  while ((match = definePattern.exec(block)) !== null) {
    const args = splitCallArguments(block, match.index + match[0].length - 1);
    const key = stringArgument(args[0]);
    const label = stringArgument(args[1]);
    const section = stringArgument(args[2]);
    const surface = stringArgument(args[3]);
    const permission = stringArgument(args[4]);
    if (!key || !label || !section || !surface) continue;
    const options = args.slice(5).join(',');
    const declaredRoute = /route:\s*"([^"]*)"/.exec(options)?.[1] ?? null;
    const derivedRoute = surface === 'action'
      ? ''
      : `/enterprise/${kebab(key)}`;
    items.push({
      key,
      label,
      section,
      surface,
      permission: permission ?? '',
      route: declaredRoute ?? derivedRoute,
    });
  }
  return items;
}

function parseInternalResourceKeys(source) {
  const start = source.indexOf('export const INTERNAL_ENTERPRISE_RESOURCE_KEYS');
  const end = source.indexOf('] as const', start);
  if (start < 0 || end < 0) return [];
  return [...source.slice(start, end).matchAll(/"([^"]+)"/g)].map((match) => match[1]);
}

function quotedLiterals(source) {
  const values = new Set();
  const pattern = /(["'`])([^"'`\n]+)\1/g;
  let match;
  while ((match = pattern.exec(source)) !== null) values.add(match[2]);
  return values;
}

function lookup(object, dottedKey) {
  if (!object || typeof object !== 'object') return undefined;
  return dottedKey.split('.').reduce((value, part) => (
    value && typeof value === 'object' ? value[part] : undefined
  ), object);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function webPageForRoute(route) {
  const base = route.split('#')[0] || '/';
  const suffix = base === '/' ? '' : base.replace(/\/$/, '');
  return `${FILES.webAppRoot}${suffix}/page.tsx`;
}

function expectedPagePaths(item) {
  if (item.surface === 'action') return { paths: [], note: 'action surface has no page' };
  const base = item.route.split('#')[0] || '/';
  if (item.surface === 'existing') {
    return { paths: [webPageForRoute(base)], note: 'existing route reused' };
  }
  const canonical = `/enterprise/${kebab(item.key)}`;
  if (base !== canonical) {
    return {
      paths: [],
      note: `non-existing surface must use ${canonical}, found ${base}`,
    };
  }
  return {
    paths: [
      `${FILES.webAppRoot}/enterprise/${kebab(item.key)}/page.tsx`,
      `${FILES.webAppRoot}/enterprise/[key]/page.tsx`,
    ],
    note: 'new enterprise page (static per key or shared dynamic route)',
  };
}

function walkFiles(relativeDir) {
  const dir = absolute(relativeDir);
  if (!fs.existsSync(dir)) return [];
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const relative = `${relativeDir}/${entry.name}`;
    if (entry.isDirectory()) found.push(...walkFiles(relative));
    else if (entry.isFile()) found.push(relative);
  }
  return found;
}

function findFirst(candidates) {
  return candidates.find((candidate) => exists(candidate)) ?? null;
}

function findBackendModuleFile(kind) {
  const dir = FILES.enterpriseDir;
  const alternatives = {
    controller: ['enterprise.controller.ts', 'enterprise-resources.controller.ts', 'resources.controller.ts'],
    service: ['enterprise.service.ts', 'enterprise-resources.service.ts', 'resources.service.ts'],
    registry: ['enterprise.registry.ts', 'enterprise-registry.ts', 'registry.ts', 'enterprise.catalog.ts', 'enterprise.keys.ts'],
    module: ['enterprise.module.ts', 'enterprise-resources.module.ts', 'resources.module.ts'],
  }[kind];
  return findFirst(alternatives.map((name) => `${dir}/${name}`))
    ?? walkFiles(dir).find((file) => file.toLowerCase().endsWith(`.${kind}.ts`))
    ?? null;
}

/** Extract the mirrored key set from the backend registry declaration. */
function extractRegistryKeys(source) {
  const stopWords = new Set([
    'key', 'keys', 'value', 'values', 'name', 'label', 'description', 'route',
    'permission', 'permissions', 'surface', 'section', 'sections', 'fields',
    'columns', 'workflow', 'reportKind', 'supportsRestore', 'supportsDateRange',
    'resource', 'report', 'system', 'action', 'existing', 'id', 'type',
    'required', 'options', 'source', 'active', 'enabled', 'branchId',
    'createdAt', 'updatedAt', 'deletedAt', 'metric', 'comparison', 'status',
    'overview', 'serviceOperations', 'kitchenOperations', 'inventoryProcurement',
    'financeAccounting', 'customerMarketing', 'workforce', 'multiBranch',
    'reportsBi', 'auditGovernance', 'automationWorkflows',
    'integrationsConnectivity', 'systemAdministration',
  ]);
  let block = source;
  const declaration = /export\s+const\s+([A-Za-z0-9_]+)\s*[:=]/g;
  let match;
  while ((match = declaration.exec(source)) !== null) {
    if (!/ENTERPRISE|REGISTRY|KEY|DESCRIPTOR/i.test(match[1])) continue;
    const equals = source.indexOf('=', match.index);
    if (equals < 0) continue;
    const brace = source.indexOf('{', equals);
    const bracket = source.indexOf('[', equals);
    const open = bracket >= 0 && (brace < 0 || bracket < brace) ? bracket : brace;
    if (open < 0) continue;
    block = source.slice(open, matchingBracket(source, open) + 1);
    break;
  }

  // Primary shape: an array of descriptors with an explicit `"key": "..."`.
  const explicitKeys = [...block.matchAll(/["']?key["']?\s*:\s*["']([^"']+)["']/g)]
    .map((hit) => hit[1]);
  if (explicitKeys.length > 0) {
    return [...new Set(explicitKeys)].sort();
  }

  // Fallback shape: a plain array/set of quoted key strings.
  const candidates = new Set();
  collectIdentifierCandidates(block, candidates);
  return [...candidates].filter((candidate) => (
    /^[a-z][A-Za-z0-9]*$/.test(candidate) && !stopWords.has(candidate)
  )).sort();
}

function matchingBracket(source, openIndex) {
  const opening = source[openIndex];
  const closing = opening === '{' ? '}' : opening === '[' ? ']' : ')';
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let i = openIndex; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === opening) depth += 1;
    else if (ch === closing) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return source.length - 1;
}

function collectIdentifierCandidates(text, target) {
  for (const literal of quotedLiterals(text)) target.add(literal);
  for (const match of text.matchAll(/^\s{2,}([A-Za-z][A-Za-z0-9]*)\s*:/gm)) target.add(match[1]);
  for (const match of text.matchAll(/(?:^\s*|\{|,)([A-Za-z][A-Za-z0-9]*)\s*:/gm)) target.add(match[1]);
}

const catalogSource = readText(FILES.catalog);
const sections = catalogSource ? parseSections(catalogSource) : [];
const items = catalogSource ? parseCatalogItems(catalogSource) : [];

test('catalog has 164 entries across 13 uniquely ordered sections', () => {
  assert.ok(catalogSource, `missing ${FILES.catalog}`);
  assert.equal(items.length, 164, 'ENTERPRISE_NAV_ITEMS entry count');
  assert.equal(sections.length, 13, 'ENTERPRISE_SECTIONS count');
  assert.equal(new Set(sections.map((s) => s.id)).size, 13, 'section ids are unique');

  const firstSeen = [];
  for (const item of items) {
    if (!firstSeen.includes(item.section)) firstSeen.push(item.section);
  }
  const declaredSectionIds = sections.map((s) => s.id);
  assert.ok(
    firstSeen.every((id) => declaredSectionIds.includes(id)),
    `unknown sections in catalog: ${firstSeen.filter((id) => !declaredSectionIds.includes(id)).join(', ')}`,
  );
  assert.deepEqual(firstSeen, declaredSectionIds, 'first appearance order must match ENTERPRISE_SECTIONS');
});

test('surface counts match the frozen 68/1/39/46/10 contract', () => {
  const counts = {};
  for (const item of items) counts[item.surface] = (counts[item.surface] ?? 0) + 1;
  assert.deepEqual(counts, EXPECTED_SURFACE_COUNTS);
});

test('nav keys are unique and routes are unique except the explicit allowlist', () => {
  const duplicateKeys = [...items.reduce((counts, item) => counts.set(item.key, (counts.get(item.key) ?? 0) + 1), new Map())]
    .filter(([, count]) => count > 1)
    .map(([key]) => key);
  assert.deepEqual(duplicateKeys, [], 'duplicate nav keys');

  const routes = new Map();
  for (const item of items) {
    if (item.surface === 'action') {
      assert.equal(item.route, '', `action ${item.key} must have an empty route`);
      continue;
    }
    assert.match(item.route, /^\//, `${item.key} must declare an absolute route`);
    if (!routes.has(item.route)) routes.set(item.route, []);
    routes.get(item.route).push(item.key);
  }
  const duplicates = [...routes].filter(([, keys]) => keys.length > 1);
  const unexpected = duplicates.filter(([route]) => (
    !ALLOWED_REPEATED_HASH_ROUTES.has(route) && !ALLOWED_REPEATED_NON_HASH_ROUTES.has(route)
  ));
  assert.deepEqual(unexpected, [], 'unexpected duplicated routes');
  for (const [route] of duplicates) {
    const isHash = route.includes('#');
    assert.ok(
      isHash ? ALLOWED_REPEATED_HASH_ROUTES.has(route) : ALLOWED_REPEATED_NON_HASH_ROUTES.has(route),
      `duplicated route ${route} is not in the matching allowlist`,
    );
  }
});

test('every permission is registered in shared and backend permission graphs', () => {
  const sharedPath = readText(FILES.sharedPermissions);
  const backendPath = readText(FILES.backendPermissions);
  assert.ok(sharedPath, `missing ${FILES.sharedPermissions}`);
  assert.ok(backendPath, `missing ${FILES.backendPermissions}`);
  const shared = quotedLiterals(sharedPath);
  const backend = quotedLiterals(backendPath);
  // `superadmin` is a reserved role sentinel in the catalog, not a Permission
  // row or PERMISSIONS key. It is the only exemption.
  const uniquePermissions = [...new Set(
    items.map((item) => item.permission).filter((permission) => permission && permission !== 'superadmin'),
  )].sort();
  const missingShared = uniquePermissions.filter((permission) => !shared.has(permission));
  const missingBackend = uniquePermissions.filter((permission) => !backend.has(permission));
  assert.deepEqual(missingShared, [], 'permissions missing from packages/shared/src/permissions.ts');
  assert.deepEqual(missingBackend, [], 'permissions missing from backend/src/nest/common/permissions.ts');
});

test('nav labels, group labels and enterprise.common keys exist in en and ta', () => {
  const locales = { en: readJson(FILES.en), ta: readJson(FILES.ta) };
  for (const [locale, data] of Object.entries(locales)) {
    assert.ok(data, `missing or invalid ${FILES[locale]}`);
  }
  const missing = [];
  for (const item of items) {
    for (const [locale, data] of Object.entries(locales)) {
      if (!isNonEmptyString(lookup(data, `nav.${item.key}`))) {
        missing.push(`${locale}: nav.${item.key} (${item.key})`);
      }
    }
  }
  for (const section of sections) {
    for (const [locale, data] of Object.entries(locales)) {
      if (!isNonEmptyString(lookup(data, section.labelKey))) {
        missing.push(`${locale}: ${section.labelKey} (${section.id})`);
      }
    }
  }
  for (const key of REQUIRED_ENTERPRISE_COMMON_KEYS) {
    for (const [locale, data] of Object.entries(locales)) {
      if (!isNonEmptyString(lookup(data, `enterprise.common.${key}`))) {
        missing.push(`${locale}: enterprise.common.${key}`);
      }
    }
  }
  assert.deepEqual(missing, [], 'missing or empty locale strings');
});

test('every catalog surface resolves to a real web page file', () => {
  const missing = [];
  for (const item of items) {
    if (item.surface === 'action') continue;
    const { paths, note } = expectedPagePaths(item);
    if (paths.length === 0) {
      missing.push(`${item.key}: ${note}`);
      continue;
    }
    if (!paths.some(exists)) missing.push(`${item.key}: ${paths.join(' OR ')} (${note})`);
    if (item.route.includes('#')) {
      const basePage = webPageForRoute(item.route);
      if (!exists(basePage)) missing.push(`${item.key}: hash base page ${basePage}`);
    }
  }
  assert.deepEqual(missing, [], 'missing page files');
});

test('backend enterprise module files exist', () => {
  const missing = [];
  for (const kind of ['controller', 'service', 'registry', 'module']) {
    if (!findBackendModuleFile(kind)) missing.push(`${kind} under ${FILES.enterpriseDir}`);
  }
  assert.deepEqual(missing, [], 'missing backend enterprise module files');
});

test('shared catalog keys and backend registry keys match exactly', () => {
  const registryFile = findBackendModuleFile('registry');
  assert.ok(registryFile, `missing backend registry under ${FILES.enterpriseDir}`);
  const registryKeys = extractRegistryKeys(readText(registryFile) ?? '');
  // The shared catalog also exports documented non-navigable resource keys
  // (themeProfiles); the backend registry mirrors those as well.
  const catalogKeys = [...items.map((item) => item.key), ...parseInternalResourceKeys(catalogSource ?? '')].sort();
  const missingInRegistry = catalogKeys.filter((key) => !registryKeys.includes(key));
  const extraInRegistry = registryKeys.filter((key) => !catalogKeys.includes(key));
  assert.deepEqual(
    { missingInRegistry, extraInRegistry },
    { missingInRegistry: [], extraInRegistry: [] },
    `registry parity against ${registryFile}`,
  );
});
