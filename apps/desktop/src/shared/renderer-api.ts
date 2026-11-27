import type { Locale } from "@restaurant-pos/shared";
import type {
  ApiRequest,
  ApiResponse,
  AppInfo,
  AuthTokensInput,
  CustomerDisplayInput,
  DrawerRequest,
  HardwareStatusView,
  KitchenTicketRequest,
  LanInfo,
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
} from "./contract";
import type { PreferencesInput } from "./contract";

export type Unsubscribe = () => void;

export interface DesktopApi {
  api: {
    request(input: ApiRequest): Promise<ApiResponse>;
  };
  app: {
    getInfo(): Promise<AppInfo>;
    getStartupConfig(): Promise<PublicStartupConfig>;
    getStorageStatus(): Promise<StorageStatusView>;
    /** LAN origin plus `backendStatus` of the desktop-managed local gateway. */
    getLanInfo(): Promise<LanInfo>;
    onStorageError(listener: (failure: StorageStatusView) => void): Unsubscribe;
    openExternal(url: string): Promise<void>;
  };
  preferences: {
    get(): Promise<PreferencesInput>;
    set(value: PreferencesInput): Promise<PreferencesInput>;
    onChange(listener: (value: PreferencesInput) => void): Unsubscribe;
  };
  locale: {
    /** Mirrors the renderer's `pos.locale` choice into every native service. */
    set(locale: Locale): Promise<Locale>;
  };
  cache: {
    get(key: "menu" | "floors" | "orders" | "settings"): Promise<unknown>;
    set(key: "menu" | "floors" | "orders" | "settings", value: unknown): Promise<void>;
    onChange(listener: (key: "menu" | "floors" | "orders" | "settings") => void): Unsubscribe;
  };
  offline: {
    enqueue(operation: QueueOperationRequest): Promise<SerializedOfflineOperation>;
    list(): Promise<SerializedOfflineOperation[]>;
    remove(id: string): Promise<void>;
    clear(): Promise<void>;
    retry(id?: string): Promise<void>;
    onChange(listener: () => void): Unsubscribe;
  };
  hardware: {
    getStatus(): Promise<HardwareStatusView>;
    printReceipt(receipt: ReceiptRequest): Promise<HardwareStatusView>;
    printKitchenTicket(ticket: KitchenTicketRequest): Promise<HardwareStatusView>;
    openDrawer(options?: DrawerRequest): Promise<HardwareStatusView>;
    showCustomerDisplay(message: CustomerDisplayInput): Promise<HardwareStatusView>;
    configureScanner(config: ScannerConfigRequest): Promise<HardwareStatusView>;
    onStatus(listener: (status: HardwareStatusView) => void): Unsubscribe;
  };
  scanner: {
    onScan(listener: (event: ScannerReportInput) => void): Unsubscribe;
  };
  /** Native key forwarding: no Electron object is ever passed across the bridge. */
  shortcuts: {
    getBindings(): Promise<ShortcutBinding[]>;
    onShortcut(listener: (event: ShortcutEvent) => void): Unsubscribe;
  };
  sync: {
    getStatus(): Promise<SyncStatusView>;
    trigger(): Promise<SyncStatusView>;
    onStatus(listener: (status: SyncStatusView) => void): Unsubscribe;
  };
  auth: {
    setTokens(tokens: AuthTokensInput): Promise<void>;
    clearTokens(): Promise<void>;
    hasTokens(): Promise<boolean>;
  };
  updater: {
    getStatus(): Promise<UpdateStatusView>;
    check(): Promise<UpdateStatusView>;
    download(): Promise<UpdateStatusView>;
    install(): Promise<void>;
    onStatus(listener: (status: UpdateStatusView) => void): Unsubscribe;
  };
}

declare global {
  interface Window {
    posDesktop?: DesktopApi;
  }
}
