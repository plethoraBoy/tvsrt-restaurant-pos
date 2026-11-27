#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envPaths = [join(root, ".env"), join(root, "backend", ".env")];
for (const envPath of envPaths) {
  if (!existsSync(envPath)) continue;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
}
const provider = (process.env.DATABASE_PROVIDER || "sqlite").toLowerCase();
const isPostgres = provider === "postgresql" || provider === "postgres";
// pg_dump must use the direct/session connection (port 5432), never the
// transaction pooler (port 6543, ?pgbouncer=true): dumps can span multiple
// connections and are unreliable through pgbouncer.
const databaseUrl = isPostgres
  ? process.env.DIRECT_URL || process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL || ""
  : process.env.DATABASE_URL || "";
if (isPostgres && !process.env.DIRECT_URL && !process.env.SUPABASE_DB_URL) {
  console.warn(
    "[backup] DIRECT_URL is not set; falling back to a pooler URL. Set DIRECT_URL to the Supabase session connection for reliable dumps.",
  );
}
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const backupDir = join(root, "backups");
mkdirSync(backupDir, { recursive: true });

if (provider === "sqlite") {
  const match = /^file:(.*)$/.exec(databaseUrl);
  if (!match) throw new Error("DATABASE_URL must look like file:./dev.db for SQLite backups.");
  const configured = match[1];
  const candidate = isAbsolute(configured)
    ? configured
    : resolve(root, "backend", "prisma", configured.replace(/^\.\//, ""));
  if (!existsSync(candidate)) throw new Error(`SQLite database not found at ${candidate}`);
  const output = join(backupDir, `sqlite-${stamp}.db`);
  // Prefer SQLite's online backup API when the CLI is available; a raw file copy can
  // capture a database that is mid-write (and is only kept as a last resort).
  const escapedOutput = output.replace(/'/g, "''");
  const backup = spawnSync("sqlite3", [candidate, `VACUUM INTO '${escapedOutput}';`], {
    stdio: "inherit",
  });
  if (backup.error?.code === "ENOENT") {
    console.warn("sqlite3 CLI not found; falling back to a file copy. Run with the database idle.");
    copyFileSync(candidate, output);
  } else if (backup.error) {
    throw backup.error;
  } else if (backup.status !== 0) {
    process.exit(backup.status ?? 1);
  }
  console.log(`SQLite backup written to ${output}`);
} else if (provider === "postgresql" || provider === "postgres") {
  if (!databaseUrl) throw new Error("DIRECT_URL (or SUPABASE_DB_URL / DATABASE_URL) is required for PostgreSQL backups.");
  let parsed;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL.");
  }
  // Never put credentials in argv: every local process can inspect the command line.
  const password = parsed.password ? decodeURIComponent(parsed.password) : "";
  const username = parsed.username ? decodeURIComponent(parsed.username) : "";
  // Keep the role in the URL so pg_dump connects as the intended user, but move
  // the password to the environment so it never appears in the process argv.
  parsed.password = "";
  const output = join(backupDir, `postgres-${stamp}.sql`);
  const result = spawnSync(
    "pg_dump",
    [parsed.toString(), "--no-owner", "--no-privileges", "--file", output],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        ...(username ? { PGUSER: username } : {}),
        ...(password ? { PGPASSWORD: password } : {}),
      },
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
  console.log(`PostgreSQL backup written to ${output}`);
} else {
  throw new Error(`Unsupported DATABASE_PROVIDER: ${provider}`);
}

