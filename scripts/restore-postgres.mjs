#!/usr/bin/env node
/**
 * Disaster-recovery restore drill. Downloads a backup from R2, verifies its
 * checksum, decrypts it, and restores it into a SEPARATE test database.
 * Production is never an allowed target unless explicitly unlocked.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { tmpdir } from "node:os";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { dirname, join, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { R2Client } from "./lib/r2-client.mjs";
import { decrypt, keyFingerprint, resolveEncryptionKey, sha256 } from "./lib/backup-crypto.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
for (const envPath of [join(root, ".env"), join(root, "backend", ".env")]) {
  if (!existsSync(envPath)) continue;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
}

const args = process.argv.slice(2);
function arg(name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}
const verifyOnly = args.includes("--verify-only");
const assumeYes = args.includes("--yes");

function safeUrl(raw) {
  const parsed = new URL(raw);
  const password = parsed.password ? decodeURIComponent(parsed.password) : "";
  parsed.password = "";
  return { parsed, password };
}

function isSameDatabase(a, b) {
  return a.hostname === b.hostname && (a.port || "5432") === (b.port || "5432") && a.pathname === b.pathname;
}

async function r2() {
  return new R2Client({
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucket: process.env.R2_BUCKET_NAME,
  });
}

async function resolveKey(client) {
  const explicit = arg("--key");
  if (explicit) return explicit;
  const kind = arg("--kind") || "daily";
  const objects = await client.listAll(`database/${kind}/`);
  const dumps = objects.filter((o) => o.key.endsWith(".sql.gz.enc")).sort((a, b) => (a.key < b.key ? 1 : -1));
  if (!dumps.length) throw new Error(`No ${kind} backup found in R2`);
  console.log(`[restore] selected ${dumps[0].key}`);
  return dumps[0].key;
}

async function confirm(target) {
  if (assumeYes || verifyOnly) return;
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const answer = await rl.question(`Restore into ${target}? Type RESTORE to continue: `);
    if (answer !== "RESTORE") throw new Error("Restore cancelled by operator");
  } finally {
    rl.close();
  }
}

async function main() {
  const client = await r2();
  const objectKey = await resolveKey(client);
  const metadataKey = `metadata/checksums/${basename(objectKey)}.json`;
  const metadata = JSON.parse((await client.get(metadataKey)).toString("utf8"));
  const key = resolveEncryptionKey(process.env.BACKUP_ENCRYPTION_KEY);
  if (metadata.keyFingerprint && metadata.keyFingerprint !== keyFingerprint(key)) {
    throw new Error("BACKUP_ENCRYPTION_KEY does not match this backup's key fingerprint");
  }

  console.log(`[restore] downloading ${objectKey}`);
  const sealed = await client.get(objectKey);
  const actualHash = sha256(sealed);
  if (actualHash !== metadata.encryptedSha256) {
    throw new Error(`Checksum mismatch: expected ${metadata.encryptedSha256}, got ${actualHash}`);
  }
  console.log("[restore] checksum verified");

  const compressed = decrypt(sealed, key);
  const dump = gunzipSync(compressed);
  if (dump.length === 0) throw new Error("Restored dump is empty");
  console.log(`[restore] decrypted dump: ${dump.length} bytes`);

  const report = {
    startedAt: new Date().toISOString(),
    objectKey,
    metadataKey,
    kind: metadata.kind,
    periodKey: metadata.periodKey,
    encryptedSha256: actualHash,
    plaintextSha256: metadata.plaintextSha256,
    dumpBytes: dump.length,
    checksumVerified: true,
    decryptionOk: true,
    mode: verifyOnly ? "verify-only" : "restore",
  };

  if (verifyOnly) {
    report.result = "verified without restore";
    console.log("[restore] verify-only complete; no database was touched");
  } else {
    const target = arg("--target-url");
    if (!target || !target.startsWith("postgres")) throw new Error("--target-url is required for a restore drill");
    const targetInfo = safeUrl(target);
    const productionUrls = [process.env.DIRECT_URL, process.env.SUPABASE_DB_URL, process.env.DATABASE_URL].filter(Boolean);
    if (process.env.ALLOW_PRODUCTION_RESTORE !== "true") {
      for (const candidate of productionUrls) {
        if (isSameDatabase(targetInfo.parsed, safeUrl(candidate).parsed)) {
          throw new Error("Refusing to restore into the production database. Use a separate test database.");
        }
      }
    }
    await confirm(targetInfo.parsed.host);

    const tempDir = mkdtempSync(join(tmpdir(), "skyview-restore-"));
    const dumpPath = join(tempDir, "dump.custom");
    try {
      writeFileSync(dumpPath, dump);
      const restore = spawnSync(
        "pg_restore",
        ["--clean", "--if-exists", "--no-owner", "--no-privileges", `--dbname=${targetInfo.parsed.toString()}`, dumpPath],
        {
          stdio: "inherit",
          env: { ...process.env, PGCONNECT_TIMEOUT: "15", PGPASSWORD: targetInfo.password },
        },
      );
      if (restore.error) throw restore.error;
      report.restoreExitCode = restore.status ?? 1;
      if (restore.status !== 0) throw new Error(`pg_restore exited with ${restore.status}`);
      report.restore = "ok";

      // Validate representative business data. Missing tables are reported, not fatal.
      report.validation = {};
      for (const table of ["Order", "Payment", "Refund", "Inventory", "KitchenTicket", "AuditLog", "User"]) {
        const query = spawnSync(
          "psql",
          [targetInfo.parsed.toString(), "-tAc", `SELECT count(*) FROM "${table}";`],
          { encoding: "utf8", env: { ...process.env, PGPASSWORD: targetInfo.password } },
        );
        report.validation[table] = query.status === 0 ? Number(query.stdout.trim()) : "unavailable";
      }
      console.log("[restore] validation:", JSON.stringify(report.validation));
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  }

  report.finishedAt = new Date().toISOString();
  const reportDir = join(root, "backups", "restore-reports");
  mkdirSync(reportDir, { recursive: true });
  const reportPath = join(reportDir, `restore-${Date.now()}.json`);
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`[restore] report written to ${reportPath}`);
  try {
    await client.put(
      `metadata/restore-reports/${basename(reportPath)}`,
      Buffer.from(JSON.stringify(report, null, 2)),
      "application/json",
    );
  } catch (error) {
    console.warn(`[restore] could not upload restore report: ${error.message}`);
  }
}

await main().catch((error) => {
  console.error(`[restore] FAILED: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
