import fs from "node:fs";
import path from "node:path";
import { APPEARANCE_MODES, LOCALES, DEFAULT_APPEARANCE, DEFAULT_LOCALE } from "@restaurant-pos/configuration";
import {
  printerConnectionSchema,
  publicStartupConfigSchema,
  receiptWidthSchema,
  startupConfigSchema,
  type PublicStartupConfig,
  type StartupConfig
} from "../shared/contract";

export interface StartupConfigOptions {
  isPackaged: boolean;
  env: NodeJS.ProcessEnv;
  userDataPath: string;
}

/** Packaged builds use the deployed Render API; development stays local. */
const DEPLOYED_API_BASE_URL = "https://skyview-all-api.onrender.com/api";

const defaults: StartupConfig = {
  apiBaseUrl: "http://localhost:4000/api",
  theme: DEFAULT_APPEARANCE,
  locale: DEFAULT_LOCALE,
  fullscreen: true,
  offlineEnabled: true,
  autoUpdate: true,
  hardware: {
    receiptWidth: "80mm",
    printerConnection: "native",
    scannerEnabled: false,
    scannerMinLength: 3,
    scannerMaxLength: 128,
    interKeyDelayMs: 200
  }
};

function loopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname === "::1";
}

function httpUrl(value: unknown, loopbackOnly = false): string | undefined {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    if (loopbackOnly && !loopbackHost(url.hostname)) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function booleanValue(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (["1", "true", "yes", "on"].includes(value.toLowerCase())) return true;
    if (["0", "false", "no", "off"].includes(value.toLowerCase())) return false;
  }
  return fallback;
}

function integerValue(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

function readFileConfig(userDataPath: string): Partial<StartupConfig> {
  try {
    const filePath = path.join(userDataPath, "startup.json");
    if (!fs.existsSync(filePath)) return {};
    const parsed = startupConfigSchema.partial().safeParse(JSON.parse(fs.readFileSync(filePath, "utf8")));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

export function resolveStartupConfig(options: StartupConfigOptions): StartupConfig {
  const file = readFileConfig(options.userDataPath);
  const env = options.env;
  const webUrl =
    httpUrl(env.POS_WEB_URL ?? file.webUrl, true) ?? (options.isPackaged ? undefined : "http://localhost:3000/");
  const apiBaseUrl =
    httpUrl(env.POS_API_URL ?? env.POS_API_BASE_URL ?? file.apiBaseUrl) ??
    (options.isPackaged ? DEPLOYED_API_BASE_URL : defaults.apiBaseUrl);
  const updateFeedUrl = httpUrl(env.POS_UPDATE_URL ?? env.POS_UPDATE_FEED_URL ?? file.updateFeedUrl);
  const appearance = env.POS_THEME ?? file.theme;
  const locale = env.POS_LOCALE ?? file.locale;
  const width = receiptWidthSchema.safeParse(env.POS_RECEIPT_WIDTH ?? file.hardware?.receiptWidth);
  const connection = printerConnectionSchema.safeParse(env.POS_PRINTER_CONNECTION ?? file.hardware?.printerConnection);

  return {
    ...(webUrl ? { webUrl } : {}),
    apiBaseUrl,
    theme: APPEARANCE_MODES.includes(appearance as (typeof APPEARANCE_MODES)[number])
      ? (appearance as StartupConfig["theme"])
      : defaults.theme,
    locale: LOCALES.includes(locale as (typeof LOCALES)[number]) ? (locale as StartupConfig["locale"]) : defaults.locale,
    fullscreen: booleanValue(env.POS_FULLSCREEN, file.fullscreen ?? defaults.fullscreen),
    offlineEnabled: booleanValue(env.POS_OFFLINE, file.offlineEnabled ?? defaults.offlineEnabled),
    autoUpdate: booleanValue(env.POS_AUTO_UPDATE, file.autoUpdate ?? defaults.autoUpdate),
    ...(updateFeedUrl ? { updateFeedUrl } : {}),
    hardware: {
      receiptWidth: width.success ? width.data : defaults.hardware.receiptWidth,
      printerConnection: connection.success ? connection.data : defaults.hardware.printerConnection,
      scannerEnabled: booleanValue(
        env.POS_SCANNER_ENABLED,
        file.hardware?.scannerEnabled ?? defaults.hardware.scannerEnabled
      ),
      scannerMinLength: integerValue(
        env.POS_SCANNER_MIN_LENGTH,
        file.hardware?.scannerMinLength ?? defaults.hardware.scannerMinLength,
        1,
        128
      ),
      scannerMaxLength: integerValue(
        env.POS_SCANNER_MAX_LENGTH,
        file.hardware?.scannerMaxLength ?? defaults.hardware.scannerMaxLength,
        1,
        128
      ),
      interKeyDelayMs: integerValue(
        env.POS_SCANNER_KEY_DELAY,
        file.hardware?.interKeyDelayMs ?? defaults.hardware.interKeyDelayMs,
        10,
        5000
      )
    }
  };
}

/** Never send update feed URLs or other internal configuration to the renderer. */
export function sanitizeStartupConfig(config: StartupConfig): PublicStartupConfig {
  const parsed = publicStartupConfigSchema.safeParse(config);
  if (parsed.success) return parsed.data;
  const { updateFeedUrl: _ignored, ...safe } = config;
  return safe;
}
