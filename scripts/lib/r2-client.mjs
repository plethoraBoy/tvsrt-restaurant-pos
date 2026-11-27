/**
 * Minimal S3-compatible client for Cloudflare R2 using only Node built-ins.
 * No third-party dependency, so GitHub Actions installs stay small and the
 * backup script can be smoke-tested locally without cloud credentials.
 */
import { createHash, createHmac } from "node:crypto";

function sha256Hex(value) {
  return createHash("sha256").update(value).digest("hex");
}

function hmac(key, value) {
  return createHmac("sha256", key).update(value).digest();
}

/** RFC 3986 encoding required by AWS SigV4 (encodeURIComponent leaves !'()* alone). */
function encodeRfc3986(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function canonicalPath(pathname) {
  return pathname.split("/").map(encodeRfc3986).join("/");
}

function canonicalQuery(params) {
  return [...params.entries()]
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => [encodeRfc3986(key), encodeRfc3986(String(value))])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
}

function authorization({ accessKeyId, secretAccessKey, method, url, payloadHash, amzDate, region }) {
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const canonicalHeaders = [
    `host:${url.host}`,
    `x-amz-content-sha256:${payloadHash}`,
    `x-amz-date:${amzDate}`,
    "",
  ].join("\n");
  const canonicalRequest = [
    method,
    canonicalPath(url.pathname),
    canonicalQuery(url.searchParams),
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  return `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
}

function decodeXml(value) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function childText(block, tag) {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`).exec(block);
  return match ? decodeXml(match[1].trim()) : "";
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class R2Client {
  constructor({ accountId, accessKeyId, secretAccessKey, bucket, region = "auto" }) {
    if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
      throw new Error("R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET_NAME are required");
    }
    this.base = `https://${accountId}.r2.cloudflarestorage.com`;
    this.accessKeyId = accessKeyId;
    this.secretAccessKey = secretAccessKey;
    this.bucket = bucket;
    this.region = region;
  }

  objectUrl(key) {
    const encoded = key.split("/").map(encodeRfc3986).join("/");
    return new URL(`${this.base}/${this.bucket}/${encoded}`);
  }

  async request(method, url, body = undefined, attempts = 3) {
    const payload = body ?? Buffer.alloc(0);
    const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
    const payloadHash = sha256Hex(payload);
    const headers = {
      host: url.host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      authorization: authorization({
        accessKeyId: this.accessKeyId,
        secretAccessKey: this.secretAccessKey,
        method,
        url,
        payloadHash,
        amzDate,
        region: this.region,
      }),
    };
    let lastError;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        const response = await fetch(url, {
          method,
          headers,
          body: method === "GET" || method === "HEAD" || method === "DELETE" ? undefined : payload,
        });
        if (response.ok) return response;
        lastError = new Error(`R2 ${method} ${url.pathname} failed: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
        if (response.status < 500 && response.status !== 429) throw lastError;
      } catch (error) {
        lastError = error;
        if (attempt === attempts) break;
      }
      await sleep(500 * 2 ** (attempt - 1));
    }
    throw lastError;
  }

  async put(key, body, contentType = "application/octet-stream") {
    const url = this.objectUrl(key);
    const response = await this.request("PUT", url, body);
    return response.headers.get("etag") ?? "";
  }

  async get(key) {
    const response = await this.request("GET", this.objectUrl(key));
    return Buffer.from(await response.arrayBuffer());
  }

  async delete(key) {
    await this.request("DELETE", this.objectUrl(key));
  }

  async list(prefix, maxKeys = 1000) {
    const url = new URL(`${this.base}/${this.bucket}/`);
    url.searchParams.set("list-type", "2");
    url.searchParams.set("prefix", prefix);
    url.searchParams.set("max-keys", String(maxKeys));
    const response = await this.request("GET", url);
    const xml = await response.text();
    const objects = [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map((match) => ({
      key: childText(match[1], "Key"),
      size: Number(childText(match[1], "Size") || 0),
      lastModified: childText(match[1], "LastModified"),
    }));
    const truncated = /<IsTruncated>true<\/IsTruncated>/.test(xml);
    const nextToken = childText(xml, "NextContinuationToken");
    return { objects, truncated, nextToken };
  }

  async listAll(prefix) {
    const result = [];
    let token = "";
    do {
      const url = new URL(`${this.base}/${this.bucket}/`);
      url.searchParams.set("list-type", "2");
      url.searchParams.set("prefix", prefix);
      url.searchParams.set("max-keys", "1000");
      if (token) url.searchParams.set("continuation-token", token);
      const response = await this.request("GET", url);
      const xml = await response.text();
      result.push(
        ...[...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map((match) => ({
          key: childText(match[1], "Key"),
          size: Number(childText(match[1], "Size") || 0),
          lastModified: childText(match[1], "LastModified"),
        })),
      );
      token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? childText(xml, "NextContinuationToken") : "";
    } while (token);
    return result;
  }
}
