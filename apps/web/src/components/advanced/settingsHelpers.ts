import { translate, type Locale } from "@restaurant-pos/shared";
import type { SettingRecord } from "./types";
import { asArray, isRecord, toText } from "./utils";

export type JsonParseErrorCode = "required" | "invalid";

export type JsonParseResult =
  | { ok: true; value: unknown }
  | { ok: false; error: JsonParseErrorCode };

/** Labels come from the shared catalog; parser internals are never surfaced. */
export function jsonErrorLabel(code: JsonParseErrorCode, locale: string): string {
  return translate(
    locale as Locale,
    code === "required" ? "validation.json.required" : "validation.json.invalid",
  );
}

/** Strict JSON validation for the settings editor. */
export function parseJsonValue(raw: string): JsonParseResult {
  const text = raw.trim();
  if (!text) return { ok: false, error: "required" };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, error: "invalid" };
  }
}

/** Server values are often JSON strings; show them as editable JSON text. */
export function serializeSettingValue(value: unknown): string {
  if (value === undefined) return "null";
  try {
    return JSON.stringify(value, null, 2) ?? "null";
  } catch {
    return "null";
  }
}

function decodeValue(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

function fromItem(item: unknown): SettingRecord | null {
  if (!isRecord(item)) return null;
  const key = toText(item.key ?? item.settingKey ?? item.name).trim();
  if (!key) return null;
  const value = item.value ?? item.settingValue ?? item.data;
  return {
    key,
    value: decodeValue(value),
    updatedAt: toText(item.updatedAt) || undefined,
  };
}

/** Handles `Setting[]`, `{ data: Setting[] }` and `{ KEY: value }` responses. */
export function normalizeSettingsResponse(data: unknown): SettingRecord[] {
  const list = asArray(data);
  if (list.length > 0) {
    return list
      .map(fromItem)
      .filter((record): record is SettingRecord => record !== null)
      .sort((left, right) => left.key.localeCompare(right.key));
  }

  if (!isRecord(data)) return [];
  const source = isRecord(data.data) ? data.data : data;
  if (Array.isArray(source.settings)) return normalizeSettingsResponse(source.settings);
  if (Array.isArray(source.values)) return normalizeSettingsResponse(source.values);

  return Object.entries(source)
    .filter(([key, value]) => key !== "data" && value !== undefined && value !== null)
    .map(([key, value]) => ({ key, value: decodeValue(value) }))
    .sort((left, right) => left.key.localeCompare(right.key));
}

export function findSetting(settings: SettingRecord[], key: string): SettingRecord | undefined {
  return settings.find((setting) => setting.key === key);
}
