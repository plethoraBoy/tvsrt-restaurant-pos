// READ-ONLY data integrity audit. Prints a single JSON document to stdout.
//   node tests/data-integrity-audit.mjs
// Database selection matches backend/src/config/runtime.ts: POSTGRES_URL is used
// when DATABASE_PROVIDER is postgresql|postgres, otherwise DATABASE_URL.
// No writes, migrations, seeds or fixes are performed. No credentials are printed.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

function loadEnvFile(relative) {
  const file = path.join(ROOT, relative);
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const equals = trimmed.indexOf('=');
    if (equals < 1) continue;
    const key = trimmed.slice(0, equals).trim();
    if (key in process.env) continue;
    let value = trimmed.slice(equals + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}
loadEnvFile('../backend/.env');
loadEnvFile('.env');

function resolveDatabaseUrl(env = process.env) {
  const provider = (env.DATABASE_PROVIDER ?? '').trim().toLowerCase();
  const postgresUrl = env.POSTGRES_URL?.trim();
  if ((provider === 'postgresql' || provider === 'postgres') && postgresUrl) {
    return { url: postgresUrl, source: 'POSTGRES_URL' };
  }
  if (env.DATABASE_URL?.trim()) return { url: env.DATABASE_URL.trim(), source: 'DATABASE_URL' };
  return { url: undefined, source: 'none' };
}

function redact(value) {
  return String(value)
    .replace(/(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s"'`]+/gi, '[URL_REDACTED]')
    .replace(/file:[^\s"'`]+/gi, '[FILE_URL_REDACTED]');
}

function loadPrismaClient() {
  for (const relative of ['../backend/node_modules/@prisma/client', 'node_modules/@prisma/client']) {
    try {
      return { client: require(path.join(ROOT, relative)), source: relative };
    } catch {
      // Try the next resolution path.
    }
  }
  try {
    return { client: require('@prisma/client'), source: '@prisma/client' };
  } catch {
    return { client: null, source: 'unavailable' };
  }
}

function readText(relative) {
  const file = path.join(ROOT, relative);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

function quotedLiterals(source) {
  const values = new Set();
  const pattern = /(["'`])([^"'`\n]+)\1/g;
  let match;
  while ((match = pattern.exec(source)) !== null) values.add(match[2]);
  return values;
}

function catalogKeys() {
  const source = readText('packages/shared/src/enterpriseCatalog.ts');
  const start = source.indexOf('export const ENTERPRISE_NAV_ITEMS');
  const end = source.indexOf('export const ENTERPRISE_NAV_KEYS', start);
  if (start < 0 || end < 0) return [];
  // Include internal, non-navigable resource descriptors (for example
  // themeProfiles); they are valid EnterpriseRecord keys even though they are
  // intentionally absent from the visible navigation catalog.
  const internalStart = source.indexOf('export const INTERNAL_ENTERPRISE_RESOURCE_DESCRIPTORS');
  const internalEnd = source.indexOf('] as const;', internalStart);
  const blocks = [source.slice(start, end)];
  if (internalStart >= 0 && internalEnd > internalStart) {
    blocks.push(source.slice(internalStart, internalEnd));
  }
  return [...new Set(blocks.flatMap((block) =>
    [...block.matchAll(/\bdefine\(\s*"([^"]+)"/g)].map((match) => match[1]),
  ))];
}

function legacyPermissionKeys() {
  const source = readText('../backend/src/nest/common/permissions.ts');
  const start = source.indexOf('export const LEGACY_PERMISSION_MAP');
  if (start < 0) return [];
  const end = source.indexOf('\n};', start);
  const block = source.slice(start, end < 0 ? undefined : end);
  return [...block.matchAll(/^\s{2}([A-Za-z0-9_.]+):\s*"/gm)].map((match) => match[1]);
}

const ACTOR_REQUIRED_ACTIONS = [
  'CREATE', 'UPDATE', 'DELETE', 'ARCHIVE', 'RESTORE', 'APPROVE', 'REJECT',
  'REFUND', 'PAYMENT', 'ADJUST', 'LOGIN', 'LOGOUT',
];

// Failed/blocked authentication is recorded before any session exists. The
// attempted identifier lives in `details`; requiring a userId would create
// false positives and would imply a successfully authenticated actor.
const UNAUTHENTICATED_ACTIONS = [
  'LOGIN_FAILED', 'LOGIN_BLOCKED', 'LOGIN_INVALID', 'LOGIN_DENIED',
  'PASSWORD_RESET_REQUEST',
];

const database = resolveDatabaseUrl();
const loaded = loadPrismaClient();
const checks = [];
const fatalErrors = [];
const catalog = catalogKeys();

let PrismaClient = null;
let Prisma = null;
let prisma = null;
let models = new Map();

if (loaded.client) {
  PrismaClient = loaded.client.PrismaClient;
  Prisma = loaded.client.Prisma;
}

if (!PrismaClient || !Prisma) {
  fatalErrors.push(`Prisma client unavailable (tried ${loaded.source}); run yarn prisma:generate`);
} else if (!database.url) {
  fatalErrors.push('DATABASE_URL/POSTGRES_URL is not configured; no audit was executed');
} else {
  models = new Map(Prisma.dmmf.datamodel.models.map((model) => [model.name, model]));
  try {
    prisma = new PrismaClient({ datasourceUrl: database.url });
  } catch (error) {
    fatalErrors.push(redact(error?.message ?? error));
  }
}

function modelInfo(name) {
  return models.get(name) ?? null;
}

function fieldInfo(modelName, fieldName) {
  return modelInfo(modelName)?.fields.find((field) => field.name === fieldName) ?? null;
}

function missingPrerequisites(requirements) {
  const absent = [];
  for (const model of requirements.models ?? []) {
    if (!modelInfo(model)) absent.push(`model ${model}`);
  }
  for (const [model, field] of requirements.fields ?? []) {
    if (!fieldInfo(model, field)) absent.push(`field ${model}.${field}`);
  }
  return absent;
}

async function runCheck(id, requirements, fn) {
  const absent = missingPrerequisites(requirements);
  if (absent.length) {
    checks.push({
      id,
      status: 'UNAVAILABLE',
      count: null,
      sampleIds: [],
      detail: `schema does not expose ${absent.join(', ')}`,
    });
    return;
  }
  try {
    const result = await fn();
    const count = Number(result.count ?? 0);
    checks.push({
      id,
      status: count > 0 ? 'ISSUES' : 'OK',
      count,
      sampleIds: [...new Set(result.sampleIds ?? [])].map(String).sort().slice(0, 10),
      detail: result.detail ?? '',
      ...(result.extra ? { extra: result.extra } : {}),
    });
  } catch (error) {
    checks.push({ id, status: 'ERROR', count: null, sampleIds: [], detail: redact(error?.message ?? error) });
  }
}

async function findAll(model, select) {
  const rows = [];
  const pageSize = 1000;
  let skip = 0;
  const orderBy = fieldInfo(model, 'id') ? { id: 'asc' } : undefined;
  while (true) {
    const batch = await prisma[model].findMany({
      select,
      take: pageSize,
      skip,
      ...(orderBy ? { orderBy } : {}),
    });
    rows.push(...batch);
    if (batch.length < pageSize) break;
    skip += pageSize;
  }
  return rows;
}

const idSets = new Map();
async function idsOf(model) {
  if (!idSets.has(model)) {
    const rows = await findAll(model, { id: true });
    idSets.set(model, new Set(rows.map((row) => row.id)));
  }
  return idSets.get(model);
}

function isBlank(value) {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

function decimalNumber(value) {
  if (value === null || value === undefined) return NaN;
  if (typeof value === 'object' && typeof value.toNumber === 'function') return value.toNumber();
  const number = Number(value);
  return Number.isFinite(number) ? number : NaN;
}

function requiredForeignKeys(model) {
  return (modelInfo(model)?.fields ?? [])
    .filter((field) => field.relationName && field.isRequired && !field.isList && field.name.endsWith('Id'))
    .map((field) => field.name);
}

function groupCounts(values) {
  const groups = new Map();
  for (const value of values) groups.set(value, (groups.get(value) ?? 0) + 1);
  return [...groups].filter(([, count]) => count > 1).sort(([a], [b]) => a.localeCompare(b));
}

if (prisma) {
  await runCheck('orders.missingReferences', {
    models: ['Order', 'Branch', 'Customer', 'User'],
    fields: [['Order', 'id'], ['Order', 'branchId'], ['Order', 'createdById'], ['Order', 'customerId']],
  }, async () => {
    const orders = await findAll('Order', { id: true, branchId: true, createdById: true, customerId: true });
    const [branches, customers, users] = await Promise.all([idsOf('Branch'), idsOf('Customer'), idsOf('User')]);
    const required = requiredForeignKeys('Order');
    const missingRequired = orders.filter((order) => required.some((field) => isBlank(order[field]))).map((order) => order.id);
    const danglingBranch = orders.filter((order) => !isBlank(order.branchId) && !branches.has(order.branchId)).map((order) => order.id);
    const danglingCustomer = orders.filter((order) => !isBlank(order.customerId) && !customers.has(order.customerId)).map((order) => order.id);
    const danglingCreator = orders.filter((order) => !isBlank(order.createdById) && !users.has(order.createdById)).map((order) => order.id);
    return {
      count: missingRequired.length + danglingBranch.length + danglingCustomer.length + danglingCreator.length,
      sampleIds: [...missingRequired, ...danglingBranch, ...danglingCustomer, ...danglingCreator],
      extra: {
        missingRequiredRelation: missingRequired.length,
        danglingBranch: danglingBranch.length,
        danglingCustomer: danglingCustomer.length,
        danglingCreatedBy: danglingCreator.length,
        note: 'Branch is required; customer and createdBy are nullable in the schema and are reported as dangling only.',
      },
    };
  });

  await runCheck('orderItems.missingReferences', {
    models: ['OrderItem', 'Order', 'MenuItem'],
    fields: [['OrderItem', 'id'], ['OrderItem', 'orderId'], ['OrderItem', 'menuItemId']],
  }, async () => {
    const items = await findAll('OrderItem', { id: true, orderId: true, menuItemId: true });
    const [orders, menuItems] = await Promise.all([idsOf('Order'), idsOf('MenuItem')]);
    const missingOrder = items.filter((item) => isBlank(item.orderId) || !orders.has(item.orderId)).map((item) => item.id);
    const missingMenuItem = items.filter((item) => isBlank(item.menuItemId) || !menuItems.has(item.menuItemId)).map((item) => item.id);
    return {
      count: missingOrder.length + missingMenuItem.length,
      sampleIds: [...missingOrder, ...missingMenuItem],
      extra: { missingOrder: missingOrder.length, missingMenuItem: missingMenuItem.length },
    };
  });

  await runCheck('payments.referencesAndOverpayment', {
    models: ['Payment', 'Order'],
    fields: [['Payment', 'id'], ['Payment', 'orderId'], ['Payment', 'amount'], ['Order', 'id'], ['Order', 'total']],
  }, async () => {
    const payments = await findAll('Payment', { id: true, orderId: true, amount: true });
    const orders = await findAll('Order', { id: true, total: true });
    const orderIds = new Set(orders.map((order) => order.id));
    const totals = new Map(orders.map((order) => [order.id, decimalNumber(order.total)]));
    const missingOrder = payments.filter((payment) => isBlank(payment.orderId) || !orderIds.has(payment.orderId)).map((payment) => payment.id);
    const exceeding = payments.filter((payment) => {
      const amount = decimalNumber(payment.amount);
      const total = totals.get(payment.orderId);
      return !isBlank(payment.orderId) && Number.isFinite(amount) && Number.isFinite(total) && amount > total;
    }).map((payment) => payment.id);
    return {
      count: missingOrder.length + exceeding.length,
      sampleIds: [...missingOrder, ...exceeding],
      extra: { missingOrder: missingOrder.length, amountExceedsOrderTotal: exceeding.length },
    };
  });

  await runCheck('payments.duplicateActiveIdempotencyKeys', {
    models: ['IdempotencyKey'],
    fields: [['IdempotencyKey', 'id'], ['IdempotencyKey', 'key'], ['IdempotencyKey', 'scope'], ['IdempotencyKey', 'status'], ['IdempotencyKey', 'expiresAt']],
  }, async () => {
    const rows = await findAll('IdempotencyKey', { id: true, key: true, scope: true, status: true, expiresAt: true });
    const now = Date.now();
    const inactive = new Set(['REVOKED', 'EXPIRED', 'FAILED', 'CANCELLED']);
    const active = rows.filter((row) => {
      if (isBlank(row.key) || inactive.has(String(row.status ?? '').toUpperCase())) return false;
      if (row.expiresAt === null || row.expiresAt === undefined) return true;
      const expires = new Date(row.expiresAt).getTime();
      return Number.isFinite(expires) ? expires > now : true;
    });
    const grouped = new Map();
    for (const row of active) {
      const normalized = String(row.key).trim().toLowerCase();
      if (!grouped.has(normalized)) grouped.set(normalized, []);
      grouped.get(normalized).push({ id: row.id, scope: row.scope });
    }
    const duplicates = [...grouped]
      .filter(([, entries]) => entries.length > 1)
      .map(([key, entries]) => ({ key, scopes: [...new Set(entries.map((entry) => entry.scope))].sort(), rows: entries.length }));
    return {
      count: duplicates.length,
      sampleIds: duplicates.flatMap((duplicate) => duplicate.key),
      detail: 'active = not expired and not REVOKED/EXPIRED/FAILED/CANCELLED; grouped by case-folded key across scopes',
      extra: { duplicateKeys: duplicates.length, duplicateRows: duplicates.reduce((sum, duplicate) => sum + duplicate.rows, 0) },
    };
  });

  await runCheck('refunds.referencesAndOverpayment', {
    models: ['Refund', 'Order', 'Payment'],
    fields: [['Refund', 'id'], ['Refund', 'orderId'], ['Refund', 'amount'], ['Payment', 'orderId'], ['Payment', 'amount']],
  }, async () => {
    const refunds = await findAll('Refund', { id: true, orderId: true, amount: true });
    const payments = await findAll('Payment', { orderId: true, amount: true });
    const orderIds = await idsOf('Order');
    const totals = new Map();
    for (const payment of payments) {
      const amount = decimalNumber(payment.amount);
      if (!Number.isFinite(amount)) continue;
      totals.set(payment.orderId, (totals.get(payment.orderId) ?? 0) + amount);
    }
    const missingOrder = refunds.filter((refund) => isBlank(refund.orderId) || !orderIds.has(refund.orderId)).map((refund) => refund.id);
    const exceeding = refunds.filter((refund) => {
      const amount = decimalNumber(refund.amount);
      const paid = totals.get(refund.orderId);
      return Number.isFinite(amount) && paid !== undefined && amount > paid;
    }).map((refund) => refund.id);
    return {
      count: missingOrder.length + exceeding.length,
      sampleIds: [...missingOrder, ...exceeding],
      extra: {
        missingOrder: missingOrder.length,
        amountExceedsPaymentTotal: exceeding.length,
        refundOrdersWithoutPayments: refunds.filter((refund) => !totals.has(refund.orderId)).length,
      },
    };
  });

  await runCheck('kitchenTickets.missingOrder', {
    models: ['KitchenTicket', 'Order'],
    fields: [['KitchenTicket', 'id'], ['KitchenTicket', 'orderId']],
  }, async () => {
    const tickets = await findAll('KitchenTicket', { id: true, orderId: true });
    const orders = await idsOf('Order');
    const ids = tickets.filter((ticket) => isBlank(ticket.orderId) || !orders.has(ticket.orderId)).map((ticket) => ticket.id);
    return { count: ids.length, sampleIds: ids };
  });

  await runCheck('inventory.referencesAndNegativeQuantity', {
    models: ['Inventory', 'Ingredient', 'Branch'],
    fields: [['Inventory', 'id'], ['Inventory', 'ingredientId'], ['Inventory', 'branchId'], ['Inventory', 'quantity']],
  }, async () => {
    const rows = await findAll('Inventory', { id: true, ingredientId: true, branchId: true, quantity: true });
    const [ingredients, branches] = await Promise.all([idsOf('Ingredient'), idsOf('Branch')]);
    const missingIngredient = rows.filter((row) => isBlank(row.ingredientId) || !ingredients.has(row.ingredientId)).map((row) => row.id);
    const missingBranch = rows.filter((row) => isBlank(row.branchId) || !branches.has(row.branchId)).map((row) => row.id);
    const negative = rows.filter((row) => {
      const quantity = decimalNumber(row.quantity);
      return Number.isFinite(quantity) && quantity < 0;
    }).map((row) => row.id);
    return {
      count: missingIngredient.length + missingBranch.length + negative.length,
      sampleIds: [...missingIngredient, ...missingBranch, ...negative],
      extra: { missingIngredient: missingIngredient.length, missingBranch: missingBranch.length, negativeQuantity: negative.length },
    };
  });

  await runCheck('ingredientBatches.expiredPositiveAndMissingIngredient', {
    models: ['IngredientBatch', 'Ingredient'],
    fields: [['IngredientBatch', 'id'], ['IngredientBatch', 'ingredientId'], ['IngredientBatch', 'quantity'], ['IngredientBatch', 'expiryDate']],
  }, async () => {
    const rows = await findAll('IngredientBatch', { id: true, ingredientId: true, quantity: true, expiryDate: true });
    const ingredients = await idsOf('Ingredient');
    const now = Date.now();
    const expiredPositive = rows.filter((row) => {
      const quantity = decimalNumber(row.quantity);
      const expiry = new Date(row.expiryDate).getTime();
      return Number.isFinite(quantity) && quantity > 0 && Number.isFinite(expiry) && expiry < now;
    }).map((row) => row.id);
    const missingIngredient = rows.filter((row) => isBlank(row.ingredientId) || !ingredients.has(row.ingredientId)).map((row) => row.id);
    return {
      count: expiredPositive.length + missingIngredient.length,
      sampleIds: [...expiredPositive, ...missingIngredient],
      extra: { expiredButPositive: expiredPositive.length, missingIngredient: missingIngredient.length },
    };
  });

  await runCheck('purchaseOrderItems.missingReferences', {
    models: ['PurchaseOrderItem', 'PurchaseOrder', 'Ingredient'],
    fields: [['PurchaseOrderItem', 'id'], ['PurchaseOrderItem', 'purchaseOrderId'], ['PurchaseOrderItem', 'ingredientId']],
  }, async () => {
    const rows = await findAll('PurchaseOrderItem', { id: true, purchaseOrderId: true, ingredientId: true });
    const [orders, ingredients] = await Promise.all([idsOf('PurchaseOrder'), idsOf('Ingredient')]);
    const missingPo = rows.filter((row) => isBlank(row.purchaseOrderId) || !orders.has(row.purchaseOrderId)).map((row) => row.id);
    const missingIngredient = rows.filter((row) => isBlank(row.ingredientId) || !ingredients.has(row.ingredientId)).map((row) => row.id);
    return {
      count: missingPo.length + missingIngredient.length,
      sampleIds: [...missingPo, ...missingIngredient],
      extra: { missingPurchaseOrder: missingPo.length, missingIngredient: missingIngredient.length },
    };
  });

  await runCheck('stockAdjustments.missingReferences', {
    models: ['StockAdjustment', 'Ingredient', 'Branch'],
    fields: [['StockAdjustment', 'id'], ['StockAdjustment', 'ingredientId'], ['StockAdjustment', 'branchId']],
  }, async () => {
    const rows = await findAll('StockAdjustment', { id: true, ingredientId: true, branchId: true });
    const [ingredients, branches] = await Promise.all([idsOf('Ingredient'), idsOf('Branch')]);
    const missingIngredient = rows.filter((row) => isBlank(row.ingredientId) || !ingredients.has(row.ingredientId)).map((row) => row.id);
    const missingBranch = rows.filter((row) => isBlank(row.branchId) || !branches.has(row.branchId)).map((row) => row.id);
    return {
      count: missingIngredient.length + missingBranch.length,
      sampleIds: [...missingIngredient, ...missingBranch],
      extra: { missingIngredient: missingIngredient.length, missingBranch: missingBranch.length },
    };
  });

  await runCheck('users.missingRoleOrBranchAndDuplicateEmails', {
    models: ['User', 'Role', 'Branch'],
    fields: [['User', 'id'], ['User', 'email'], ['User', 'roleId'], ['User', 'branchId']],
  }, async () => {
    const users = await findAll('User', { id: true, email: true, roleId: true, branchId: true });
    const [roleRows, branches] = await Promise.all([
      findAll('Role', { id: true, name: true }),
      idsOf('Branch'),
    ]);
    const roles = new Set(roleRows.map((role) => role.id));
    const roleNameById = new Map(roleRows.map((role) => [role.id, String(role.name ?? '')]));
    const missingRole = users.filter((user) => isBlank(user.roleId) || !roles.has(user.roleId)).map((user) => user.id);
    const danglingBranch = users
      .filter((user) => !isBlank(user.branchId) && !branches.has(user.branchId))
      .map((user) => user.id);
    const blankBranchUsers = users.filter((user) => isBlank(user.branchId));
    const globalBranchUsers = blankBranchUsers.filter((user) =>
      /super[\s_-]?admin|restaurant[\s_-]?owner/i.test(roleNameById.get(user.roleId) ?? ''),
    );
    const unexpectedBlankBranch = blankBranchUsers
      .filter((user) => !globalBranchUsers.includes(user))
      .map((user) => user.id);
    const normalizedEmails = users.filter((user) => !isBlank(user.email)).map((user) => String(user.email).trim().toLowerCase());
    const duplicateEmails = groupCounts(normalizedEmails);
    return {
      count: missingRole.length + danglingBranch.length + unexpectedBlankBranch.length + duplicateEmails.length,
      sampleIds: [...missingRole, ...danglingBranch, ...unexpectedBlankBranch, ...duplicateEmails.map(([email]) => email)],
      extra: {
        missingRole: missingRole.length,
        danglingBranch: danglingBranch.length,
        blankBranch: blankBranchUsers.length,
        globalBranchByDesign: globalBranchUsers.length,
        unexpectedBlankBranch: unexpectedBlankBranch.length,
        note: 'branchId is nullable; superadmin/owner rows are global by design and reported as informational only.',
        duplicateEmails: duplicateEmails.length,
      },
    };
  });

  await runCheck('roles.permissionKeysUnknown', {
    models: ['RolePermission', 'Permission'],
    fields: [['RolePermission', 'roleId'], ['RolePermission', 'permissionId'], ['Permission', 'id'], ['Permission', 'key']],
  }, async () => {
    const links = await findAll('RolePermission', { roleId: true, permissionId: true });
    const permissions = await findAll('Permission', { id: true, key: true });
    const permissionById = new Map(permissions.map((permission) => [permission.id, permission.key]));
    const danglingLinks = links.filter((link) => !permissionById.has(link.permissionId)).length;
    const known = new Set([
      ...quotedLiterals(readText('packages/shared/src/permissions.ts')),
      ...quotedLiterals(readText('../backend/src/nest/common/permissions.ts')),
      ...legacyPermissionKeys(),
      ...catalog,
      '*',
    ]);
    const prefixes = new Set([...known].flatMap((key) => (key.includes('.') ? [key.split('.')[0]] : [])));
    const unknown = permissions.filter((permission) => {
      const key = String(permission.key ?? '');
      if (known.has(key)) return false;
      if (key.endsWith('.*') && prefixes.has(key.slice(0, -2))) return false;
      return true;
    });
    return {
      count: danglingLinks + unknown.length,
      sampleIds: unknown.map((permission) => String(permission.key)),
      extra: {
        rolePermissionRowsWithMissingPermission: danglingLinks,
        permissionRowsWithUnknownKey: unknown.length,
        unknownKeys: [...new Set(unknown.map((permission) => String(permission.key)))].sort().slice(0, 20),
      },
    };
  });

  await runCheck('auditLogs.missingActor', {
    models: ['AuditLog', 'User'],
    fields: [['AuditLog', 'id'], ['AuditLog', 'action'], ['AuditLog', 'userId']],
  }, async () => {
    const logs = await findAll('AuditLog', { id: true, action: true, userId: true });
    const users = await idsOf('User');
    const needsActor = logs.filter((log) => {
      const action = String(log.action ?? '').toUpperCase();
      return ACTOR_REQUIRED_ACTIONS.some((token) => action.includes(token))
        && !UNAUTHENTICATED_ACTIONS.some((token) => action.includes(token));
    });
    const missingActor = needsActor.filter((log) => isBlank(log.userId) || !users.has(log.userId)).map((log) => log.id);
    const danglingActorAll = logs.filter((log) => !isBlank(log.userId) && !users.has(log.userId)).map((log) => log.id);
    return {
      count: missingActor.length,
      sampleIds: missingActor,
      extra: {
        actorRequiredActions: ACTOR_REQUIRED_ACTIONS,
        unauthenticatedActionsExcluded: UNAUTHENTICATED_ACTIONS,
        missingOrDanglingActorOnRequiredAction: missingActor.length,
        danglingActorOnAnyAction: danglingActorAll.length,
      },
    };
  });

  await runCheck('enterpriseRecords.catalogBranchAndRestore', {
    models: ['EnterpriseRecord', 'Branch', 'AuditLog'],
    fields: [
      ['EnterpriseRecord', 'id'], ['EnterpriseRecord', 'key'], ['EnterpriseRecord', 'branchId'],
      ['EnterpriseRecord', 'deletedAt'], ['AuditLog', 'action'], ['AuditLog', 'entity'],
      ['AuditLog', 'entityId'],
    ],
  }, async () => {
    const records = await findAll('EnterpriseRecord', { id: true, key: true, branchId: true, deletedAt: true });
    const logs = await findAll('AuditLog', { action: true, entity: true, entityId: true });
    const branches = await idsOf('Branch');
    const catalogSet = new Set(catalog);
    const unknownKey = records.filter((record) => !catalogSet.has(record.key)).map((record) => record.id);
    const danglingBranch = records.filter((record) => !isBlank(record.branchId) && !branches.has(record.branchId)).map((record) => record.id);
    // A soft-deleted row is expected to stay deleted unless a RESTORE action
    // actually happens. Require a DELETE audit event for deleted rows; a
    // RESTORE event is only meaningful after a row has been deleted.
    const matchesRecord = (log, record) => {
      const entity = String(log.entity ?? '').toLowerCase();
      return entity === 'enterpriserecord' || entity === String(record.key ?? '').toLowerCase();
    };
    const deletedIds = new Set(logs
      .filter((log) => String(log.action ?? '').toUpperCase().includes('DELETE')
        && !isBlank(log.entityId))
      .filter((log) => records.some((record) => record.id === log.entityId && matchesRecord(log, record)))
      .map((log) => log.entityId));
    const restoredIds = new Set(logs
      .filter((log) => String(log.action ?? '').toUpperCase().includes('RESTORE')
        && !isBlank(log.entityId))
      .filter((log) => records.some((record) => record.id === log.entityId && matchesRecord(log, record)))
      .map((log) => log.entityId));
    const deletedWithoutDeleteEvent = records
      .filter((record) => !isBlank(record.deletedAt) && !deletedIds.has(record.id))
      .map((record) => record.id);
    return {
      count: unknownKey.length + danglingBranch.length + deletedWithoutDeleteEvent.length,
      sampleIds: [...unknownKey, ...danglingBranch, ...deletedWithoutDeleteEvent],
      extra: {
        unknownCatalogKey: unknownKey.length,
        danglingBranch: danglingBranch.length,
        deletedWithoutAuditDeleteEvent: deletedWithoutDeleteEvent.length,
        restoreEventsObserved: restoredIds.size,
        catalogKeyCount: catalog.length,
      },
    };
  });

  await runCheck('e4.newForeignKeyIntegrity', {
    models: ['Refund', 'StockAdjustment', 'PurchaseOrder', 'Feedback', 'LoyaltyTransaction', 'AuditLog', 'Setting'],
    fields: [
      ['Refund', 'id'], ['Refund', 'orderId'], ['Refund', 'userId'],
      ['StockAdjustment', 'id'], ['StockAdjustment', 'branchId'], ['StockAdjustment', 'userId'],
      ['PurchaseOrder', 'id'], ['PurchaseOrder', 'branchId'],
      ['Feedback', 'id'], ['Feedback', 'orderId'],
      ['LoyaltyTransaction', 'id'], ['LoyaltyTransaction', 'orderId'],
      ['AuditLog', 'id'], ['AuditLog', 'branchId'],
      ['Setting', 'id'], ['Setting', 'createdById'], ['Setting', 'updatedById'],
    ],
  }, async () => {
    const [refunds, adjustments, purchaseOrders, feedback, loyalty, logs, settings] = await Promise.all([
      findAll('Refund', { id: true, orderId: true, userId: true }),
      findAll('StockAdjustment', { id: true, branchId: true, userId: true }),
      findAll('PurchaseOrder', { id: true, branchId: true }),
      findAll('Feedback', { id: true, orderId: true }),
      findAll('LoyaltyTransaction', { id: true, orderId: true }),
      findAll('AuditLog', { id: true, branchId: true }),
      findAll('Setting', { id: true, createdById: true, updatedById: true }),
    ]);
    const [orders, users, branches] = await Promise.all([idsOf('Order'), idsOf('User'), idsOf('Branch')]);
    const dangling = [];
    const check = (label, row, value, ids, required) => {
      if (isBlank(value)) {
        if (required) dangling.push(`${label}:${row.id}:blank`);
        return;
      }
      if (!ids.has(value)) dangling.push(`${label}:${row.id}`);
    };

    for (const row of refunds) {
      check('Refund.orderId', row, row.orderId, orders, true);
      check('Refund.userId', row, row.userId, users, false);
    }
    for (const row of adjustments) {
      check('StockAdjustment.branchId', row, row.branchId, branches, true);
      check('StockAdjustment.userId', row, row.userId, users, false);
    }
    for (const row of purchaseOrders) check('PurchaseOrder.branchId', row, row.branchId, branches, true);
    for (const row of feedback) check('Feedback.orderId', row, row.orderId, orders, false);
    for (const row of loyalty) check('LoyaltyTransaction.orderId', row, row.orderId, orders, false);
    for (const row of logs) check('AuditLog.branchId', row, row.branchId, branches, false);
    for (const row of settings) {
      check('Setting.createdById', row, row.createdById, users, false);
      check('Setting.updatedById', row, row.updatedById, users, false);
    }
    return {
      count: dangling.length,
      sampleIds: dangling,
      detail: 'new E4 relations; requires the integrity_constraints migration to be deployed',
    };
  });

  await runCheck('enterpriseRecords.duplicateActive', {
    models: ['EnterpriseRecord'],
    fields: [
      ['EnterpriseRecord', 'id'], ['EnterpriseRecord', 'key'],
      ['EnterpriseRecord', 'name'], ['EnterpriseRecord', 'branchId'],
      ['EnterpriseRecord', 'deletedAt'],
    ],
  }, async () => {
    const rows = await findAll('EnterpriseRecord', { id: true, key: true, name: true, branchId: true, deletedAt: true });
    const groups = new Map();
    for (const row of rows.filter((entry) => isBlank(entry.deletedAt))) {
      const identity = `${row.key}|${row.branchId || '<global>'}|${row.name}`;
      if (!groups.has(identity)) groups.set(identity, []);
      groups.get(identity).push(row.id);
    }
    const duplicates = [...groups].filter(([, ids]) => ids.length > 1);
    return {
      count: duplicates.length,
      sampleIds: duplicates.flatMap(([identity]) => [identity]),
      detail: 'active rows grouped by key + branchId + name; the new index supports duplicate lookup',
      extra: {
        duplicateGroups: duplicates.length,
        duplicateRows: duplicates.reduce((sum, [, ids]) => sum + ids.length, 0),
      },
    };
  });

  await runCheck('auditLogs.sensitivePayloads', {
    models: ['AuditLog'],
    fields: [['AuditLog', 'id'], ['AuditLog', 'details'], ['AuditLog', 'before'], ['AuditLog', 'after']],
  }, async () => {
    const logs = await findAll('AuditLog', { id: true, details: true, before: true, after: true });
    const patterns = [
      /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/,
      /\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/i,
      /(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\//i,
      /\b(?:password|passwd|token|secret|api[_-]?key|authorization|otp|cvv|cvc)\b\s*[:=]\s*[^\s,;"']+/i,
      /(?<!\d)(?:\d{15,19}|\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{4})(?!\d)/,
    ];
    const matches = logs.filter((log) =>
      ['details', 'before', 'after'].some((field) =>
        typeof log[field] === 'string' && patterns.some((pattern) => pattern.test(log[field]))
      )
    );
    return {
      count: matches.length,
      sampleIds: matches.map((log) => log.id),
      detail: 'possible credentials in historical audit payloads; new writes are redacted by AuditService',
    };
  });

  try {
    await prisma.$disconnect();
  } catch {
    // Disconnect failures do not invalidate completed read-only checks.
  }
}

const summary = {
  checksTotal: checks.length,
  ok: checks.filter((check) => check.status === 'OK').length,
  issues: checks.filter((check) => check.status === 'ISSUES').length,
  unavailable: checks.filter((check) => check.status === 'UNAVAILABLE').length,
  errors: checks.filter((check) => check.status === 'ERROR').length,
  findingCount: checks.reduce((total, check) => total + (check.count ?? 0), 0),
};

const report = {
  generatedAt: new Date().toISOString(),
  mode: 'read-only-audit',
  database: {
    provider: (process.env.DATABASE_PROVIDER ?? '').trim().toLowerCase() || 'unspecified',
    urlSource: database.source,
    urlConfigured: Boolean(database.url),
    prismaClientSource: loaded.source,
  },
  catalog: { navKeyCount: catalog.length },
  fatalErrors,
  checks,
  summary,
};

console.log(JSON.stringify(report, null, 2));
if (fatalErrors.length || summary.errors > 0) process.exitCode = 1;
