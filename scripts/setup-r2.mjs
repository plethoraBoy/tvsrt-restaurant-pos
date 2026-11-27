#!/usr/bin/env node
/**
 * PHASE 1 — one-off Cloudflare R2 provisioning for Skyview POS backups.
 *
 * Uses the Cloudflare REST API to:
 *   1. check (and, if missing, create) a PRIVATE R2 bucket;
 *   2. create ONE least-privilege R2 S3 API token scoped to that bucket with
 *      only the "Workers R2 Storage Bucket Item Write" permission group
 *      (read, write and list objects in that bucket — nothing else);
 *   3. derive the S3 credentials documented by Cloudflare:
 *        Access Key ID     = token result.id
 *        Secret Access Key = sha256(token result.value) as hex
 *
 * Safety rules:
 *   - The Cloudflare API token value and the derived Secret Access Key are
 *     NEVER printed. Only non-secret identifiers go to stdout.
 *   - Secrets are read from the environment only, never from argv.
 *   - `--verify-only` performs reads only: no bucket and no token is created.
 *
 * Usage (from restaurant-pos/):
 *   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
 *     node scripts/setup-r2.mjs --out /secure/path/r2-credentials.json
 *   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
 *     node scripts/setup-r2.mjs --verify-only
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { R2Client } from "./lib/r2-client.mjs";

const API_BASE = "https://api.cloudflare.com/client/v4";
const DEFAULT_BUCKET = "skyview-pos-backups";
const BUCKET_ITEM_WRITE_GROUP_ID = "2efd5506f9c8494dacb1fa10a3e7d5b6";
const BUCKET_ITEM_WRITE_GROUP_NAME = "Workers R2 Storage Bucket Item Write";
const TOKEN_NAME = "skyview-pos-backups-r2-writer";

const args = process.argv.slice(2);
const verifyOnly = args.includes("--verify-only");
const outIndex = args.indexOf("--out");
const outputPath = outIndex >= 0 ? args[outIndex + 1] : process.env.R2_CREDENTIALS_OUTPUT || "";

const bootstrapToken = process.env.CLOUDFLARE_API_TOKEN || "";
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || "";
const bucket = process.env.R2_BUCKET_NAME || DEFAULT_BUCKET;

/** Defensive scrub: never let a bootstrap token leak through an error line. */
function scrub(message) {
  let text = String(message);
  if (bootstrapToken) text = text.split(bootstrapToken).join("[REDACTED]");
  return text.replace(/Bearer\s+\S+/gi, "Bearer [REDACTED]");
}

function fail(message) {
  console.error(`[r2] FAILED: ${scrub(message)}`);
  process.exitCode = 1;
}

function validateInputs() {
  if (!bootstrapToken) throw new Error("CLOUDFLARE_API_TOKEN is required (a one-off token with R2 Write + API Tokens Write)");
  if (!accountId) throw new Error("CLOUDFLARE_ACCOUNT_ID is required");
  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(bucket)) {
    throw new Error("R2_BUCKET_NAME must be 3-64 lowercase letters/digits/hyphens and start/end alphanumeric");
  }
  if (outIndex >= 0 && !outputPath) throw new Error("--out requires a file path");
}

/** Thin Cloudflare v4 wrapper. Structured errors only; no request/response bodies are logged. */
async function cloudflare(path, { method = "GET", body } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${bootstrapToken}`,
        "content-type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    throw new Error(`Cloudflare API ${method} ${path} unreachable: ${error.message}`);
  }
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Cloudflare API ${method} ${path} returned HTTP ${response.status} with no JSON body`);
  }
  if (!response.ok || payload.success === false) {
    const details = (payload.errors || []).map((entry) => `${entry.code}: ${entry.message}`).join("; ");
    throw new Error(`Cloudflare API ${method} ${path} failed: HTTP ${response.status}${details ? ` — ${details}` : ""}`);
  }
  return payload.result;
}

async function listBuckets() {
  const result = await cloudflare(`/accounts/${accountId}/r2/buckets`);
  return Array.isArray(result) ? result : [];
}

/**
 * R2 buckets are private unless public access is explicitly enabled. There is
 * no public-access endpoint on every plan/API version, so an unavailable
 * check is reported as "unknown" (warning) rather than assumed private.
 */
async function publicAccessState() {
  const path = `/accounts/${accountId}/r2/buckets/${encodeURIComponent(bucket)}/public-access`;
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers: { authorization: `Bearer ${bootstrapToken}` },
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    return { state: "unknown", detail: `public-access check unavailable (${error.message})` };
  }
  if (response.status === 404) return { state: "private", detail: "no public-access configuration found" };
  if (!response.ok) return { state: "unknown", detail: `public-access check returned HTTP ${response.status}` };
  let payload = {};
  try {
    payload = await response.json();
  } catch {
    return { state: "unknown", detail: "public-access response was not JSON" };
  }
  const result = payload.result ?? payload ?? {};
  const enabled =
    result.enabled === true ||
    Boolean(result.public_url || result.publicUrl) ||
    result.status === "public" ||
    (Array.isArray(result.domains) && result.domains.some((item) => item && item.enabled !== false));
  return {
    state: enabled ? "public" : "private",
    detail: enabled ? "public access is enabled" : "no public access enabled",
  };
}

/** Resolve the bucket-item read/write permission group id at runtime. */
async function bucketItemWriteGroupId() {
  try {
    const groups = await cloudflare("/user/tokens/permission_groups");
    const group = (Array.isArray(groups) ? groups : []).find(
      (item) => item.name === BUCKET_ITEM_WRITE_GROUP_NAME && item.is_selectable !== false,
    );
    if (group && group.id) {
      console.log(`[r2] permission group resolved from API: ${BUCKET_ITEM_WRITE_GROUP_NAME}`);
      return group.id;
    }
    console.warn(`[r2] permission group not listed; using documented fallback id for ${BUCKET_ITEM_WRITE_GROUP_NAME}`);
  } catch (error) {
    console.warn(`[r2] permission-group lookup skipped: ${scrub(error.message)}`);
  }
  return BUCKET_ITEM_WRITE_GROUP_ID;
}

async function createScopedToken(groupId) {
  const resource = `com.cloudflare.edge.r2.bucket.${accountId}_default_${bucket}`;
  const created = await cloudflare("/user/tokens", {
    method: "POST",
    body: {
      name: TOKEN_NAME,
      policies: [
        {
          effect: "allow",
          resources: { [resource]: "*" },
          permission_groups: [{ id: groupId, name: BUCKET_ITEM_WRITE_GROUP_NAME }],
        },
      ],
    },
  });
  if (!created || !created.id || !created.value) {
    throw new Error("Create Token response did not include id/value; no credentials were produced");
  }
  // Access Key ID is an identifier. The Secret Access Key is a SHA-256 digest
  // of the token value, computed in memory and never printed.
  return {
    accessKeyId: created.id,
    secretAccessKey: createHash("sha256").update(created.value).digest("hex"),
    tokenName: created.name || TOKEN_NAME,
    tokenId: created.id,
  };
}

async function verifyS3Credentials({ accessKeyId, secretAccessKey }) {
  const client = new R2Client({
    accountId: process.env.R2_ACCOUNT_ID || accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
  });
  await client.list("");
}

function saveCredentials(credentials) {
  if (!outputPath) return false;
  const directory = dirname(outputPath);
  if (directory && directory !== "." && !existsSync(directory)) mkdirSync(directory, { recursive: true });
  const document = {
    R2_ACCOUNT_ID: accountId,
    R2_ACCESS_KEY_ID: credentials.accessKeyId,
    R2_SECRET_ACCESS_KEY: credentials.secretAccessKey,
    R2_BUCKET_NAME: bucket,
  };
  writeFileSync(outputPath, `${JSON.stringify(document, null, 2)}\n`, { mode: 0o600, flag: "w" });
  return true;
}

async function runVerifyOnly() {
  const buckets = await listBuckets();
  const existing = buckets.find((entry) => entry && entry.name === bucket);
  if (!existing) throw new Error(`Bucket ${bucket} does not exist in account ${accountId}`);
  console.log(`[r2] bucket: ${bucket} (exists, jurisdiction=${existing.jurisdiction || "default"})`);

  const access = await publicAccessState();
  console.log(`[r2] public access: ${access.state} (${scrub(access.detail)})`);
  if (access.state === "public") throw new Error(`Bucket ${bucket} is publicly accessible; disable public access before using it for backups`);

  const hasS3 =
    process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY;
  if (hasS3) {
    await verifyS3Credentials({
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    });
    console.log("[r2] S3 credentials: verified with a list-objects request");
  } else {
    console.log("[r2] S3 credentials: skipped (set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY to verify)");
  }
  console.log("[r2] verify-only complete: nothing was created or modified");
}

async function runProvision() {
  const buckets = await listBuckets();
  const existing = buckets.find((entry) => entry && entry.name === bucket);
  if (existing) {
    console.log(`[r2] bucket: ${bucket} (existing, jurisdiction=${existing.jurisdiction || "default"})`);
  } else {
    const created = await cloudflare(`/accounts/${accountId}/r2/buckets`, {
      method: "POST",
      body: { name: bucket, storageClass: "Standard" },
    });
    console.log(`[r2] bucket: ${created.name || bucket} (created, private by default, storageClass=${created.storage_class || "Standard"})`);
  }

  const access = await publicAccessState();
  console.log(`[r2] public access: ${access.state} (${scrub(access.detail)})`);
  if (access.state === "public") {
    throw new Error(`Bucket ${bucket} is publicly accessible; disable public access before using it for backups`);
  }
  if (access.state === "unknown") {
    console.warn("[r2] confirm manually in the Cloudflare dashboard that Public Development URL and custom domains are disabled");
  }

  const groupId = await bucketItemWriteGroupId();
  const credentials = await createScopedToken(groupId);
  console.log(`[r2] created token: ${credentials.tokenName}`);
  console.log(`[r2] token scope: ${BUCKET_ITEM_WRITE_GROUP_NAME} on bucket ${bucket} only`);
  console.log(`[r2] S3 Access Key ID: ${credentials.accessKeyId}`);

  const saved = saveCredentials(credentials);
  if (saved) {
    console.log(`[r2] secret material written to ${outputPath} (mode 0600); delete this file after storing the secrets`);
    try {
      await verifyS3Credentials(credentials);
      console.log("[r2] S3 credential check: ok");
    } catch (error) {
      console.warn(`[r2] S3 credential check unavailable: ${scrub(error.message)}`);
    }
  } else {
    console.warn("[r2] the Secret Access Key is shown only once by Cloudflare and was NOT saved.");
    console.warn("[r2] re-run with --out <secure-local-file> if you need to capture it for GitHub secrets.");
  }

  console.log("");
  console.log("[r2] Store these values as GitHub Actions secrets (Settings -> Secrets and variables -> Actions):");
  console.log(`[r2]   R2_ACCOUNT_ID        = ${accountId}`);
  console.log(`[r2]   R2_ACCESS_KEY_ID     = ${credentials.accessKeyId}`);
  console.log("[r2]   R2_SECRET_ACCESS_KEY = <derived secret; copy from the secure output file, never from logs>");
  console.log(`[r2]   R2_BUCKET_NAME       = ${bucket}`);
  console.log("[r2] No token value or secret was printed to stdout.");
}

async function main() {
  validateInputs();
  if (verifyOnly) await runVerifyOnly();
  else await runProvision();
}

await main().catch((error) => {
  fail(error instanceof Error ? error.message : String(error));
});
