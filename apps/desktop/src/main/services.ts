import path from "node:path";
import { resolveLocale, type Locale } from "@restaurant-pos/shared";
import { resolveStartupConfig, sanitizeStartupConfig } from "../config/startup";
import { BackendProcess, readBackendEnvFile, resolveBackendEnvFilePath } from "./backend-process";
import { DesktopApiClient } from "./api-client";
import { HardwareManager } from "../hardware/manager";
import { OfflineQueue } from "../offline/queue";
import { SyncService } from "../offline/sync";
import { EVENTS } from "../shared/channels";
import type { StartupConfig } from "../shared/contract";
import { SqliteStore } from "../storage/sqlite-store";
import { PreferencesStore } from "../storage/preferences-store";
import { SecureStore } from "../storage/secure-store";
import { subscribeStorageFailures } from "../storage/storage-errors";
import type { ElectronApi } from "../types/electron";
import { AppUpdater } from "./updater";
import { WebAppLoader } from "./web-loader";

export interface DesktopServices {
  startup: StartupConfig;
  backend: BackendProcess;
  api: DesktopApiClient;
  store: SqliteStore;
  secureStore: SecureStore;
  preferences: PreferencesStore;
  queue: OfflineQueue;
  sync: SyncService;
  hardware: HardwareManager;
  updater: AppUpdater;
  webLoader: WebAppLoader;
  getLocale(): Locale;
  setLocale(locale: Locale): Locale;
  broadcast(channel: string, payload: unknown): void;
  dispose(): void;
}

export interface ServiceOptions {
  electron: ElectronApi;
  env: NodeJS.ProcessEnv;
  userDataPath: string;
  resourcesPath: string;
}

export async function createServices(options: ServiceOptions): Promise<DesktopServices> {
  const { electron } = options;
  const startup = resolveStartupConfig({
    isPackaged: electron.app.isPackaged,
    env: options.env,
    userDataPath: options.userDataPath
  });

  // Packaged installs keep DB/JWT/pairing settings in a userData env file so
  // no secret is baked into the installer. The same merged values drive the
  // gateway and the desktop's LAN status page (pairing token display).
  const envFilePath = resolveBackendEnvFilePath(options.env, options.userDataPath);
  const runtimeEnv = { ...options.env, ...readBackendEnvFile(envFilePath) };

  // Own the local gateway here so every consumer below — including the Next
  // standalone server and its `/api` rewrite — sees a live upstream before
  // WebAppLoader resolves. `start()` never rejects; failure is reported via
  // `backend.status()` and the app still opens.
  const backend = new BackendProcess({
    isPackaged: electron.app.isPackaged,
    env: runtimeEnv,
    envFilePath,
    resourcesPath: options.resourcesPath
  });
  // Start in the background: a missing/invalid runtime env file must never
  // delay or block the POS window. Status is reported via app:getLanInfo.
  void backend.start().catch((error) => console.error("[desktop] backend start failed:", error));

  const broadcast = (channel: string, payload: unknown): void => {
    for (const window of electron.BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) window.webContents.send(channel, payload);
    }
  };

  const store = new SqliteStore(
    path.join(options.userDataPath, "pos-desktop.sqlite"),
    path.join(options.userDataPath, "pos-desktop.json"),
  );
  const secureStore = new SecureStore(path.join(options.userDataPath, "pos-secrets.bin"), electron.safeStorage);
  const api = new DesktopApiClient({
    electron,
    baseUrl: startup.apiBaseUrl,
    tokenProvider: () => secureStore.getTokens(),
    setTokens: (tokens) => secureStore.setTokens(tokens),
    clearTokens: () => secureStore.clear(),
  });
  const preferences = new PreferencesStore(store);
  const queue = new OfflineQueue(store);

  const CACHE_ENDPOINTS: Record<string, string> = {
    menu: "/menu-items",
    categories: "/categories",
    customers: "/customers",
    tax: "/payments/tax-configs",
    users: "/users",
  };
  let cacheTimer: NodeJS.Timeout | null = null;
  async function refreshOfflineCache(): Promise<void> {
    if (!electron.net.isOnline()) return;
    for (const [key, path] of Object.entries(CACHE_ENDPOINTS)) {
      try {
        const result = await api.request({ method: "GET", path });
        if (result.ok) store.update((data) => {
          data.cache[key] = result.data;
        });
      } catch (error) {
        console.error(`[desktop] cache refresh failed for ${key}:`, error);
      }
    }
  }
  void refreshOfflineCache().catch((error) => console.error("[desktop] cache refresh failed:", error));
  cacheTimer = setInterval(() => {
    void refreshOfflineCache().catch((error) => console.error("[desktop] cache refresh failed:", error));
  }, 15 * 60_000);
  if (typeof cacheTimer.unref === "function") cacheTimer.unref();

  let currentLocale = resolveLocale(preferences.get().locale ?? startup.locale);
  const getLocale = (): Locale => currentLocale;
  const setLocale = (locale: Locale): Locale => {
    const next = resolveLocale(locale);
    currentLocale = next;
    preferences.set({ ...preferences.get(), locale: next });
    hardware.setLocale(next);
    sync.setLocale(next);
    updater.setLocale(next);
    return next;
  };

  const hardware = new HardwareManager({
    browserWindow: electron.BrowserWindow,
    receiptWidth: startup.hardware.receiptWidth,
    locale: currentLocale,
    scanner: {
      enabled: startup.hardware.scannerEnabled,
      minLength: startup.hardware.scannerMinLength,
      maxLength: startup.hardware.scannerMaxLength,
      interKeyDelayMs: startup.hardware.interKeyDelayMs
    }
  });

  let sync: SyncService;
  sync = new SyncService({
    queue,
    api,
    locale: currentLocale,
    isOnline: () => electron.net.isOnline(),
    onStatus: (status) => broadcast(EVENTS.syncStatus, status)
  });

  const updater = new AppUpdater({
    enabled: startup.autoUpdate,
    isPackaged: electron.app.isPackaged,
    locale: currentLocale,
    ...(startup.updateFeedUrl ? { feedUrl: startup.updateFeedUrl } : {}),
    onStatus: (status) => broadcast(EVENTS.updateStatus, status)
  });

  const webLoader = new WebAppLoader({
    isPackaged: electron.app.isPackaged,
    config: startup,
    resourcesPath: options.resourcesPath,
    env: runtimeEnv,
    locale: getLocale
  });

  preferences.subscribe((value) => {
    const next = resolveLocale(value.locale);
    if (next !== currentLocale) {
      currentLocale = next;
      hardware.setLocale(next);
      sync.setLocale(next);
      updater.setLocale(next);
    }
    broadcast(EVENTS.preferencesChanged, value);
  });
  queue.subscribe(() => {
    broadcast(EVENTS.queueChanged, undefined);
    broadcast(EVENTS.syncStatus, sync.status());
  });
  hardware.subscribe((status) => broadcast(EVENTS.hardwareStatus, status));
  subscribeStorageFailures((failure) => {
    console.error(`[desktop] ${failure.scope} storage failure (${failure.key}):`, failure.message);
    broadcast(EVENTS.storageError, {
      failedOperations: failure.sequence,
      scope: failure.scope,
      lastError: failure.message
    });
  });

  if (startup.offlineEnabled) sync.start();

  // Touch the sanitizer here so accidental secret additions are caught during startup.
  sanitizeStartupConfig(startup);

  return {
    startup,
    backend,
    api,
    store,
    secureStore,
    preferences,
    queue,
    sync,
    hardware,
    updater,
    webLoader,
    getLocale,
    setLocale,
    broadcast,
    dispose() {
      sync.stop();
      if (cacheTimer) clearInterval(cacheTimer);
      cacheTimer = null;
      backend.stop();
      store.close();
    }
  };
}
