#!/usr/bin/env node
/**
 * PHASE 4 — SkyView POS stack monitor (Node built-ins only).
 *
 * Checks:
 *   1. Vercel frontend GET /en/login
 *   2. Render backend GET /health          (liveness)
 *   3. Render backend GET /health/ready    (database readiness; 503 = down)
 *   4. Latest conclusion of the GitHub Actions backup workflow
 *
 * On success: ping BETTER_STACK_HEARTBEAT_URL (if set) and send a structured
 * log event to BETTER_STACK_INGEST_HOST with BETTER_STACK_SOURCE_TOKEN (if set).
 * On failure: post an alert to BACKUP_NOTIFY_WEBHOOK (if set) and exit 1.
 *
 * No URL, JWT, token or password is ever written to stdout or to a log event.
 */
import { postJson, redact, sendBetterStackLog } from "./lib/telemetry.mjs";

const FRONTEND_URL = process.env.FRONTEND_URL || "https://tsvrt-web.vercel.app";
const BACKEND_URL = process.env.BACKEND_URL || "https://skyview-all-api.onrender.com";
const TIMEOUT_MS = 15000;

function base(raw) {
  return raw.replace(/\/+$/, "");
}

function messageOf(error) {
  return redact(error instanceof Error ? error.message : String(error));
}

async function checkHttp(name, url) {
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { accept: "text/html,application/json", "user-agent": "skyview-monitor/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { name, ok: response.ok, detail: `HTTP ${response.status}` };
  } catch (error) {
    return { name, ok: false, detail: `request failed: ${messageOf(error)}` };
  }
}

async function checkJsonHealth(name, url) {
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { accept: "application/json", "user-agent": "skyview-monitor/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    let status = "unknown";
    try {
      const body = await response.json();
      if (typeof body.status === "string") status = body.status;
    } catch {
      // Non-JSON body is itself a failure for a JSON health endpoint.
      return { name, ok: false, detail: `HTTP ${response.status}, non-JSON body` };
    }
    const ok = response.ok && status === "ok";
    return { name, ok, detail: `HTTP ${response.status}, status=${status}` };
  } catch (error) {
    return { name, ok: false, detail: `request failed: ${messageOf(error)}` };
  }
}

async function checkBackupWorkflow() {
  const repository = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!repository || !token) {
    return { name: "backup workflow", ok: true, skipped: true, detail: "GITHUB_TOKEN/repository unavailable; skipped" };
  }
  const apiUrl = `https://api.github.com/repos/${repository}/actions/workflows/backup.yml/runs?per_page=1`;
  try {
    const response = await fetch(apiUrl, {
      method: "GET",
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "x-github-api-version": "2022-11-28",
        "user-agent": "skyview-monitor/1.0",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return { name: "backup workflow", ok: false, detail: `GitHub API HTTP ${response.status}` };
    const payload = await response.json();
    const run = Array.isArray(payload.workflow_runs) ? payload.workflow_runs[0] : null;
    if (!run) return { name: "backup workflow", ok: false, detail: "no backup workflow runs found" };
    // A backup that is queued or currently running is expected twice a day; it
    // must not page anyone. Only a concluded non-success run is a failure.
    if (run.status === "queued" || run.status === "in_progress") {
      return {
        name: "backup workflow",
        ok: true,
        skipped: true,
        detail: `latest run ${run.id} is ${run.status} (no conclusion yet)`,
      };
    }
    const ok = run.conclusion === "success" || run.conclusion === "skipped";
    return {
      name: "backup workflow",
      ok,
      detail: `latest run ${run.id} concluded ${run.conclusion || "(none)"} at ${run.created_at || "unknown"}`,
    };
  } catch (error) {
    return { name: "backup workflow", ok: false, detail: `request failed: ${messageOf(error)}` };
  }
}

async function pingHeartbeat() {
  const url = process.env.BETTER_STACK_HEARTBEAT_URL;
  if (!url) return { sent: false, reason: "not configured" };
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { "user-agent": "skyview-monitor/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return { sent: false, reason: `HTTP ${response.status}` };
    return { sent: true, status: response.status };
  } catch (error) {
    return { sent: false, reason: messageOf(error) };
  }
}

async function main() {
  const checks = [];
  checks.push(await checkHttp("frontend /en/login", `${base(FRONTEND_URL)}/en/login`));
  checks.push(await checkJsonHealth("backend /health", `${base(BACKEND_URL)}/health`));
  checks.push(await checkJsonHealth("backend /health/ready", `${base(BACKEND_URL)}/health/ready`));
  checks.push(await checkBackupWorkflow());

  const failures = checks.filter((check) => !check.ok && !check.skipped);
  const ok = failures.length === 0;
  const at = new Date().toISOString();

  if (ok) {
    const heartbeat = await pingHeartbeat();
    const log = await sendBetterStackLog({
      host: process.env.BETTER_STACK_INGEST_HOST,
      sourceToken: process.env.BETTER_STACK_SOURCE_TOKEN,
      event: {
        dt: at,
        level: "info",
        message: "SkyView POS monitoring OK",
        fields: { checks, heartbeat, skipped: checks.filter((check) => check.skipped).map((check) => check.name) },
      },
    });
    console.log(JSON.stringify({ ok: true, at, checks, heartbeat, log }, null, 2));
    return;
  }

  const alert = await postJson(process.env.BACKUP_NOTIFY_WEBHOOK, {
    ok: false,
    service: "skyview-monitoring",
    at,
    failures,
    repository: process.env.GITHUB_REPOSITORY || "local",
  });
  const log = await sendBetterStackLog({
    host: process.env.BETTER_STACK_INGEST_HOST,
    sourceToken: process.env.BETTER_STACK_SOURCE_TOKEN,
    event: {
      dt: at,
      level: "error",
      message: "SkyView POS monitoring FAILED",
      fields: { checks, failures, alert },
    },
  });
  console.error(JSON.stringify({ ok: false, at, checks, failures, alert, log }, null, 2));
  process.exitCode = 1;
}

await main().catch((error) => {
  console.error(`[monitor] FAILED: ${messageOf(error)}`);
  process.exitCode = 1;
});
