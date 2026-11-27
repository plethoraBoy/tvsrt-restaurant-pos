"use client";

import type { JSX } from "react";
import { useLocale, useTranslations } from "next-intl";
import { X } from "lucide-react";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@restaurant-pos/ui";
import { useNotificationCenter, type NotificationCenterCan } from "@/hooks/useNotificationCenter";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

export type { NotificationCenterItem } from "@/hooks/useNotificationCenter";

type NotificationCenterDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  can: NotificationCenterCan;
};

const badgeTone = {
  order: "info",
  stock: "warning",
  sync: "danger",
  info: "neutral",
} as const;

function formatRelativeTime(value: string | undefined, locale: string): string | undefined {
  if (!value) return undefined;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return undefined;

  const delta = timestamp - Date.now();
  const absolute = Math.abs(delta);
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });

  if (absolute < 60_000) return formatter.format(Math.round(delta / 1_000), "second");
  if (absolute < 3_600_000) return formatter.format(Math.round(delta / 60_000), "minute");
  if (absolute < 86_400_000) return formatter.format(Math.round(delta / 3_600_000), "hour");
  return formatter.format(Math.round(delta / 86_400_000), "day");
}

export default function NotificationCenterDialog({
  open,
  onOpenChange,
  can,
}: NotificationCenterDialogProps): JSX.Element | null {
  // Keep queries and browser storage access scoped to an open dialog.
  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <NotificationCenterContent can={can} onOpenChange={onOpenChange} />
    </Dialog>
  );
}

function NotificationCenterContent({
  can,
  onOpenChange,
}: {
  can: NotificationCenterCan;
  onOpenChange: (open: boolean) => void;
}): JSX.Element {
  const t = useTranslations();
  const locale = useLocale();
  const { items, unreadCount, dismissed, dismiss, dismissAll, isLoading } =
    useNotificationCenter(can);
  const dismissedIds = new Set(dismissed);

  return (
    <DialogContent closeLabel={t("common.actions.close")} className="max-w-md">
      <DialogHeader className="flex-row items-start justify-between gap-3">
        <DialogTitle className="text-base">
          {t("app.shell.notifications")}
          {unreadCount > 0 ? (
            <span className="ms-2 text-xs font-medium text-muted">{unreadCount}</span>
          ) : null}
        </DialogTitle>
        {items.length > 0 ? (
          <Button type="button" variant="ghost" size="sm" onClick={dismissAll} className="-my-1">
            {t("notifications.markAllRead")}
          </Button>
        ) : null}
      </DialogHeader>

      {items.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-line bg-surface p-6 text-center text-sm text-muted">
          {t("app.shell.noNotifications")}
        </div>
      ) : (
        <ul className="space-y-2" aria-busy={isLoading || undefined}>
          {items.map((item) => {
            const isRead = dismissedIds.has(item.id);
            const relativeTime = formatRelativeTime(item.createdAt, locale);
            return (
              <li key={item.id} className="relative">
                <Link
                  href={item.href}
                  aria-label={t("app.shell.viewNotification")}
                  onClick={() => onOpenChange(false)}
                  className={cn(
                    "block rounded-[var(--radius-md)] border border-line bg-card p-3 pe-10 outline-none transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary-readable",
                    isRead && "opacity-60",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Badge tone={badgeTone[item.kind]} size="sm">
                      {t(`notifications.kinds.${item.kind}`)}
                    </Badge>
                    {relativeTime ? (
                      <span className="ms-auto text-micro text-muted">{relativeTime}</span>
                    ) : null}
                  </span>
                  <span className="mt-1.5 block text-sm font-medium text-foreground">
                    {item.title}
                  </span>
                  {item.description ? (
                    <span className="mt-0.5 block text-xs text-muted">{item.description}</span>
                  ) : null}
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("notifications.clear")}
                  title={t("notifications.clear")}
                  onClick={() => dismiss(item.id)}
                  className="absolute end-2 top-2 text-muted"
                >
                  <X size={14} aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-micro text-muted">{t("app.shell.notificationsFromData")}</p>
    </DialogContent>
  );
}
