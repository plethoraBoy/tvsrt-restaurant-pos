/** Kitchen ticket board logic ported from the deleted legacy kitchen route. */

import { createOfflineOperation } from "@restaurant-pos/business-logic";
import { KITCHEN_STATIONS, type KitchenStation } from "@restaurant-pos/types";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ACTION_PERMISSIONS } from "@/lib/access";
import { useAccess } from "@/providers/AccessProvider";
import { useLocale } from "@/providers/LocaleProvider";
import { resolveLocalizedError } from "@/lib/messages";
import { classifySyncFailure } from "@/lib/syncErrors";
import { useKitchenTickets, useUpdateKitchenStatus, type KitchenTicket } from "@/hooks/useApiQueries";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useNotificationStore } from "@/stores/notifications";
import { useOfflineStore } from "@/stores/offline";

/** Backed by the backend's NEW → ACCEPTED → PREPARING → READY → COMPLETED flow. */
export const NEXT_STATUS: Record<string, string | undefined> = {
  NEW: "ACCEPTED",
  ACCEPTED: "PREPARING",
  PREPARING: "READY",
  READY: "COMPLETED",
};

export const ACTION_LABELS: Record<string, string> = {
  ACCEPTED: "Accept ticket",
  PREPARING: "Start preparing",
  READY: "Mark ready",
  COMPLETED: "Complete ticket",
};

/** UI-only thresholds derived from createdAt; the backend does not send an SLA. */
export const DELAYED_MINUTES = 20;
export const CRITICAL_MINUTES = 35;

export function normalizedStatus(status?: string | null): string {
  return String(status ?? "").toUpperCase();
}

export function elapsedMinutes(createdAt: string, now: number): number {
  const timestamp = new Date(createdAt).getTime();
  if (!Number.isFinite(timestamp)) return 0;
  return Math.max(0, Math.floor((now - timestamp) / 60_000));
}

export function ticketEmphasis(minutes: number): "normal" | "delayed" | "critical" {
  if (minutes >= CRITICAL_MINUTES) return "critical";
  if (minutes >= DELAYED_MINUTES) return "delayed";
  return "normal";
}

export function stationLabel(station?: string | null): string {
  const value = normalizedStatus(station);
  return (KITCHEN_STATIONS as readonly string[]).includes(value)
    ? value.charAt(0) + value.slice(1).toLowerCase()
    : "Main";
}

/**
 * Station-filtered tickets plus the ported advance action:
 * permission check, terminal-error notification, offline queue with the
 * UPDATE_KITCHEN_STATUS operation and a persisted notification.
 *
 * Audio alerts are NOT VERIFIED/BLOCKED: no sound library may be added in this
 * rebuild, so only in-app notification records are produced here.
 */
export function useKitchenScreenData() {
  const { locale } = useLocale();
  const { can } = useAccess();
  const canAdvance = can(ACTION_PERMISSIONS.advanceKitchen);
  const online = useOnlineStatus();
  const [station, setStation] = useState<KitchenStation | "ALL">("ALL");
  const [now, setNow] = useState(() => Date.now());
  const [busyIds, setBusyIds] = useState<readonly string[]>([]);
  const tickets = useKitchenTickets(station === "ALL" ? undefined : station);
  const update = useUpdateKitchenStatus();

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(interval);
  }, []);

  const advance = useCallback(
    async (ticket: KitchenTicket) => {
      if (!canAdvance) return;
      const next = NEXT_STATUS[normalizedStatus(ticket.status)];
      if (!next) return;
      setBusyIds((current) => [...current, ticket.id]);
      try {
        if (online) {
          try {
            await update.mutateAsync({ ticketId: ticket.id, status: next });
            return;
          } catch (error) {
            // Validation/conflict responses are terminal: never replay a
            // mutation the server has already rejected.
            if (classifySyncFailure(error) === "terminal") {
              await useNotificationStore.getState().add({
                titleKey: "common.states.error",
                bodySegments: [{ text: resolveLocalizedError(locale, error, "api.errors.validationFailed") }],
                kind: "sync",
              });
              return;
            }
            // Transport/5xx failures are safe to queue below.
          }
        }

        const orderLabel = ticket.order?.orderNumber ?? ticket.orderId;
        try {
          await useOfflineStore.getState().enqueue(
            createOfflineOperation({
              type: "UPDATE_KITCHEN_STATUS",
              payload: { ticketId: ticket.id, status: next },
            }),
          );
          await useNotificationStore.getState().add({
            titleKey: "kitchen.announcements.statusChanged",
            titleParams: { order: orderLabel, status: { key: `kitchen.status.${next.toLowerCase()}` } },
            bodySegments: [{ text: orderLabel }],
            kind: "order",
          });
        } catch {
          await useNotificationStore.getState().add({
            titleKey: "notifications.syncFailed",
            bodyKey: "nav.kitchenShort",
            kind: "sync",
          });
        }
      } finally {
        setBusyIds((current) => current.filter((id) => id !== ticket.id));
      }
    },
    [canAdvance, locale, online, update],
  );

  const stationOptions = useMemo(
    () => [
      { key: "ALL" as const, label: "All stations" },
      ...KITCHEN_STATIONS.map((value) => ({
        key: value,
        label: value.charAt(0) + value.slice(1).toLowerCase(),
      })),
    ],
    [],
  );

  return {
    canAdvance,
    online,
    station,
    setStation,
    stationOptions,
    now,
    tickets,
    busyIds,
    advance,
  };
}
