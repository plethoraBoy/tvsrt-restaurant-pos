#!/usr/bin/env node
/**
 * Consistent, encrypted, off-site PostgreSQL backup to Cloudflare R2.
 *
 * pg_dump (custom format, direct/session connection) -> gzip -> AES-256-GCM ->
 * SHA-256 -> R2 upload -> remote verification -> metadata -> retention.
 *
 * Secrets come from the environment only. Nothing is printed except redacted
 * status lines. Re-running the same daily/weekly/monthly period is idempotent.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { R2Client } from "./lib/r2-client.mjs";
import { encrypt, keyFingerprint, resolveEncryptionKey, sha256 } from "./lib/backup-crypto.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
for (const envPath of [join(root, ".env"), join(root, "backend", ".env")]) {
  if (!existsSync(envPath)) continue;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
}

const KINDS = { daily: 7, weekly: 4, monthly: 6, manual: Number.POSITIVE_INFINITY };
const args = process.argv.slice(2);
const kindIndex = args.indexOf("--kind");
const kind = kindIndex >= 0 ? args[kindIndex + 1] : process.env.BACKUP_KIND || "daily";
if (!(kind in KINDS)) throw new Error(`--kind must be one of ${Object.keys(KINDS).join(", ")}`);
const force = args.includes("--force");

function isoWeek(date) {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((target - yearStart) / 86_400_000 + 1) / 7);
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function periodFor(date) {
  const yyyy = String(date.getUTCFullYear());
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  if (kind === "daily") return { key: `${yyyy}${mm}${dd}`, path: `${yyyy}/${mm}/${dd}` };
  if (kind === "weekly") return { key: isoWeek(date), path: `${yyyy}/${mm}/${dd}` };
  if (kind === "monthly") return { key: `${yyyy}${mm}`, path: `${yyyy}/${mm}/01` };
  return { key: `${yyyy}${mm}${dd}T${String(date.getUTCHours()).padStart(2, "0")}${String(date.getUTCMinutes()).padStart(2, "0")}${String(date.getUTCSeconds()).padStart(2, "0")}`, path: `${yyyy}/${mm}/${dd}` };
}

async function notify(message, ok) {
  const url = process.env.BACKUP_NOTIFY_WEBHOOK;
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ok, kind, message, repository: process.env.GITHUB_REPOSITORY || "local" }),
    });
  } catch {
    // Notification failure must never fail a completed backup silently: the
    // workflow still checks the script exit code and step summary.
  }
}

function summary(lines) {
  const target = process.env.GITHUB_STEP_SUMMARY;
  if (target) writeFileSync(target, `${lines.join("\n")}\n`, { flag: "a" });
}

async function selfTest() {
  const key = resolveEncryptionKey(process.env.BACKUP_ENCRYPTION_KEY || "self-test-key");
  const sample = Buffer.from("skyview backup crypto self test\n");
  const sealed = encrypt(sample, key);
  const { decrypt } = await import("./lib/backup-crypto.mjs");
  if (!decrypt(sealed, key).equals(sample)) throw new Error("encryption round-trip failed");
  console.log(`[backup] self-test OK (sha256=${sha256(sample).slice(0, 16)}, key=${keyFingerprint(key)})`);
}

async function main() {
  if (args.includes("--self-test")) return selfTest();

  const databaseUrl =
    process.env.DIRECT_URL || process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL || "";
  if (!databaseUrl || !databaseUrl.startsWith("postgres")) {
    throw new Error("Set DIRECT_URL (Supabase session connection, port 5432) before running backups");
  }
  const parsed = new URL(databaseUrl);
  const password = parsed.password ? decodeURIComponent(parsed.password) : "";
  parsed.password = "";
  parsed.searchParams.delete("pgbouncer");

  const r2 = new R2Client({
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucket: process.env.R2_BUCKET_NAME,
  });
  const key = resolveEncryptionKey(process.env.BACKUP_ENCRYPTION_KEY);
  const started = new Date();
  const period = periodFor(started);
  const baseName = `skyview-pos-${kind}-${period.key}.sql.gz.enc`;
  const objectKey = `database/${kind}/${period.path}/${baseName}`;
  const metadataKey = `metadata/checksums/${baseName}.json`;

  if (!force) {
    try {
      await r2.get(metadataKey);
      console.log(`[backup] ${kind} backup for period ${period.key} already verified; skipping (use --force to replace)`);
      return;
    } catch {
      // No metadata yet: proceed with a fresh backup.
    }
  }

  const tempDir = mkdtempSync(join(tmpdir(), "skyview-backup-"));
  const dumpPath = join(tempDir, "dump.custom");
  const steps = [];
  try {
    const dump = spawnSync(
      "pg_dump",
      [parsed.toString(), "--format=custom", "--no-owner", "--no-privileges", `--file=${dumpPath}`],
      {
        stdio: ["ignore", "ignore", "pipe"],
        env: {
          ...process.env,
          PGCONNECT_TIMEOUT: "15",
          ...(password ? { PGPASSWORD: password } : {}),
          ...(parsed.username ? { PGUSER: decodeURIComponent(parsed.username) } : {}),
        },
      },
    );
    if (dump.error) throw dump.error;
    if (dump.status !== 0) throw new Error(`pg_dump failed: ${(dump.stderr || Buffer.alloc(0)).toString().slice(0, 500)}`);
    steps.push("pg_dump: ok");

    const plaintext = readFileSync(dumpPath);
    if (plaintext.length === 0) throw new Error("pg_dump produced an empty backup");
    const plaintextHash = sha256(plaintext);
    const compressed = gzipSync(plaintext, { level: 6 });
    const sealed = encrypt(compressed, key);
    const encryptedHash = sha256(sealed);
    steps.push(`encrypted: ${encryptedHash.slice(0, 16)}`);

    const etag = await r2.put(objectKey, sealed, "application/octet-stream");
    steps.push("r2 upload: ok");

    // Verify the uploaded bytes, not just the local buffer.
    const remote = await r2.get(objectKey);
    if (sha256(remote) !== encryptedHash) throw new Error("R2 checksum verification failed");
    steps.push("r2 checksum: verified");

    const metadata = {
      kind,
      periodKey: period.key,
      createdAt: started.toISOString(),
      objectKey,
      etag,
      database: { host: parsed.host, port: parsed.port || "5432" },
      plaintextBytes: plaintext.length,
      gzipBytes: compressed.length,
      encryptedBytes: sealed.length,
      plaintextSha256: plaintextHash,
      encryptedSha256: encryptedHash,
      encryption: ALGORITHM_LABEL,
      keyFingerprint: keyFingerprint(key),
      gitRef: process.env.GITHUB_SHA || null,
      steps,
    };
    await r2.put(metadataKey, Buffer.from(JSON.stringify(metadata, null, 2)), "application/json");
    steps.push("metadata: ok");

    // Retention: never delete the newest valid object. Manual backups are kept indefinitely.
    if (Number.isFinite(KINDS[kind])) {
      const objects = (await r2.listAll(`database/${kind}/`))
        .filter((entry) => entry.key.endsWith(".sql.gz.enc"))
        .sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));
      const stale = objects.slice(KINDS[kind]);
      for (const entry of stale) await r2.delete(entry.key);
      steps.push(`retention: kept ${Math.min(objects.length, KINDS[kind])}, removed ${stale.length}`);
    } else {
      steps.push("retention: manual backups retained until deleted manually");
    }

    const logKey = `metadata/backup-logs/${baseName}.log.json`;
    await r2.put(
      logKey,
      Buffer.from(JSON.stringify({ createdAt: started.toISOString(), finishedAt: new Date().toISOString(), kind, steps }, null, 2)),
      "application/json",
    );

    const duration = Math.round((Date.now() - started.getTime()) / 1000);
    const lines = [
      `### Backup ${kind} — ${period.key}`,
      `- Encrypted size: ${sealed.length} bytes`,
      `- SHA-256: \`${encryptedHash}\``,
      `- R2 object: \`${objectKey}\``,
      `- Duration: ${duration}s`,
      `- Steps: ${steps.join("; ")}`,
    ];
    console.log(lines.join("\n"));
    summary(lines);
    await notify(`Backup ${kind}/${period.key} completed`, true);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[backup] FAILED: ${message}`);
    summary([`### Backup ${kind} FAILED`, `- Error: ${message}`, `- Completed steps: ${steps.join("; ") || "none"}`]);
    await notify(`Backup ${kind}/${period.key} FAILED: ${message}`, false);
    process.exitCode = 1;
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

const ALGORITHM_LABEL = "aes-256-gcm";

await main();
