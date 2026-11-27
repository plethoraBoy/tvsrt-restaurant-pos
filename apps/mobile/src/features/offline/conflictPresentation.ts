import type { QueueStatus } from "./types";

export interface SyncPresentation {
  label: string;
  tone: "success" | "warning" | "danger" | "info" | "neutral";
  canRetry: boolean;
  description: string;
}

/** Shared presentation for the SQLite outbox. No server data is copied here. */
export function presentQueueStatus(status: QueueStatus, attempts = 0): SyncPresentation {
  switch (status) {
    case "SYNCED":
      return {
        label: "Synced",
        tone: "success",
        canRetry: false,
        description: "This sale was accepted by the server.",
      };
    case "SYNCING":
      return {
        label: "Syncing",
        tone: "info",
        canRetry: false,
        description: "Waiting for the server to confirm this sale.",
      };
    case "FAILED":
      return {
        label: "Retry sync",
        tone: "danger",
        canRetry: true,
        description: `The server did not accept this sale (${attempts} attempts). The original idempotency key is kept.`,
      };
    case "CONFLICT":
      return {
        label: "Review conflict",
        tone: "danger",
        canRetry: true,
        description:
          "The server changed prices, stock or order state. Review the sale before retrying; the client id is preserved.",
      };
    case "PENDING":
    default:
      return {
        label: "Pending",
        tone: "warning",
        canRetry: true,
        description: "Queued on this device and waiting to sync.",
      };
  }
}
