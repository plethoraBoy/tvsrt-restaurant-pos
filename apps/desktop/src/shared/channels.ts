/** Explicit IPC allowlist. No generic filesystem or shell channels are exposed. */
export const CHANNELS = {
  appGetInfo: "app:getInfo",
  appGetStartupConfig: "app:getStartupConfig",
  appGetStorageStatus: "app:getStorageStatus",
  appGetLanInfo: "app:getLanInfo",
  appOpenExternal: "app:openExternal",
  apiRequest: "api:request",

  preferencesGet: "preferences:get",
  preferencesSet: "preferences:set",
  localeSet: "locale:set",

  cacheGet: "cache:get",
  cacheSet: "cache:set",

  queueEnqueue: "queue:enqueue",
  queueList: "queue:list",
  queueRemove: "queue:remove",
  queueClear: "queue:clear",
  queueRetry: "queue:retry",

  syncGetStatus: "sync:getStatus",
  syncTrigger: "sync:trigger",

  shortcutGetBindings: "shortcut:getBindings",

  hardwareGetStatus: "hardware:getStatus",
  hardwarePrintReceipt: "hardware:printReceipt",
  hardwarePrintKitchenTicket: "hardware:printKitchenTicket",
  hardwareOpenDrawer: "hardware:openDrawer",
  hardwareCustomerDisplay: "hardware:customerDisplay",
  hardwareConfigureScanner: "hardware:configureScanner",

  scannerReport: "scanner:report",

  authSetTokens: "auth:setTokens",
  authClearTokens: "auth:clearTokens",
  authHasTokens: "auth:hasTokens",

  updateGetStatus: "update:getStatus",
  updateCheck: "update:check",
  updateDownload: "update:download",
  updateInstall: "update:install"
} as const;

export const EVENTS = {
  hardwareStatus: "event:hardware-status",
  syncStatus: "event:sync-status",
  scannerScan: "event:scanner-scan",
  desktopShortcut: "event:desktop-shortcut",
  preferencesChanged: "event:preferences-changed",
  queueChanged: "event:queue-changed",
  cacheChanged: "event:cache-changed",
  storageError: "event:storage-error",
  updateStatus: "event:update-status"
} as const;

export type Channel = (typeof CHANNELS)[keyof typeof CHANNELS];
export type EventName = (typeof EVENTS)[keyof typeof EVENTS];
