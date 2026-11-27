"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { resolveApiMessage, type Locale } from "@restaurant-pos/shared";
import { Alert, Button } from "@restaurant-pos/ui";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { EMPTY_QUEUE_SNAPSHOT, getWebSyncEngine, type SyncEngine } from "@/lib/offlineQueue";
import type { QueueStatus } from "@/lib/offlineQueue";
import { captureWebException } from "@/lib/monitoring";

export interface SyncStatusProps {
  engine?: SyncEngine;
  pollMs?: number;
  className?: string;
}

const STATUS_ORDER: readonly QueueStatus[] = [
  "pending",
  "syncing",
  "synced",
  "conflict",
  "failed",
];

export default function SyncStatus({ engine: engineProp, pollMs = 15_000, className }: SyncStatusProps) {
  const t = useTranslations("syncStatus");
  const locale = useLocale();
  const engine = useMemo(() => engineProp ?? getWebSyncEngine(), [engineProp]);
  const [actionError, setActionError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const subscribe = useCallback((listener: () => void) => engine.subscribe(listener), [engine]);
  const getSnapshot = useCallback(() => engine.getSnapshot(), [engine]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY_QUEUE_SNAPSHOT);

  useEffect(() => engine.start({ intervalMs: pollMs }), [engine, pollMs]);

  const conflicts = useMemo(
    () => engine.getEntries().filter((entry) => entry.status === "conflict"),
    // The snapshot changes whenever a queue entry changes status.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [engine, snapshot],
  );

  const formatter = useMemo(
    () => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }),
    [locale],
  );

  const runAction = async (task: () => Promise<unknown>, failureKey: string): Promise<void> => {
    setBusy(true);
    setActionError(undefined);
    try {
      await task();
    } catch (error) {
      captureWebException(error, { operation: "sync-action" });
      console.error("Offline sync action failed", error);
      setActionError(t(failureKey));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`card overflow-hidden ${className ?? ""}`} data-status={snapshot.status} aria-live="polite">
      <header className="panel-header">
        <div className="flex items-center gap-3">
          <span
            className={`grid size-10 shrink-0 place-items-center rounded-[var(--radius-md)] ${
              snapshot.status === "conflict" || snapshot.status === "failed"
                ? "bg-danger-bg text-danger"
                : "bg-accent text-primary"
            }`}
            aria-hidden
          >
            {snapshot.status === "conflict" || snapshot.status === "failed" ? (
              <AlertTriangle size={18} />
            ) : (
              <RefreshCw size={18} className={snapshot.status === "syncing" ? "animate-spin motion-reduce:animate-none" : undefined} />
            )}
          </span>
          <div className="min-w-0">
            <h2 className="section-title">{t("title")}</h2>
            <p className="mt-0.5 text-sm text-muted">
              {t(`status.${snapshot.status}`)} ·{" "}
              {snapshot.online ? t("online") : t("offline")}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 px-3 text-xs"
          disabled={busy}
          onClick={() =>
            void runAction(async () => {
              const report = await engine.sync({ force: true });
              if (report.failed > 0) setActionError(t("errors.syncFailed"));
            }, "errors.actionFailed")
          }
        >
          <RefreshCw size={15} aria-hidden /> {t("actions.retry")}
        </Button>
      </header>

      <div className="panel-body space-y-4">
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {STATUS_ORDER.map((status) => (
            <li key={status} data-status={status} className="rounded-[var(--radius-md)] border border-line bg-surface px-3 py-2">
              <span className="eyebrow">{t(`counts.${status}`)}</span>
              <strong className="mt-0.5 block text-lg font-semibold tabular-nums text-foreground">{snapshot[status]}</strong>
            </li>
          ))}
        </ul>

        {snapshot.total === 0 ? <p className="text-sm text-muted">{t("empty")}</p> : null}

        {snapshot.nextRetryAt !== undefined ? (
          <p className="text-sm text-muted tabular-nums">{t("nextRetryAt", { value: formatter.format(snapshot.nextRetryAt) })}</p>
        ) : null}
        {snapshot.lastSyncedAt !== undefined ? (
          <p className="text-sm text-muted tabular-nums">{t("lastSyncedAt", { value: formatter.format(snapshot.lastSyncedAt) })}</p>
        ) : null}
        {snapshot.lastError !== undefined ? (
          <Alert
            role="status"
            tone="danger"
            title={t("lastError", {
              value: resolveApiMessage(locale as Locale, { message: snapshot.lastError }),
            })}
            className="px-3 py-2"
          />
        ) : null}
        {snapshot.storageError !== undefined ? (
          <Alert
            role="status"
            tone="danger"
            title={t("storageError", {
              value: resolveApiMessage(locale as Locale, { message: snapshot.storageError }),
            })}
            className="px-3 py-2"
          />
        ) : null}
        {actionError !== undefined ? (
          <Alert role="alert" tone="danger" title={actionError} className="px-3 py-2" />
        ) : null}

        {conflicts.length > 0 ? (
          <div className="space-y-2 rounded-[var(--radius-md)] border border-warning bg-warning-bg p-3">
            <h3 className="section-title text-sm">{t("conflicts.title")}</h3>
            {conflicts.map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-line bg-card p-2 text-xs">
                <span className="text-muted tabular-nums">{entry.idempotencyKey}</span>
                <span className="tabular-nums">
                  {t("conflicts.versions", {
                    local: entry.conflict?.localVersion ?? entry.version,
                    remote: entry.conflict?.remoteVersion ?? entry.version,
                  })}
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void runAction(
                        () => engine.resolveConflict(entry.id, "SERVER_WINS"),
                        "errors.actionFailed",
                      )
                    }
                  >
                    {t("actions.useServer")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void runAction(
                        async () => {
                          const result = await engine.resolveConflict(entry.id, "LOCAL_WINS");
                          if (result.status === "pending") await engine.sync({ id: entry.id });
                        },
                        "errors.actionFailed",
                      )
                    }
                  >
                    {t("actions.useLocal")}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
