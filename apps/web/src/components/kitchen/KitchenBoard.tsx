"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Radio } from "lucide-react";
import { useTranslations } from "next-intl";
import { DeckEmpty, DeckHead, DeckPanel, DeckStatus } from "@/components/deck";
import api from "@/lib/api";
import { queryKeys } from "@/lib/query/keys";
import {
  filterTicketsByStation,
  getStatusKey,
  getTicketStatus,
  isDelayedTicket,
  isPriorityTicket,
  matchesStation,
  parseKitchenTickets,
  sortTicketsForKitchen,
} from "@/lib/kitchen/tickets";
import {
  KITCHEN_TICKET_STATUSES,
  type KitchenTicket,
  type KitchenTicketStatus,
  type StationSelection,
} from "@/lib/kitchen/types";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import SoundToggle from "./SoundToggle";
import StationFilter from "./StationFilter";
import TicketCard from "./TicketCard";
import { useKitchenAudio } from "./useKitchenAudio";
import { useKitchenLiveSync } from "./useKitchenLiveSync";

const EMPTY_TICKETS: KitchenTicket[] = [];
const SOUND_MUTED_KEY = "kitchen.soundMuted";

interface KitchenBoardProps {
  branchId?: string;
}

function orderLabel(ticket: KitchenTicket): string {
  return ticket.order?.orderNumber ?? ticket.orderId;
}

function kitchenTone(status: string): "ready" | "preparing" | "completed" | "active" {
  if (status === "NEW") return "active";
  if (status === "ACCEPTED" || status === "PREPARING") return "preparing";
  if (status === "READY") return "ready";
  return "completed";
}

export default function KitchenBoard({ branchId }: KitchenBoardProps) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const [station, setStation] = useState<StationSelection>("");
  const [now, setNow] = useState(() => Date.now());
  const [muted, setMuted] = useState(
    () =>
      typeof window !== "undefined" &&
      window.localStorage.getItem(SOUND_MUTED_KEY) === "true",
  );
  const [announcement, setAnnouncement] = useState("");

  const knownIdsRef = useRef<Set<string> | null>(null);
  const statusByIdRef = useRef<Map<string, string>>(new Map());
  const delayedIdsRef = useRef<Set<string>>(new Set());

  const connected = useKitchenLiveSync(branchId);
  const { playAlert } = useKitchenAudio(!muted);

  const { data, isPending, isError } = useQuery({
    queryKey: queryKeys.kitchen.tickets(branchId),
    queryFn: async () =>
      parseKitchenTickets(
        (await api.get("/kitchen/tickets", { params: { branchId } })).data,
      ),
  });
  const tickets = data ?? EMPTY_TICKETS;

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: string;
      status: KitchenTicketStatus;
    }) => {
      await api.patch(`/kitchen/tickets/${id}`, { status });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.kitchen.all() });
    },
  });
  const {
    mutate: updateTicket,
    isPending: isUpdating,
    variables: pendingUpdate,
  } = updateMutation;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    knownIdsRef.current = null;
    statusByIdRef.current.clear();
    delayedIdsRef.current.clear();
  }, [branchId]);

  useEffect(() => {
    const currentIds = new Set(tickets.map((ticket) => ticket.id));
    const previousIds = knownIdsRef.current;

    if (previousIds === null) {
      knownIdsRef.current = currentIds;
      tickets.forEach((ticket) => {
        statusByIdRef.current.set(ticket.id, getTicketStatus(ticket));
        if (isDelayedTicket(ticket, now)) delayedIdsRef.current.add(ticket.id);
      });
      return;
    }

    const freshTickets = tickets.filter((ticket) => !previousIds.has(ticket.id));
    const statusChangedTickets: KitchenTicket[] = [];

    tickets.forEach((ticket) => {
      const previousStatus = statusByIdRef.current.get(ticket.id);
      const status = getTicketStatus(ticket);
      if (previousStatus !== undefined && previousStatus !== status) {
        statusChangedTickets.push(ticket);
      }
      statusByIdRef.current.set(ticket.id, status);
    });

    const delayedTickets = tickets.filter(
      (ticket) =>
        isDelayedTicket(ticket, now) && !delayedIdsRef.current.has(ticket.id),
    );
    delayedTickets.forEach((ticket) => delayedIdsRef.current.add(ticket.id));
    knownIdsRef.current = currentIds;

    const relevantNewTickets = freshTickets.filter((ticket) =>
      matchesStation(ticket, station),
    );
    if (relevantNewTickets.length > 0) {
      const first = relevantNewTickets[0];
      if (first) {
        setAnnouncement(
          relevantNewTickets.length === 1
            ? t("kitchen.announcements.newTicket", { order: orderLabel(first) })
            : t("kitchen.announcements.newTickets", {
                count: relevantNewTickets.length,
              }),
        );
      }
      playAlert("new");
      return;
    }

    const statusChanged = statusChangedTickets.find((ticket) =>
      matchesStation(ticket, station),
    );
    if (statusChanged) {
      setAnnouncement(
        t("kitchen.announcements.statusChanged", {
          order: orderLabel(statusChanged),
          status: t(`kitchen.status.${getStatusKey(statusChanged)}`),
        }),
      );
      return;
    }

    const delayed = delayedTickets.find((ticket) =>
      matchesStation(ticket, station),
    );
    if (delayed) {
      setAnnouncement(
        t("kitchen.announcements.delayed", { order: orderLabel(delayed) }),
      );
      playAlert("delayed");
    }
  }, [tickets, now, station, t, playAlert]);

  const visibleTickets = useMemo(
    () => sortTicketsForKitchen(filterTicketsByStation(tickets, station), now),
    [tickets, station, now],
  );
  const otherTickets = visibleTickets.filter(
    (ticket) => !(KITCHEN_TICKET_STATUSES as readonly string[]).includes(getTicketStatus(ticket)),
  );

  const toggleSound = useCallback(() => {
    setMuted((current) => {
      const next = !current;
      window.localStorage.setItem(SOUND_MUTED_KEY, String(next));
      return next;
    });
  }, []);

  const handleUpdate = useCallback(
    (ticket: KitchenTicket, status: KitchenTicketStatus) => {
      updateTicket({ id: ticket.id, status });
    },
    [updateTicket],
  );

  return (
    <div
      className="deck-wrap space-y-3"
      data-testid="kitchen-board"
      data-connected={connected ? "true" : "false"}
    >
      <DeckHead
        eyebrow={t("kitchen.title")}
        title={t("kitchen.title")}
        description={t("kitchen.subtitle")}
        actions={
          <>
            <span data-testid="kitchen-connection" aria-live="polite">
              <DeckStatus tone={connected ? "ready" : "neutral"}>
                <Radio size={12} aria-hidden="true" />
                {connected
                  ? t("kitchen.connection.live")
                  : t("kitchen.connection.offline")}
              </DeckStatus>
            </span>
            <SoundToggle muted={muted} onToggle={toggleSound} />
          </>
        }
      />

      <DeckPanel
        eyebrow={t("kitchen.title")}
        title={t("kitchen.filters.stationLabel")}
        actions={
          <p className="shrink-0 text-xs font-medium text-muted tabular-nums">
            {t("kitchen.filters.summary", { count: visibleTickets.length })}
          </p>
        }
      >
        <StationFilter value={station} onChange={setStation} />
      </DeckPanel>

      <div
        className="sr-only"
        aria-live="polite"
        aria-atomic="true"
        data-testid="kitchen-announcement"
      >
        {announcement}
      </div>

      {isError ? <ErrorState label={t("kitchen.errors.loadFailed")} /> : null}
      {isPending ? <LoadingState label={t("kitchen.loading")} /> : null}
      {!isPending && !isError && visibleTickets.length === 0 ? (
        <EmptyState label={t("kitchen.empty")} />
      ) : null}

      <div
        className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-5"
        data-testid="kitchen-ticket-list"
      >
        {KITCHEN_TICKET_STATUSES.map((status) => {
          const columnTickets = visibleTickets.filter(
            (ticket) => getTicketStatus(ticket) === status,
          );
          return (
            <DeckPanel
              key={status}
              title={t(`kitchen.status.${status.toLowerCase()}`)}
              actions={
                <DeckStatus tone={kitchenTone(status)}>{columnTickets.length}</DeckStatus>
              }
              bodyClassName="space-y-2"
            >
              {columnTickets.map((ticket) => (
                <div
                  key={ticket.id}
                  className="deck-ticket"
                  data-priority={isPriorityTicket(ticket) ? "high" : undefined}
                  data-status={status === "PREPARING" ? "preparing" : undefined}
                >
                  <TicketCard
                    ticket={ticket}
                    now={now}
                    updating={isUpdating && pendingUpdate?.id === ticket.id}
                    onUpdate={handleUpdate}
                  />
                </div>
              ))}
              {!columnTickets.length ? <DeckEmpty title={t("common.states.empty")} /> : null}
            </DeckPanel>
          );
        })}
        {otherTickets.length ? (
          <DeckPanel
            title={t("common.labels.status")}
            actions={<DeckStatus tone="active">{otherTickets.length}</DeckStatus>}
            bodyClassName="space-y-2"
          >
            {otherTickets.map((ticket) => (
              <div
                key={ticket.id}
                className="deck-ticket"
                data-priority={isPriorityTicket(ticket) ? "high" : undefined}
              >
                <TicketCard
                  ticket={ticket}
                  now={now}
                  updating={isUpdating && pendingUpdate?.id === ticket.id}
                  onUpdate={handleUpdate}
                />
              </div>
            ))}
          </DeckPanel>
        ) : null}
      </div>
    </div>
  );
}
