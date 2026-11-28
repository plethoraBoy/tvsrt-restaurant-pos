import { z } from "zod";
import { APPEARANCE_MODES, LOCALES } from "@restaurant-pos/configuration";
import { SYNC_STATUSES } from "@restaurant-pos/types";
import {
  createOrderSchema,
  preferencesSchema,
  recordPaymentSchema,
  stockAdjustmentSchema,
  tableStatusSchema,
  updateOrderStatusSchema
} from "@restaurant-pos/validation";

export { preferencesSchema };

export const noPayloadSchema = z.undefined().optional();
export const localeRequestSchema = z.object({ locale: z.enum(LOCALES) });

export const idempotencyKeySchema = z.string().uuid("validation.idempotency.invalid");
export const receiptWidthSchema = z.enum(["58mm", "80mm"]);
export const printerConnectionSchema = z.enum(["native", "usb", "bluetooth", "network"]);

export const startupConfigSchema = z.object({
  webUrl: z.string().url().optional(),
  apiBaseUrl: z.string().url(),
  theme: z.enum(APPEARANCE_MODES),
  locale: z.enum(LOCALES),
  fullscreen: z.boolean(),
  offlineEnabled: z.boolean(),
  autoUpdate: z.boolean(),
  updateFeedUrl: z.string().url().optional(),
  hardware: z.object({
    receiptWidth: receiptWidthSchema,
    printerConnection: printerConnectionSchema,
    scannerEnabled: z.boolean(),
    scannerMinLength: z.number().int().min(1).max(128),
    scannerMaxLength: z.number().int().min(1).max(128),
    interKeyDelayMs: z.number().int().min(10).max(5000)
  })
});

export const publicStartupConfigSchema = startupConfigSchema.omit({ updateFeedUrl: true });

export const appInfoSchema = z.object({
  name: z.string().min(1),
  version: z.string().min(1),
  platform: z.string().min(1),
  electronVersion: z.string().min(1),
  chromeVersion: z.string().min(1),
  nodeVersion: z.string().min(1),
  isPackaged: z.boolean()
});

export const apiRequestMethodSchema = z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]);
export const apiRequestSchema = z.object({
  method: apiRequestMethodSchema,
  path: z.string().startsWith("/").max(2048),
  query: z.record(z.string(), z.string()).optional(),
  body: z.unknown().optional(),
  idempotencyKey: z.string().uuid().optional()
});
export const apiErrorSchema = z.object({
  status: z.number().int(),
  code: z.string().min(1),
  message: z.string().min(1)
});
export const apiResponseSchema = z.object({
  status: z.number().int(),
  ok: z.boolean(),
  data: z.unknown().optional(),
  error: apiErrorSchema.optional()
});

export type ApiRequest = z.infer<typeof apiRequestSchema>;
export type ApiResponse = z.infer<typeof apiResponseSchema>;

export const storageStatusSchema = z.object({
  failedOperations: z.number().int().min(0),
  scope: z.enum(["local", "secure"]).optional(),
  lastError: z.string().optional()
});

/** Lifecycle of the desktop-managed local backend process. */
export const BACKEND_STATUSES = ["running", "starting", "failed", "stopped"] as const;
export const backendStatusSchema = z.enum(BACKEND_STATUSES);

/**
 * LAN pairing details for the mobile app; never sourced from DB secrets.
 * `backendStatus` is optional so older bridges/fixtures stay valid; the real
 * `app:getLanInfo` handler always fills it from the managed backend.
 */
export const lanInfoSchema = z.object({
  url: z.string().max(2048),
  ip: z.string().max(64),
  port: z.number().int().min(1024).max(65535),
  pairingToken: z.string().max(8192),
  status: z.enum(["running", "no-lan"]),
  interfaceName: z.string().max(256),
  backendStatus: backendStatusSchema.optional(),
  /** Which API the desktop uses: deployed Render API or managed local gateway. */
  backendMode: z.enum(["prod", "local"]).optional()
});

export const openExternalSchema = z.object({
  url: z.string().url().max(2048)
});

export const cacheKeySchema = z.enum([
  "menu",
  "floors",
  "orders",
  "settings",
  "categories",
  "customers",
  "tax",
  "users",
]);
export const cacheGetSchema = z.object({ key: cacheKeySchema });
export const cacheSetSchema = z.object({ key: cacheKeySchema, value: z.unknown() });

export const queueOperationSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("CREATE_ORDER"), payload: createOrderSchema }),
  z.object({ type: z.literal("RECORD_PAYMENT"), payload: recordPaymentSchema }),
  z.object({
    type: z.literal("UPDATE_KITCHEN_STATUS"),
    payload: updateOrderStatusSchema.extend({
      orderId: z.string().min(1),
      idempotencyKey: idempotencyKeySchema
    })
  }),
  z.object({
    type: z.literal("UPDATE_TABLE"),
    payload: tableStatusSchema.extend({
      tableId: z.string().min(1),
      idempotencyKey: idempotencyKeySchema
    })
  }),
  z.object({
    type: z.literal("STOCK_ADJUSTMENT"),
    payload: stockAdjustmentSchema.extend({ idempotencyKey: idempotencyKeySchema })
  })
]);

export const serializedOfflineOperationSchema = z.object({
  id: z.string().min(1),
  idempotencyKey: z.string().min(1),
  type: z.enum(["CREATE_ORDER", "UPDATE_KITCHEN_STATUS", "RECORD_PAYMENT", "UPDATE_TABLE", "STOCK_ADJUSTMENT"]),
  payload: z.unknown(),
  createdAt: z.string().min(1),
  attempts: z.number().int().min(0),
  status: z.enum(SYNC_STATUSES),
  lastError: z.string().optional(),
  nextAttemptAt: z.string().optional()
});

export const queueRemoveSchema = z.object({ id: z.string().min(1) });
export const queueRetrySchema = z.object({ id: z.string().min(1).optional() });

export const syncStatusSchema = z.object({
  status: z.enum(SYNC_STATUSES),
  online: z.boolean(),
  pending: z.number().int().min(0),
  syncing: z.number().int().min(0),
  failed: z.number().int().min(0),
  nextRetryAt: z.string().optional(),
  lastSyncedAt: z.string().optional(),
  lastError: z.string().optional()
});

const hardwareStateSchema = z.enum(["ready", "unavailable", "simulated", "error"]);

export const hardwareComponentStatusSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["receipt-printer", "kitchen-printer", "scanner", "cash-drawer", "customer-display"]),
  state: hardwareStateSchema,
  message: z.string().optional(),
  lastCheckedAt: z.string().min(1),
  details: z.unknown().optional()
});

export const hardwareStatusSchema = z.object({
  overall: hardwareStateSchema,
  components: z.array(hardwareComponentStatusSchema)
});

export const receiptLineSchema = z.object({
  label: z.string().max(200).min(1),
  quantity: z.number().int().min(1).optional(),
  amountMinor: z.number().int().min(0).optional()
});

export const receiptSchema = z.object({
  orderId: z.string().min(1),
  orderNumber: z.string().min(1).max(80),
  width: receiptWidthSchema,
  connection: printerConnectionSchema.default("native"),
  address: z.string().max(200).optional(),
  locale: z.enum(LOCALES).default("en"),
  lines: z.array(receiptLineSchema).min(1).max(200),
  subtotalMinor: z.number().int().min(0),
  taxMinor: z.number().int().min(0),
  totalMinor: z.number().int().min(0),
  footer: z.string().max(300).optional(),
  copies: z.number().int().min(1).max(2).default(1)
});

export const kitchenTicketSchema = z.object({
  orderId: z.string().min(1),
  orderNumber: z.string().min(1).max(80),
  station: z.enum(["MAIN", "GRILL", "BAKERY", "BEVERAGES", "DESSERTS"]),
  width: receiptWidthSchema,
  connection: printerConnectionSchema.default("native"),
  address: z.string().max(200).optional(),
  locale: z.enum(LOCALES).default("en"),
  items: z.array(receiptLineSchema).min(1).max(200),
  notes: z.string().max(500).optional()
});

export const drawerSchema = z.object({
  pulseMs: z.number().int().min(20).max(1000).default(100)
});

export const customerDisplaySchema = z.object({
  lines: z.array(z.string().max(80)).min(1).max(2)
});

export const scannerReportSchema = z.object({
  code: z.string().min(1).max(128),
  source: z.enum(["keyboard-wedge", "hid"]).default("keyboard-wedge"),
  at: z.string().optional()
});

export const scannerConfigSchema = z.object({
  enabled: z.boolean(),
  minLength: z.number().int().min(1).max(128).default(3),
  maxLength: z.number().int().min(1).max(128).default(128),
  interKeyDelayMs: z.number().int().min(10).max(5000).default(200)
});

/** Native key forwarding. Renderer only ever receives these validated descriptors. */
export const shortcutIdSchema = z.enum(["focusSearch", "pay", "closeModal", "print"]);
export const shortcutModifierSchema = z.enum(["ctrl", "meta", "shift", "alt"]);
export const shortcutModifiersSchema = z.array(shortcutModifierSchema).max(3);

export const shortcutBindingSchema = z.object({
  id: shortcutIdSchema,
  key: z.string().min(1).max(24),
  modifiers: shortcutModifiersSchema
});

export const shortcutBindingsSchema = z.array(shortcutBindingSchema).max(8);

export const shortcutEventSchema = shortcutBindingSchema.extend({
  at: z.string().min(1)
});

export const authTokensSchema = z.object({
  accessToken: z.string().min(1).max(8192),
  refreshToken: z.string().min(1).max(8192),
  expiresAt: z.string().optional()
});

export const updateStatusSchema = z.object({
  status: z.enum(["disabled", "checking", "available", "not-available", "downloading", "downloaded", "error"]),
  version: z.string().optional(),
  message: z.string().optional()
});

export type StartupConfig = z.infer<typeof startupConfigSchema>;
export type PublicStartupConfig = z.infer<typeof publicStartupConfigSchema>;
export type AppInfo = z.infer<typeof appInfoSchema>;
export type StorageStatusView = z.infer<typeof storageStatusSchema>;
export type LanInfo = z.infer<typeof lanInfoSchema>;
export type BackendStatusView = z.infer<typeof backendStatusSchema>;
export type PreferencesInput = z.infer<typeof preferencesSchema>;
export type QueueOperationInput = z.infer<typeof queueOperationSchema>;
export type QueueOperationRequest = z.input<typeof queueOperationSchema>;
export type SerializedOfflineOperation = z.infer<typeof serializedOfflineOperationSchema>;
export type SyncStatusView = z.infer<typeof syncStatusSchema>;
export type HardwareComponentStatus = z.infer<typeof hardwareComponentStatusSchema>;
export type HardwareStatusView = z.infer<typeof hardwareStatusSchema>;
export type ReceiptInput = z.infer<typeof receiptSchema>;
export type ReceiptRequest = z.input<typeof receiptSchema>;
export type KitchenTicketInput = z.infer<typeof kitchenTicketSchema>;
export type KitchenTicketRequest = z.input<typeof kitchenTicketSchema>;
export type DrawerInput = z.infer<typeof drawerSchema>;
export type DrawerRequest = z.input<typeof drawerSchema>;
export type CustomerDisplayInput = z.infer<typeof customerDisplaySchema>;
export type ScannerReportInput = z.infer<typeof scannerReportSchema>;
export type ScannerConfigInput = z.infer<typeof scannerConfigSchema>;
export type ScannerConfigRequest = z.input<typeof scannerConfigSchema>;
export type ShortcutId = z.infer<typeof shortcutIdSchema>;
export type ShortcutModifier = z.infer<typeof shortcutModifierSchema>;
export type ShortcutBinding = z.infer<typeof shortcutBindingSchema>;
export type ShortcutEvent = z.infer<typeof shortcutEventSchema>;
export type AuthTokensInput = z.infer<typeof authTokensSchema>;
export type UpdateStatusView = z.infer<typeof updateStatusSchema>;

export interface IpcFailure {
  ok: false;
  error: {
    code: "VALIDATION_ERROR" | "INTERNAL_ERROR" | "UNAVAILABLE";
    message: string;
    issues?: string[];
  };
}

export interface IpcSuccess<T> {
  ok: true;
  data: T;
}

export type IpcResult<T> = IpcSuccess<T> | IpcFailure;
