/**
 * Transport for the frozen internal `themeProfiles` enterprise resource.
 *
 * The resource uses `settings.manage`; callers must still treat the response as
 * untrusted configuration and validate it with `validateThemeBundle` before it
 * reaches the builder store. Local storage remains the user-level fallback for
 * light/dark/system preference and for offline/failed requests.
 */

import api from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import type { ThemeBuilderConfig, ThemeLibrary } from "@/store/themeBuilderStore";

/** Scoped theme-config transport lives on the shared API client. */
export {
  fetchThemeConfig,
  saveThemeConfig,
  resetThemeConfig,
  themeConfigScopeKey,
} from "@/lib/api";
export type {
  ThemeConfigScope,
  ThemeConfigSelector,
  ThemeConfigEnvelope,
  ThemeConfigLayers,
  ThemeConfigResult,
  ThemeConfigWriteInput,
} from "@/lib/api";

export const THEME_PROFILE_RESOURCE_KEY = "themeProfiles";
export const THEME_PROFILE_CODE = "theme-designer-workspace";
export const THEME_PROFILE_SCHEMA = "skyview-theme-profile";
export const THEME_PROFILE_VERSION = 1;

export interface ThemeProfilePayload {
  schema: typeof THEME_PROFILE_SCHEMA;
  version: typeof THEME_PROFILE_VERSION;
  config: ThemeBuilderConfig;
  library: ThemeLibrary;
}

export interface ThemeProfileRecord {
  id: string;
  name: string;
  code?: string | null;
  payload: unknown;
  status?: string;
  updatedAt?: string;
}

const RESOURCE_PATH = `/enterprise/resources/${THEME_PROFILE_RESOURCE_KEY}`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function toRecord(value: unknown): ThemeProfileRecord | null {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.name !== "string") {
    return null;
  }
  return {
    id: value.id,
    name: value.name,
    code: typeof value.code === "string" ? value.code : null,
    payload: value.payload,
    status: typeof value.status === "string" ? value.status : undefined,
    updatedAt:
      typeof value.updatedAt === "string"
        ? value.updatedAt
        : value.createdAt && typeof value.createdAt === "string"
          ? value.createdAt
          : undefined,
  };
}

/** Client-side guard only; the backend remains authoritative for permission. */
export function canManageThemeProfiles(): boolean {
  if (typeof window === "undefined") return false;
  const user = useAuthStore.getState().user;
  if (!user) return false;
  if (user.role?.toLowerCase() === "superadmin") return true;
  return Boolean(user.permissions?.includes("settings.manage"));
}

/** Loads the single workspace profile, or null when none has been saved yet. */
export async function fetchThemeProfile(): Promise<ThemeProfileRecord | null> {
  const response = await api.get<{ items?: unknown[] }>(RESOURCE_PATH, {
    params: { search: THEME_PROFILE_CODE, pageSize: 20 },
  });
  const items = Array.isArray(response.data?.items) ? response.data.items : [];
  const profiles = items
    .map(toRecord)
    .filter((item): item is ThemeProfileRecord => item !== null);
  return profiles.find((item) => item.code === THEME_PROFILE_CODE) ?? null;
}

export async function saveThemeProfile(input: {
  id?: string | null;
  name: string;
  payload: ThemeProfilePayload;
}): Promise<ThemeProfileRecord> {
  const body = {
    name: input.name.slice(0, 80) || "Theme workspace",
    code: THEME_PROFILE_CODE,
    payload: input.payload,
    status: "ACTIVE",
  };

  const response = input.id
    ? await api.patch<unknown>(`${RESOURCE_PATH}/${encodeURIComponent(input.id)}`, body)
    : await api.post<unknown>(RESOURCE_PATH, body);
  const record = toRecord(response.data);
  if (!record) throw new Error("Theme profile response was malformed");
  return record;
}
