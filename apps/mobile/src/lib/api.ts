import { createApiClient } from "@restaurant-pos/api-client";
import { Platform } from "react-native";
import { configuredBackendUrl, DEFAULT_LOCAL_BACKEND } from "./backendDiscovery";
import { backendOrigin, isProductionRuntime, isSameBackendOrigin, UNCONFIGURED_BACKEND_URL } from "./backendPolicy";
import { reportBootFailure } from "./bootSafety";
import { secureTokenStorage } from "./secureTokenStorage";

const production = isProductionRuntime(
  (globalThis as typeof globalThis & { __DEV__?: boolean }).__DEV__,
);
const fallbackBaseUrl = production
  ? UNCONFIGURED_BACKEND_URL
  : Platform.OS === "ios"
    ? "http://localhost:4000/api"
    : DEFAULT_LOCAL_BACKEND;

const configuredBaseUrl = configuredBackendUrl() ?? fallbackBaseUrl;

let unauthorizedHandler: (() => void) | null = null;

export const api = createApiClient({
  baseUrl: configuredBaseUrl,
  storage: secureTokenStorage,
  onUnauthorized: () => unauthorizedHandler?.(),
});

type BackendChangeListener = (nextUrl: string, previousUrl: string) => void;
const backendListeners = new Set<BackendChangeListener>();

/** Current backend URL; discovery updates the shared client at runtime. */
export function getApiBaseUrl(): string {
  return api.getBaseUrl();
}

export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

export function onBackendChange(listener: BackendChangeListener): () => void {
  backendListeners.add(listener);
  return () => backendListeners.delete(listener);
}

/**
 * Change the backend and notify subscribers. Tokens and permission grants belong
 * to an origin, so listeners can force re-authentication when it changes.
 */
export function setApiBaseUrl(url: string): boolean {
  const previous = api.getBaseUrl();
  if (previous === url) return false;
  const originChanged = !isSameBackendOrigin(previous, url);
  api.setBaseUrl(url);
  for (const listener of backendListeners) {
    try {
      listener(url, previous);
    } catch (error) {
      reportBootFailure("backend change listener", error);
    }
  }
  if (originChanged && backendOrigin(url) === null) {
    reportBootFailure("backend change", new Error(`Invalid backend URL: ${url}`));
  }
  return originChanged;
}

export { ApiError } from "@restaurant-pos/api-client";
export type { ApiErrorCode } from "@restaurant-pos/api-client";
