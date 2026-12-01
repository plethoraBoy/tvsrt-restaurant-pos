"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useConnectivity } from "@/hooks/useConnectivity";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import type { ExpiringBatchRecord } from "@/lib/inventory/types";
import type { KitchenTicket } from "@/lib/kitchen/types";
import {
  getPrintJobSnapshot,
  subscribePrintJobs,
  type PrintJob,
} from "@/lib/pos/printQueue";
import type { DashboardReport } from "@/lib/reports/types";

export interface NotificationCenterItem {
  id: string;
  kind: "order" | "stock" | "sync" | "info";
  title: string;
  description?: string;
  href: string;
  createdAt?: string;
}

export type NotificationCenterCan = (permission?: string | null) => boolean;

export interface UseNotificationCenterResult {
  items: NotificationCenterItem[];
  unreadCount: number;
  /** Persisted, sanitized item IDs the current user has dismissed locally. */
  dismissed: readonly string[];
  /** Set view of `dismissed` for callers that prefer membership checks. */
  dismissedIds: ReadonlySet<string>;
  dismiss: (id: string) => void;
  dismissAll: () => void;
  isLoading: boolean;
}

const EMPTY_PRINT_JOBS: readonly PrintJob[] = [];
const DISMISSED_STORAGE_KEY = "pos_notification_dismissed_v1";
const MAX_DISMISSED_IDS = 200;
const DISMISSED_ID_PATTERN = /^[a-zA-Z0-9:_-]{1,120}$/;
const EMPTY_DISMISSED: readonly string[] = [];

const ACTIVE_TICKET_STATUSES = new Set(["PENDING", "ACCEPTED", "PREPARING", "READY"]);

type DismissedListener = () => void;

const dismissedListeners = new Set<DismissedListener>();
let cachedRawDismissed: string | null | undefined;
let cachedDismissed: readonly string[] = EMPTY_DISMISSED;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function readPositiveCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

function sanitizeDismissed(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return EMPTY_DISMISSED;
  const unique = new Set<string>();
  for (const entry of value) {
    const id = readText(entry);
    if (!id || !DISMISSED_ID_PATTERN.test(id)) continue;
    unique.add(id);
    if (unique.size >= MAX_DISMISSED_IDS) break;
  }
  return unique.size > 0 ? [...unique] : EMPTY_DISMISSED;
}

function readDismissedFromStorage(): readonly string[] {
  if (typeof window === "undefined") return EMPTY_DISMISSED;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(DISMISSED_STORAGE_KEY);
  } catch {
    return EMPTY_DISMISSED;
  }
  if (raw !== cachedRawDismissed) {
    cachedRawDismissed = raw;
    if (!raw) {
      cachedDismissed = EMPTY_DISMISSED;
    } else {
      try {
        cachedDismissed = sanitizeDismissed(JSON.parse(raw) as unknown);
      } catch {
        cachedDismissed = EMPTY_DISMISSED;
      }
    }
  }
  return cachedDismissed;
}

function subscribeDismissed(listener: DismissedListener): () => void {
  dismissedListeners.add(listener);
  if (typeof window !== "undefined") window.addEventListener("storage", onDismissedStorage);
  return () => {
    dismissedListeners.delete(listener);
    if (dismissedListeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", onDismissedStorage);
    }
  };
}

function onDismissedStorage(event: StorageEvent): void {
  if (event.key === DISMISSED_STORAGE_KEY) {
    dismissedListeners.forEach((listener) => listener());
  }
}

function commitDismissed(ids: readonly string[]): void {
  const next = sanitizeDismissed(ids);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage can be unavailable (private mode / quota); keep in-memory state.
    }
  }
  cachedRawDismissed = undefined;
  cachedDismissed = next;
  dismissedListeners.forEach((listener) => listener());
}

function uniqueLabels(values: Array<string | undefined>, limit = 5): string {
  const seen = new Set<string>();
  for (const value of values) {
    if (value) seen.add(value);
    if (seen.size >= limit) break;
  }
  return [...seen].join(", ");
}

function isExpiringBatch(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value) || !readText(value.id)) return false;
  if (value.quantity !== undefined && Number(value.quantity) <= 0) return false;

  const status = readText(value.expiryStatus)?.toLowerCase();
  if (status === "expired") return false;

  if (typeof value.daysUntilExpiry === "number" && Number.isFinite(value.daysUntilExpiry)) {
    return value.daysUntilExpiry >= 0;
  }

  const expiryTime = typeof value.expiryDate === "string" ? Date.parse(value.expiryDate) : Number.NaN;
  if (!Number.isFinite(expiryTime)) return false;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  return expiryTime >= startOfToday.getTime();
}

function mapStoredNotification(value: unknown): NotificationCenterItem | null {
  if (!isRecord(value)) return null;
  const id = readText(value.id);
  const title = readText(value.title);
  if (!id || !title) return null;
  const type = (readText(value.type) ?? "INFO").toUpperCase();
  const kind: NotificationCenterItem["kind"] = type.includes("STOCK")
    ? "stock"
    : type.includes("SYNC")
      ? "sync"
      : type.includes("ORDER") || type.includes("KITCHEN") || type.includes("PAYMENT")
        ? "order"
        : "info";
  const href =
    kind === "stock" ? "/inventory#stock" : kind === "order" ? "/orders" : kind === "sync" ? "/drafts" : "/";
  return {
    id: `db:${id}`,
    kind,
    title,
    description: readText(value.body),
    href,
    createdAt: readText(value.createdAt),
  };
}

/**
 * Builds the shell notification center from the dedicated notification endpoint
 * first, then enriches it with read-only reports and the real offline queue.
 * Dismissals are local UI state only; no backend read status is implied or mutated.
 */
export function useNotificationCenter(can: NotificationCenterCan): UseNotificationCenterResult {
  const t = useTranslations();
  const { state, snapshot } = useConnectivity();
  const printJobs = useSyncExternalStore(
    subscribePrintJobs,
    getPrintJobSnapshot,
    () => EMPTY_PRINT_JOBS,
  );

  const canView = typeof can === "function" ? can : () => false;
  const canViewDashboard = canView("dashboard.view") || canView("reports.view");
  const canViewKitchen = canView("kitchen.view");
  const canViewInventory = canView("inventory.view");

  // The dedicated notification endpoint is a single indexed read. The derived
  // dashboard/kitchen/inventory queries below are heavier and may arrive later.
  const notificationsQuery = useQuery<unknown>({
    queryKey: queryKeys.notifications.all(),
    queryFn: async () => (await api.get<unknown[]>("/notifications")).data,
    staleTime: 0,
    retry: false,
  });
  const dashboardQuery = useQuery<unknown>({
    queryKey: queryKeys.reports.dashboard(),
    queryFn: async () => (await api.get<DashboardReport>("/reports/dashboard")).data,
    enabled: canViewDashboard,
    ...queryOptionsFor("reports"),
    retry: false,
    staleTime: 60_000,
  });
  const kitchenQuery = useQuery<unknown>({
    queryKey: queryKeys.kitchen.tickets(),
    queryFn: async () => (await api.get<KitchenTicket[]>("/kitchen/tickets")).data,
    enabled: canViewKitchen,
    ...queryOptionsFor("kitchen"),
    retry: false,
    staleTime: 30_000,
  });
  const expiringQuery = useQuery<unknown>({
    queryKey: queryKeys.inventory.expiringBatches(),
    queryFn: async () =>
      (await api.get<ExpiringBatchRecord[]>("/ingredients/batches/expiring")).data,
    enabled: canViewInventory,
    ...queryOptionsFor("inventory"),
    retry: false,
    staleTime: 60_000,
  });

  const items = useMemo<NotificationCenterItem[]>(() => {
    const result: NotificationCenterItem[] = [];

    for (const row of asArray(notificationsQuery.data)) {
      const item = mapStoredNotification(row);
      if (item && !result.some((existing) => existing.id === item.id)) result.push(item);
    }

    const dashboard = isRecord(dashboardQuery.data) ? dashboardQuery.data : undefined;
    const lowStock = asArray(dashboard?.lowStock).filter(isRecord);
    if (lowStock.length > 0) {
      const ingredientNames = lowStock.map((row) => {
        const ingredient = isRecord(row.ingredient) ? row.ingredient : undefined;
        return readText(ingredient?.name) ?? readText(row.id);
      });
      result.push({
        id: "low-stock",
        kind: "stock",
        title: t("notifications.lowStock", {
          item: uniqueLabels(ingredientNames) || String(lowStock.length),
        }),
        description: t("app.shell.lowStockCount", { count: lowStock.length }),
        href: "/inventory#stock",
      });
    }

    const tickets = asArray(kitchenQuery.data)
      .filter(isRecord)
      .filter((ticket) => {
        const status = readText(ticket.status)?.toUpperCase();
        return status ? ACTIVE_TICKET_STATUSES.has(status) : false;
      });
    if (tickets.length > 0) {
      const orderNumber = (ticket: Record<string, unknown>) => {
        const order = isRecord(ticket.order) ? ticket.order : undefined;
        return readText(order?.orderNumber) ?? readText(ticket.orderId);
      };
      const stations = tickets.map((ticket) => readText(ticket.station));
      const newOrderNumbers = tickets
        .filter((ticket) => readText(ticket.status)?.toUpperCase() !== "READY")
        .map(orderNumber);
      const readyOrderNumbers = tickets
        .filter((ticket) => readText(ticket.status)?.toUpperCase() === "READY")
        .map(orderNumber);
      const descriptionParts: string[] = [];
      const newOrders = uniqueLabels(newOrderNumbers);
      const readyOrders = uniqueLabels(readyOrderNumbers);
      const stationList = uniqueLabels(stations);
      if (newOrders) descriptionParts.push(t("notifications.orderCreated", { number: newOrders }));
      if (readyOrders) descriptionParts.push(t("notifications.orderReady", { number: readyOrders }));
      if (stationList) descriptionParts.push(stationList);

      const createdTimes = tickets
        .map((ticket) => {
          const createdAt = readText(ticket.createdAt);
          const timestamp = createdAt ? Date.parse(createdAt) : Number.NaN;
          return Number.isFinite(timestamp) ? timestamp : undefined;
        })
        .filter((value): value is number => value !== undefined);

      result.push({
        id: "kitchen",
        kind: "order",
        title: t("app.shell.pendingKitchenTickets", { count: tickets.length }),
        description: descriptionParts.join(" · ") || undefined,
        href: "/kitchen",
        ...(createdTimes.length > 0
          ? { createdAt: new Date(Math.min(...createdTimes)).toISOString() }
          : {}),
      });
    }

    const expiring = asArray(expiringQuery.data).filter(isExpiringBatch);
    if (expiring.length > 0) {
      const batchLabels = expiring.map((batch) => {
        const ingredient = isRecord(batch.ingredient) ? batch.ingredient : undefined;
        const code = readText(batch.batchCode) ?? readText(batch.id);
        const name = readText(ingredient?.name) ?? code;
        return name && code && name !== code ? `${name} · ${code}` : name ?? code;
      });
      result.push({
        id: "expiring-batches",
        kind: "stock",
        title: t("app.shell.expiringBatches", { count: expiring.length }),
        description: uniqueLabels(batchLabels) || undefined,
        href: "/inventory#batches",
      });
    }

    const queue = isRecord(snapshot) ? snapshot : undefined;
    const pendingItems =
      readPositiveCount(queue?.pending) +
      readPositiveCount(queue?.failed) +
      readPositiveCount(queue?.conflict);
    const offline = state === "offline" || queue?.online === false;
    if (pendingItems > 0 || offline) {
      const hasFailure =
        readPositiveCount(queue?.failed) + readPositiveCount(queue?.conflict) > 0 || offline;
      result.push({
        id: "sync",
        kind: "sync",
        title: hasFailure
          ? t("notifications.syncFailed")
          : t("app.shell.pendingSyncItems", { count: pendingItems }),
        description: offline
          ? t("common.states.offline")
          : t("app.shell.pendingSyncItems", { count: pendingItems }),
        href: "/drafts",
      });
    }

    const failedPrints = printJobs.filter((job) => job.status === "failed");
    if (failedPrints.length > 0) {
      result.push({
        id: "print-failures",
        kind: "info",
        title: t("notifications.printFailed", {
          count: failedPrints.length,
          defaultValue: "{count} print job(s) failed",
        }),
        description: uniqueLabels(failedPrints.map((job) => job.lastError), 3) || undefined,
        href: "/pos",
        ...(() => {
          const created = failedPrints
            .map((job) => job.createdAt)
            .filter((value) => Number.isFinite(value));
          return created.length > 0 ? { createdAt: new Date(Math.min(...created)).toISOString() } : {};
        })(),
      });
    }

    return result;
  }, [
    notificationsQuery.data,
    dashboardQuery.data,
    kitchenQuery.data,
    expiringQuery.data,
    printJobs,
    snapshot,
    state,
    t,
  ]);

  const dismissed = useSyncExternalStore(
    subscribeDismissed,
    readDismissedFromStorage,
    () => EMPTY_DISMISSED,
  );

  const dismiss = useCallback((id: string) => {
    if (!id) return;
    commitDismissed([...new Set([...dismissed, id])]);
  }, [dismissed]);

  const dismissAll = useCallback(() => {
    if (items.length === 0) return;
    commitDismissed([...new Set([...dismissed, ...items.map((item) => item.id)])]);
  }, [dismissed, items]);

  const dismissedIds = useMemo(() => new Set(dismissed), [dismissed]);
  const unreadCount = items.reduce(
    (count, item) => (dismissedIds.has(item.id) ? count : count + 1),
    0,
  );

  return {
    items,
    unreadCount,
    dismissed,
    dismissedIds,
    dismiss,
    dismissAll,
    isLoading: notificationsQuery.isLoading,
  };
}

export default useNotificationCenter;
