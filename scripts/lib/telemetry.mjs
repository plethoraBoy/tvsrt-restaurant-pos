/**
 * Small Better Stack HTTP ingest helper for the monitoring script.
 *
 * Node built-ins only (fetch). Every value that could contain a credential,
 * URL, JWT or password is redacted before it is serialized into a log event.
 * Nothing here throws: telemetry must never be the reason a health check
 * reports the wrong result.
 */

const REDACTED = "[REDACTED]";

/** Redact secrets from an arbitrary string before it is logged or shipped. */
export function redact(text) {
  if (typeof text !== "string") return text;
  let out = text;

  // Connection strings and URLs can embed user:password@host.
  out = out.replace(
    /\b(?:https?|wss?|postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^\s"'<>)\]]+/gi,
    "[URL_REDACTED]",
  );
  // JSON Web Tokens.
  out = out.replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[JWT_REDACTED]");
  // Authorization header values.
  out = out.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, `$1 ${REDACTED}`);
  // key=value and "key": "value" pairs for well-known sensitive keys.
  out = out.replace(
    /((?:["']?)(?:authorization|cookie|set-cookie|access[-_]?token|refresh[-_]?token|token|secret|password|passwd|pwd|api[-_]?key|access[-_]?key|secret[-_]?access[-_]?key|private[-_]?key|client[-_]?secret)(?:["']?)\s*[:=]\s*)(["']?)([^"'\s,;}]+)(\2)/gi,
    (_match, head, quote, _value, closing) => `${head}${quote}${REDACTED}${closing}`,
  );
  return out;
}

/** Recursively redact every string in a plain object/array. */
export function redactDeep(value) {
  if (typeof value === "string") return redact(value);
  if (Array.isArray(value)) return value.map((item) => redactDeep(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redactDeep(item)]));
  }
  return value;
}

/**
 * POST a JSON notification. Returns a status object; never throws.
 */
export async function postJson(url, payload, timeoutMs = 10000) {
  if (!url) return { sent: false, reason: "not configured" };
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(redactDeep(payload)),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return { sent: false, reason: `HTTP ${response.status}` };
    return { sent: true, status: response.status };
  } catch (error) {
    return { sent: false, reason: redact(error instanceof Error ? error.message : String(error)) };
  }
}

/**
 * Send a structured log event to a Better Stack HTTP source.
 *
 * `host` may be a full URL (https://in.logs.betterstack.com) or a bare host.
 * `sourceToken` is sent only in the Authorization header and is never logged.
 */
export async function sendBetterStackLog({ host, sourceToken, event = {}, timeoutMs = 10000 }) {
  if (!host || !sourceToken) return { sent: false, reason: "not configured" };
  const endpoint = /^https?:\/\//i.test(host) ? host : `https://${host}`;
  const payload = {
    ...redactDeep(event.fields || {}),
    dt: typeof event.dt === "string" ? event.dt : new Date().toISOString(),
    level: typeof event.level === "string" ? event.level : "info",
    message: redact(event.message || "SkyView POS monitoring event"),
  };
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${sourceToken}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return { sent: false, reason: `HTTP ${response.status}` };
    return { sent: true, status: response.status };
  } catch (error) {
    return { sent: false, reason: redact(error instanceof Error ? error.message : String(error)) };
  }
}
