import { LOCALE_STORAGE_KEY, resolveLocale, translate, type Locale } from "@restaurant-pos/shared";
import { CHANNELS, EVENTS } from "../shared/channels";
import type {
  ApiRequest,
  ApiResponse,
  AppInfo,
  AuthTokensInput,
  CustomerDisplayInput,
  DrawerRequest,
  HardwareStatusView,
  IpcResult,
  KitchenTicketRequest,
  LanInfo,
  PreferencesInput,
  PublicStartupConfig,
  QueueOperationRequest,
  ReceiptRequest,
  ScannerConfigRequest,
  ScannerReportInput,
  SerializedOfflineOperation,
  ShortcutBinding,
  ShortcutEvent,
  StorageStatusView,
  SyncStatusView,
  UpdateStatusView
} from "../shared/contract";
import type { DesktopApi, Unsubscribe } from "../shared/renderer-api";
import { loadElectron } from "../types/electron";
import { startWebAuthMirror } from "./auth-mirror";

const { contextBridge, ipcRenderer } = loadElectron();

/** Preload failures must use the renderer's current language, even offline. */
function rendererLocale(): Locale {
  try {
    return resolveLocale(
      typeof localStorage === "undefined" ? undefined : localStorage.getItem(LOCALE_STORAGE_KEY),
    );
  } catch {
    return "en";
  }
}

async function invoke<T>(channel: string, payload?: unknown): Promise<T> {
  const result = (await ipcRenderer.invoke(channel, payload)) as IpcResult<T> | undefined;
  if (!result || typeof result !== "object" || !("ok" in result)) {
    throw new Error(translate(rendererLocale(), "desktop.ipc.invalidPreloadResponse"));
  }
  if (!result.ok) {
    const error = new Error(result.error.message) as Error & { code?: string; issues?: string[] };
    error.code = result.error.code;
    error.issues = result.error.issues;
    throw error;
  }
  return result.data;
}

function subscribe<T>(channel: string, listener: (payload: T) => void): Unsubscribe {
  const wrapped = (_event: unknown, ...args: unknown[]): void => listener(args[0] as T);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

type CacheKey = "menu" | "floors" | "orders" | "settings";

interface ScannerObserverOptions {
  enabled: boolean;
  minLength: number;
  maxLength: number;
  interKeyDelayMs: number;
}

const scannerOptions: ScannerObserverOptions = {
  enabled: false,
  minLength: 3,
  maxLength: 128,
  interKeyDelayMs: 200
};

function applyScannerOptions(config: Partial<ScannerObserverOptions>): void {
  if (typeof config.enabled === "boolean") scannerOptions.enabled = config.enabled;
  if (typeof config.minLength === "number") scannerOptions.minLength = config.minLength;
  if (typeof config.maxLength === "number") scannerOptions.maxLength = config.maxLength;
  if (typeof config.interKeyDelayMs === "number") scannerOptions.interKeyDelayMs = config.interKeyDelayMs;
}

const api: DesktopApi = {
  api: {
    request: (input) => invoke<ApiResponse>(CHANNELS.apiRequest, input),
  },
  app: {
    getInfo: () => invoke<AppInfo>(CHANNELS.appGetInfo),
    getStartupConfig: () => invoke<PublicStartupConfig>(CHANNELS.appGetStartupConfig),
    getStorageStatus: () => invoke<StorageStatusView>(CHANNELS.appGetStorageStatus),
    // Validated `LanInfo` now carries the backend process status alongside the
    // LAN origin; no secret/key material is crossed through this bridge.
    getLanInfo: () => invoke<LanInfo>(CHANNELS.appGetLanInfo),
    onStorageError: (listener) => subscribe<StorageStatusView>(EVENTS.storageError, listener),
    openExternal: (url) => invoke<void>(CHANNELS.appOpenExternal, { url })
  },
  preferences: {
    get: () => invoke<PreferencesInput>(CHANNELS.preferencesGet),
    set: (value) => invoke<PreferencesInput>(CHANNELS.preferencesSet, value),
    onChange: (listener) => subscribe<PreferencesInput>(EVENTS.preferencesChanged, listener)
  },
  locale: {
    set: (locale) => invoke<Locale>(CHANNELS.localeSet, { locale })
  },
  cache: {
    get: (key: CacheKey) => invoke<unknown>(CHANNELS.cacheGet, { key }),
    set: (key: CacheKey, value: unknown) => invoke<void>(CHANNELS.cacheSet, { key, value }),
    onChange: (listener) => subscribe<CacheKey>(EVENTS.cacheChanged, listener)
  },
  offline: {
    enqueue: (operation) => invoke<SerializedOfflineOperation>(CHANNELS.queueEnqueue, operation),
    list: () => invoke<SerializedOfflineOperation[]>(CHANNELS.queueList),
    remove: (id) => invoke<void>(CHANNELS.queueRemove, { id }),
    clear: () => invoke<void>(CHANNELS.queueClear),
    retry: (id) => invoke<void>(CHANNELS.queueRetry, { ...(id ? { id } : {}) }),
    onChange: (listener) => subscribe<void>(EVENTS.queueChanged, listener)
  },
  hardware: {
    getStatus: () => invoke<HardwareStatusView>(CHANNELS.hardwareGetStatus),
    printReceipt: (receipt: ReceiptRequest) => invoke<HardwareStatusView>(CHANNELS.hardwarePrintReceipt, receipt),
    printKitchenTicket: (ticket: KitchenTicketRequest) =>
      invoke<HardwareStatusView>(CHANNELS.hardwarePrintKitchenTicket, ticket),
    openDrawer: (options?: DrawerRequest) =>
      invoke<HardwareStatusView>(CHANNELS.hardwareOpenDrawer, options ?? {}),
    showCustomerDisplay: (message: CustomerDisplayInput) =>
      invoke<HardwareStatusView>(CHANNELS.hardwareCustomerDisplay, message),
    configureScanner: async (config: ScannerConfigRequest) => {
      const status = await invoke<HardwareStatusView>(CHANNELS.hardwareConfigureScanner, config);
      applyScannerOptions(config);
      return status;
    },
    onStatus: (listener) => subscribe<HardwareStatusView>(EVENTS.hardwareStatus, listener)
  },
  scanner: {
    onScan: (listener) => subscribe<ScannerReportInput>(EVENTS.scannerScan, listener)
  },
  shortcuts: {
    getBindings: () => invoke<ShortcutBinding[]>(CHANNELS.shortcutGetBindings),
    onShortcut: (listener) => subscribe<ShortcutEvent>(EVENTS.desktopShortcut, listener)
  },
  sync: {
    getStatus: () => invoke<SyncStatusView>(CHANNELS.syncGetStatus),
    trigger: () => invoke<SyncStatusView>(CHANNELS.syncTrigger),
    onStatus: (listener) => subscribe<SyncStatusView>(EVENTS.syncStatus, listener)
  },
  auth: {
    setTokens: (tokens: AuthTokensInput) => invoke<void>(CHANNELS.authSetTokens, tokens),
    clearTokens: () => invoke<void>(CHANNELS.authClearTokens),
    hasTokens: () => invoke<boolean>(CHANNELS.authHasTokens)
  },
  updater: {
    getStatus: () => invoke<UpdateStatusView>(CHANNELS.updateGetStatus),
    check: () => invoke<UpdateStatusView>(CHANNELS.updateCheck),
    download: () => invoke<UpdateStatusView>(CHANNELS.updateDownload),
    install: () => invoke<void>(CHANNELS.updateInstall),
    onStatus: (listener) => subscribe<UpdateStatusView>(EVENTS.updateStatus, listener)
  }
};

contextBridge.exposeInMainWorld("posDesktop", api as unknown as Record<string, unknown>);

// Keep the encrypted main-process token store aligned with the web session
// that the renderer already owns under localStorage's user/accessToken/refreshToken.
startWebAuthMirror(api.auth);

// The main process reports startup settings before any window content is loaded.
void api.app
  .getStartupConfig()
  .then((config) => applyScannerOptions(config.hardware))
  .catch(() => undefined);

/** Keyboard-wedge scanner observer. It never prevents default, so focus still receives input. */
if (typeof document !== "undefined") {
  let buffer = "";
  let lastKeyAt = 0;

  document.addEventListener(
    "keydown",
    (event) => {
      if (!scannerOptions.enabled) return;
      const now = Date.now();
      if (event.key === "Enter") {
        if (buffer.length >= scannerOptions.minLength) {
          const report: ScannerReportInput = {
            code: buffer,
            source: "keyboard-wedge",
            at: new Date(now).toISOString()
          };
          ipcRenderer.send(CHANNELS.scannerReport, report);
        }
        buffer = "";
        lastKeyAt = 0;
        return;
      }
      if (event.key.length === 1 && event.key.trim() !== "") {
        if (now - lastKeyAt > scannerOptions.interKeyDelayMs) buffer = "";
        buffer = `${buffer}${event.key}`.slice(-scannerOptions.maxLength);
        lastKeyAt = now;
      } else {
        buffer = "";
        lastKeyAt = 0;
      }
    },
    true
  );
}
