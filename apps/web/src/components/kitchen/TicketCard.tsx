"use client";

import { AlertTriangle, CheckCircle, Clock, Star } from "lucide-react";
import { Badge, Button, type BadgeTone } from "@restaurant-pos/ui";
import { useTranslations } from "next-intl";
import {
  getElapsedMinutes,
  getStationKey,
  getStatusKey,
  getTicketStatus,
  isCriticallyDelayedTicket,
  isDelayedTicket,
  isPriorityTicket,
} from "@/lib/kitchen/tickets";
import type { KitchenTicket, KitchenTicketStatus } from "@/lib/kitchen/types";

interface TicketCardProps {
  ticket: KitchenTicket;
  now: number;
  updating: boolean;
  onUpdate: (ticket: KitchenTicket, status: KitchenTicketStatus) => void;
}

function statusBadgeTone(status: string): BadgeTone {
  if (status === "READY") return "success";
  if (status === "NEW" || status === "ACCEPTED" || status === "PREPARING") {
    return "info";
  }
  return "neutral";
}

export default function TicketCard({
  ticket,
  now,
  updating,
  onUpdate,
}: TicketCardProps) {
  const t = useTranslations();
  const status = getTicketStatus(ticket);
  const statusKey = getStatusKey(ticket);
  const stationKey = getStationKey(ticket.station);
  const elapsed = getElapsedMinutes(now, ticket.createdAt);
  const delayed = isDelayedTicket(ticket, now);
  const critical = isCriticallyDelayedTicket(ticket, now);
  const priority = isPriorityTicket(ticket);
  const orderNumber = ticket.order?.orderNumber ?? ticket.orderId;
  const tableNumber = ticket.order?.table?.number;
  const stationLabel = t(`kitchen.stations.${stationKey}`);
  const statusLabel = t(`kitchen.status.${statusKey}`);

  return (
    <article
      className="card flex flex-col gap-2.5 p-3"
      data-testid="kitchen-ticket"
      data-ticket-id={ticket.id}
      data-status={status}
      data-station={ticket.station}
      data-delayed={delayed ? "true" : "false"}
      data-priority={priority ? "true" : "false"}
      aria-label={t("kitchen.ticket.ariaLabel", {
        order: orderNumber,
        station: stationLabel,
        status: statusLabel,
      })}
      aria-busy={updating}
    >
      <div className="flex items-start justify-between gap-2 border-b border-line pb-2">
        <div className="min-w-0 space-y-0.5">
          <div className="text-sm font-semibold tabular-nums">
            {t("kitchen.labels.order", { number: orderNumber })}
          </div>
          {tableNumber !== null && tableNumber !== undefined ? (
            <div className="text-xs font-medium text-muted tabular-nums">
              {t("tables.table", { number: tableNumber })}
            </div>
          ) : null}
        </div>
        <Badge tone={delayed || critical ? "danger" : "neutral"}>
          <Clock size={12} aria-hidden="true" />
          <span className="sr-only">{t("kitchen.alerts.timer")}</span>
          <time dateTime={ticket.createdAt} className="tabular-nums">
            {t("kitchen.minutes", { count: elapsed })}
          </time>
        </Badge>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Badge>{stationLabel}</Badge>
        <Badge tone={statusBadgeTone(status)}>{statusLabel}</Badge>
        {priority ? (
          <Badge tone="warning">
            <Star size={11} aria-hidden="true" />
            {t("kitchen.alerts.priority")}
          </Badge>
        ) : null}
        {delayed ? (
          <Badge tone="danger">
            <AlertTriangle size={11} aria-hidden="true" />
            {t("kitchen.alerts.delayed")}
          </Badge>
        ) : null}
      </div>

      <ul className="divide-y divide-line text-sm">
        {(ticket.order?.items ?? []).map((item) => (
          <li key={item.id} className="py-1.5">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-semibold text-primary tabular-nums">
                {t("kitchen.labels.quantity", { count: item.quantity })}
              </span>
              <span className="font-medium">{item.menuItem?.name ?? ""}</span>
            </div>
            {item.notes ? (
              <div className="field-help">({item.notes})</div>
            ) : null}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2 border-t border-line pt-2.5">
        {status === "NEW" ? (
          <Button
            type="button"
            size="sm"
            disabled={updating}
            onClick={() => onUpdate(ticket, "ACCEPTED")}
            className="flex-1 px-2 text-xs"
            aria-label={t("kitchen.actions.accept")}
          >
            {t("kitchen.actions.accept")}
          </Button>
        ) : null}
        {status === "ACCEPTED" ? (
          <Button
            type="button"
            size="sm"
            disabled={updating}
            onClick={() => onUpdate(ticket, "PREPARING")}
            className="flex-1 px-2 text-xs"
            aria-label={t("kitchen.actions.start")}
          >
            {t("kitchen.actions.start")}
          </Button>
        ) : null}
        {status === "ACCEPTED" || status === "PREPARING" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={updating}
            onClick={() => onUpdate(ticket, "READY")}
            className="flex-1 gap-1 px-2 text-xs"
            aria-label={t("kitchen.actions.markReady")}
          >
            <CheckCircle size={14} aria-hidden="true" />
            {t("kitchen.actions.markReady")}
          </Button>
        ) : null}
        {status === "READY" ? (
          <Button
            type="button"
            size="sm"
            disabled={updating}
            onClick={() => onUpdate(ticket, "COMPLETED")}
            className="flex-1 px-2 text-xs"
            aria-label={t("kitchen.actions.complete")}
          >
            {t("kitchen.actions.complete")}
          </Button>
        ) : null}
      </div>
    </article>
  );
}
