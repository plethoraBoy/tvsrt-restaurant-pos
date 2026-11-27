// READ-ONLY diagnostics for the two data-integrity findings in gate 06.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(process.cwd());
const require = createRequire(import.meta.url);
for (const relative of ['backend/.env', '.env']) {
  const file = path.join(ROOT, relative);
  if (!fs.existsSync(file)) continue;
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
let PrismaClient;
for (const relative of ['backend/node_modules/@prisma/client', 'node_modules/@prisma/client']) {
  try {
    ({ PrismaClient } = require(path.join(ROOT, relative)));
    break;
  } catch {
    // Try the next resolution path.
  }
}
if (!PrismaClient) ({ PrismaClient } = require('@prisma/client'));
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not configured');
const prisma = new PrismaClient({ datasourceUrl: url });
const ids = [
  'cmwsuv2780001uotosxihs4qn',
  'cmwsuzyy8000huonglc7nxdja',
  'cmwsv4etv000xuongovkti22j',
  'cmwsv4evp000zuonghvqcrktz',
  'cmwsv4exi0011uongz0liebfj',
  'cmwsv4eza0013uongwdsadh8d',
  'cmwsv4f120015uongzvpwugpl',
  'cmwsv4f2w0017uong5tlbi9qc',
  'cmwsv4f310019uongtpj5xy2e',
];
const logs = await prisma.auditLog.findMany({
  where: { id: { in: ids } },
  select: {
    id: true, action: true, entity: true, entityId: true, userId: true,
    branchId: true, transactionRef: true, details: true, createdAt: true,
  },
  orderBy: { createdAt: 'asc' },
});
const users = await prisma.user.findMany({ select: { id: true, email: true, name: true } });
const userMap = new Map(users.map((user) => [user.id, `${user.email} / ${user.name}`]));
const record = await prisma.enterpriseRecord.findUnique({
  where: { id: 'cmwst5di30021uoggfpj9b7h4' },
  select: {
    id: true, key: true, name: true, branchId: true, deletedAt: true,
    createdAt: true, updatedAt: true, payload: true,
  },
});
const relatedLogs = await prisma.auditLog.findMany({
  where: { OR: [{ entityId: 'cmwst5di30021uoggfpj9b7h4' }, { entity: 'EnterpriseRecord' }] },
  select: { id: true, action: true, entity: true, entityId: true, userId: true, createdAt: true },
  orderBy: { createdAt: 'asc' },
});
console.log(JSON.stringify({
  auditLogs: logs.map((log) => ({
    ...log,
    details: typeof log.details === 'string' ? log.details.slice(0, 800) : log.details,
    actor: log.userId ? (userMap.get(log.userId) ?? 'DANGLING') : 'NULL',
  })),
  enterpriseRecord: record ? {
    ...record,
    payload: typeof record.payload === 'string' ? record.payload.slice(0, 800) : record.payload,
  } : null,
  relatedLogs: relatedLogs.slice(-30),
  userCount: users.length,
}, null, 2));
await prisma.$disconnect();
