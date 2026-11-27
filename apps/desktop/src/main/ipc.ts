import { z } from "zod";
import { resolveLocale, translate } from "@restaurant-pos/shared";
import { preferencesSchema } from "@restaurant-pos/validation";
import { APP_NAME } from "./brand";
import { CHANNELS, EVENTS } from "../shared/channels";
import {
  apiRequestSchema,
  apiResponseSchema,
  appInfoSchema,
  authTokensSchema,
  cacheGetSchema,
  cacheSetSchema,
  customerDisplaySchema,
  drawerSchema,
  hardwareStatusSchema,
  kitchenTicketSchema,
  lanInfoSchema,
  localeRequestSchema,
  noPayloadSchema,
  openExternalSchema,
  publicStartupConfigSchema,
  queueOperationSchema,
  queueRemoveSchema,
  queueRetrySchema,
  receiptSchema,
  scannerConfigSchema,
  scannerReportSchema,
  serializedOfflineOperationSchema,
  shortcutBindingsSchema,
  storageStatusSchema,
  syncStatusSchema,
  updateStatusSchema,
  type HardwareStatusView,
  type IpcFailure,
  type IpcResult
} from "../shared/contract";
import { sanitizeStartupConfig } from "../config/startup";
import { getLastStorageFailure, getStorageFailureSequence } from "../storage/storage-errors";
import type { ElectronApi } from "../types/electron";
import { safeExternalUrl } from "./navigation";
import type { DesktopServices } from "./services";
import { DESKTOP_SHORTCUT_BINDINGS } from "./shortcuts";

interface Validator<T> {
  safeParse(data: unknown):
    | { success: true; data: T }
    | { success: false; error: { issues: Array<{ message: string; path: readonly PropertyKey[] }> } };
}

class HandlerError extends Error {
  constructor(
    readonly code: IpcFailure["error"]["code"],
    message: string
  ) {
    super(message);
  }
}

function success<T>(data: T): IpcResult<T> {
  return { ok: true, data };
}

function failure(code: IpcFailure["error"]["code"], message: string, issues?: string[]): IpcResult<never> {
  return { ok: false, error: { code, message, ...(issues && issues.length ? { issues } : {}) } };
}

function currentLocale(services: DesktopServices) {
  if (typeof services.getLocale === "function") return services.getLocale();
  return resolveLocale(services.preferences?.get?.().locale ?? services.startup?.locale);
}

function messageFromError(error: unknown, locale: ReturnType<typeof currentLocale>): string {
  // HandlerError messages are already catalog-driven. Raw native/Zod errors are
  // deliberately masked so Tamil UI never receives English implementation text.
  if (error instanceof HandlerError) return error.message;
  return translate(locale, "desktop.ipc.unexpectedFailure");
}

function formatIssues(issues: Array<{ message: string; path: readonly PropertyKey[] }>): string[] {
  return issues
    .map((issue) => `${issue.path.map(String).join(".") || "value"}: ${issue.message}`)
    .slice(0, 20);
}

/** Registers only explicitly listed channels; every request is Zod-validated. */
export function registerIpcHandlers(electron: ElectronApi, services: DesktopServices): void {
  const { ipcMain } = electron;

  const register = <TRequest, TResponse>(
    channel: string,
    request: Validator<TRequest>,
    response: Validator<TResponse> | null,
    handler: (input: TRequest) => TResponse | Promise<TResponse>
  ): void => {
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, async (_event, raw: unknown) => {
      const locale = currentLocale(services);
      const parsed = request.safeParse(raw);
      if (!parsed.success) {
        return failure(
          "VALIDATION_ERROR",
          translate(locale, "desktop.ipc.invalidRequest"),
          formatIssues(parsed.error.issues)
        );
      }
      try {
        const result = await handler(parsed.data);
        if (response) {
          const checked = response.safeParse(result);
          if (!checked.success) {
            return failure(
              "INTERNAL_ERROR",
              translate(locale, "desktop.ipc.invalidResponse"),
              formatIssues(checked.error.issues)
            );
          }
          return success(checked.data);
        }
        return success(result);
      } catch (error) {
        const code = error instanceof HandlerError ? error.code : "INTERNAL_ERROR";
        return failure(code, messageFromError(error, locale));
      }
    });
  };

  // All renderer HTTP traffic goes through the main-process API client. Tokens
  // stay in safeStorage and the renderer only receives validated JSON results.
  register(CHANNELS.apiRequest, apiRequestSchema, apiResponseSchema, (input) =>
    services.api.request(input)
  );

  register(CHANNELS.appGetInfo, noPayloadSchema, appInfoSchema, () => ({
    name: electron.app?.name || APP_NAME,
    version: electron.app.getVersion(),
    platform: process.platform,
    electronVersion: process.versions.electron ?? "unknown",
    chromeVersion: process.versions.chrome ?? "unknown",
    nodeVersion: process.versions.node,
    isPackaged: electron.app.isPackaged
  }));

  register(CHANNELS.appGetStartupConfig, noPayloadSchema, publicStartupConfigSchema, () =>
    sanitizeStartupConfig(services.startup)
  );

  register(CHANNELS.appGetStorageStatus, noPayloadSchema, storageStatusSchema, () => {
    const last = getLastStorageFailure();
    return {
      failedOperations: getStorageFailureSequence(),
      ...(last ? { scope: last.scope, lastError: last.message } : {})
    };
  });

  // Only the configured pairing token and process status are exposed — never
  // database secrets. Older harnesses without a backend manager keep their
  // previous response shape.
  register(CHANNELS.appGetLanInfo, noPayloadSchema, lanInfoSchema, () => {
    const info = services.webLoader.getLanInfo();
    return services.backend ? { ...info, backendStatus: services.backend.status() } : info;
  });

  register(CHANNELS.appOpenExternal, openExternalSchema, null, ({ url }) => {
    if (!safeExternalUrl(url)) {
      throw new HandlerError("VALIDATION_ERROR", translate(currentLocale(services), "desktop.ipc.externalUrlNotAllowed"));
    }
    return void electron.shell.openExternal(url).catch(() => undefined);
  });

  register(CHANNELS.preferencesGet, noPayloadSchema, preferencesSchema, () => services.preferences.get());
  register(CHANNELS.preferencesSet, preferencesSchema, preferencesSchema, (value) =>
    services.preferences.set(value)
  );
  register(CHANNELS.localeSet, localeRequestSchema, localeRequestSchema, ({ locale }) => ({
    locale: services.setLocale(locale)
  }));

  register(CHANNELS.cacheGet, cacheGetSchema, null, ({ key }) => services.store.getSnapshot().cache[key] ?? null);
  register(CHANNELS.cacheSet, cacheSetSchema, null, ({ key, value }) => {
    const serialized = JSON.stringify(value);
    if (serialized !== undefined && serialized.length > 1_000_000) {
      throw new HandlerError(
        "VALIDATION_ERROR",
        translate(currentLocale(services), "desktop.ipc.cachePayloadTooLarge")
      );
    }
    services.store.update((data) => {
      data.cache[key] = value;
    });
    services.broadcast(EVENTS.cacheChanged, key);
  });

  register(CHANNELS.queueEnqueue, queueOperationSchema, serializedOfflineOperationSchema, (operation) =>
    services.queue.enqueue(operation)
  );
  register(CHANNELS.queueList, noPayloadSchema, z.array(serializedOfflineOperationSchema), () =>
    services.queue.list()
  );
  register(CHANNELS.queueRemove, queueRemoveSchema, null, ({ id }) => services.queue.remove(id));
  register(CHANNELS.queueClear, noPayloadSchema, null, () => services.queue.clear());
  register(CHANNELS.queueRetry, queueRetrySchema, null, ({ id }) => services.queue.retry(id));

  register(CHANNELS.syncGetStatus, noPayloadSchema, syncStatusSchema, () => services.sync.status());
  register(CHANNELS.syncTrigger, noPayloadSchema, syncStatusSchema, () => services.sync.trigger());

  // Renderer can discover the native bindings; actual key events arrive as
  // validated `EVENTS.desktopShortcut` broadcasts from the window listener.
  register(CHANNELS.shortcutGetBindings, noPayloadSchema, shortcutBindingsSchema, () => DESKTOP_SHORTCUT_BINDINGS);

  register(CHANNELS.hardwareGetStatus, noPayloadSchema, hardwareStatusSchema, () => services.hardware.getStatus());

  const hardwareResult = async (operation: { ok: boolean; status: HardwareStatusView; detail?: string }) => {
    if (!operation.ok) {
      throw new HandlerError(
        "UNAVAILABLE",
        operation.detail ?? translate(currentLocale(services), "desktop.ipc.hardwareOperationFailed")
      );
    }
    return operation.status;
  };

  register(CHANNELS.hardwarePrintReceipt, receiptSchema, hardwareStatusSchema, async (receipt) =>
    hardwareResult(await services.hardware.printReceipt(receipt))
  );
  register(CHANNELS.hardwarePrintKitchenTicket, kitchenTicketSchema, hardwareStatusSchema, async (ticket) =>
    hardwareResult(await services.hardware.printKitchenTicket(ticket))
  );
  register(CHANNELS.hardwareOpenDrawer, drawerSchema, hardwareStatusSchema, async (drawer) =>
    hardwareResult(await services.hardware.openDrawer(drawer))
  );
  register(CHANNELS.hardwareCustomerDisplay, customerDisplaySchema, hardwareStatusSchema, async (message) =>
    hardwareResult(await services.hardware.showCustomerMessage(message))
  );
  register(CHANNELS.hardwareConfigureScanner, scannerConfigSchema, hardwareStatusSchema, (config) =>
    services.hardware.configureScanner(config)
  );

  // Scanner reports are one-way preload notifications, not request/response calls.
  const scannerListener = (event: unknown, raw: unknown): void => {
    const parsed = scannerReportSchema.safeParse(raw);
    if (!parsed.success) return;
    const scan = services.hardware.reportScan(parsed.data);
    if (scan) services.broadcast(EVENTS.scannerScan, scan);
  };
  ipcMain.removeListener(CHANNELS.scannerReport, scannerListener);
  ipcMain.on(CHANNELS.scannerReport, scannerListener);

  register(CHANNELS.authSetTokens, authTokensSchema, null, (tokens) => {
    if (!services.secureStore.setTokens(tokens)) {
      throw new HandlerError(
        "UNAVAILABLE",
        translate(currentLocale(services), "desktop.ipc.secureStorageUnavailable")
      );
    }
  });
  register(CHANNELS.authClearTokens, noPayloadSchema, null, () => {
    if (!services.secureStore.clear()) {
      throw new HandlerError(
        "UNAVAILABLE",
        translate(currentLocale(services), "desktop.ipc.secureStorageUnavailable")
      );
    }
  });
  register(CHANNELS.authHasTokens, noPayloadSchema, z.boolean(), () => services.secureStore.hasTokens());

  register(CHANNELS.updateGetStatus, noPayloadSchema, updateStatusSchema, () => services.updater.getStatus());
  register(CHANNELS.updateCheck, noPayloadSchema, updateStatusSchema, () => services.updater.check());
  register(CHANNELS.updateDownload, noPayloadSchema, updateStatusSchema, () => services.updater.download());
  register(CHANNELS.updateInstall, noPayloadSchema, null, () => services.updater.install());
}
