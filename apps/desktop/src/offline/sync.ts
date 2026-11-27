import { API_ROUTES } from "@restaurant-pos/configuration";
import { resolveLocale, translate, type Locale } from "@restaurant-pos/shared";
import type { ApiRequest, ApiResponse, SerializedOfflineOperation, SyncStatusView } from "../shared/contract";
import { OfflineQueue } from "./queue";

export interface ApiRequester {
  request(input: ApiRequest): Promise<ApiResponse>;
}

export interface SyncServiceOptions {
  queue: OfflineQueue;
  api: ApiRequester;
  intervalMs?: number;
  locale?: Locale;
  isOnline: () => boolean;
  onStatus: (status: SyncStatusView) => void;
}

interface MappedRequest {
  method: "POST" | "PATCH" | "PUT";
  path: string;
  body: unknown;
}

interface NetworkEventSource {
  addEventListener(type: "online" | "offline", listener: () => void): void;
  removeEventListener(type: "online" | "offline", listener: () => void): void;
}

/** Electron's main process may not expose DOM events; probes without touching Electron APIs. */
function networkEventSource(): NetworkEventSource | null {
  const candidate = globalThis as unknown as Partial<NetworkEventSource>;
  if (typeof candidate.addEventListener === "function" && typeof candidate.removeEventListener === "function") {
    return candidate as NetworkEventSource;
  }
  return null;
}

function mapOperation(operation: SerializedOfflineOperation): MappedRequest {
  const payload = (operation.payload ?? {}) as Record<string, unknown>;

  switch (operation.type) {
    case "CREATE_ORDER":
      return { method: "POST", path: API_ROUTES.orders, body: payload };
    case "RECORD_PAYMENT":
      return { method: "POST", path: API_ROUTES.payments, body: payload };
    case "UPDATE_KITCHEN_STATUS": {
      const ticketId = String(payload.ticketId ?? "");
      if (ticketId) {
        return {
          method: "PATCH",
          path: `${API_ROUTES.kitchen}/${encodeURIComponent(ticketId)}`,
          body: { status: payload.status }
        };
      }

      const orderId = String(payload.orderId ?? "");
      return {
        method: "PATCH",
        path: `${API_ROUTES.orders}/${encodeURIComponent(orderId)}/status`,
        body: {
          status: payload.status,
          ...(payload.reason ? { reason: payload.reason } : {})
        }
      };
    }
    case "UPDATE_TABLE": {
      const tableId = String(payload.tableId ?? "");
      return {
        method: "PUT",
        path: `${API_ROUTES.floors}/tables/${encodeURIComponent(tableId)}`,
        body: {
          status: payload.status,
          ...(payload.orderId ? { orderId: payload.orderId } : {})
        }
      };
    }
    case "STOCK_ADJUSTMENT":
      return {
        method: "POST",
        path: `${API_ROUTES.inventory}/adjust`,
        body: { ...payload, idempotencyKey: operation.idempotencyKey }
      };
  }
}

function messageFromError(_error: unknown, locale: Locale): string {
  return translate(locale, "desktop.sync.unknownError");
}

/** Polls for queued operations and flushes them with credentialed API calls. */
export class SyncService {
  private timer: NodeJS.Timeout | null = null;
  private eventSource: NetworkEventSource | null = null;
  private inFlight: Promise<SyncStatusView> | null = null;
  private locale: Locale;

  /** Reconnect triggers a flush; the offline event only refreshes the status banner. */
  private readonly handleOnline = (): void => {
    void this.flush();
  };
  private readonly handleOffline = (): void => {
    this.emit();
  };

  constructor(private readonly options: SyncServiceOptions) {
    this.locale = resolveLocale(options.locale);
  }

  setLocale(locale: Locale): void {
    this.locale = resolveLocale(locale);
  }

  start(): void {
    if (this.timer) return;
    const interval = this.options.intervalMs ?? 15_000;
    this.timer = setInterval(() => {
      void this.flush();
    }, interval);
    if (typeof this.timer.unref === "function") this.timer.unref();

    // Immediate reconnect flush; the 15s poll remains the backup. Both paths
    // go through flush(), which deduplicates in-flight work and respects the
    // queue's idempotency keys and exponential backoff.
    const source = networkEventSource();
    if (source) {
      source.addEventListener("online", this.handleOnline);
      source.addEventListener("offline", this.handleOffline);
      this.eventSource = source;
    }
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.eventSource) {
      this.eventSource.removeEventListener("online", this.handleOnline);
      this.eventSource.removeEventListener("offline", this.handleOffline);
      this.eventSource = null;
    }
  }

  status(): SyncStatusView {
    return this.options.queue.getSyncStatus(this.options.isOnline());
  }

  private emit(): void {
    this.options.onStatus(this.status());
  }

  trigger(): Promise<SyncStatusView> {
    return this.flush();
  }

  flush(): Promise<SyncStatusView> {
    if (this.inFlight) return this.inFlight;

    if (!this.options.isOnline()) {
      this.emit();
      return Promise.resolve(this.status());
    }

    const task = (async () => {
      const due = this.options.queue.dueOperations();
      for (const operation of due) {
        try {
          const request = mapOperation(operation);
          this.options.queue.markSyncing(operation.id);
          const result = await this.options.api.request({
            method: request.method,
            path: request.path,
            body: request.body,
            idempotencyKey: operation.idempotencyKey,
          });
          if (!result.ok) throw new Error(result.error?.message ?? `HTTP ${result.status}`);
          this.options.queue.markSynced(operation.id);
        } catch (error) {
          this.options.queue.markFailed(operation.id, messageFromError(error, this.locale));
        }
      }
      return this.status();
    })();

    this.inFlight = task.finally(() => {
      this.inFlight = null;
      this.emit();
    });

    return this.inFlight;
  }
}
