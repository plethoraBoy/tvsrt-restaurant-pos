"use client";

import { RefreshCw, TriangleAlert, Wifi, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { useConnectivity, type ConnectivityState } from "@/hooks/useConnectivity";

const statusConfig: Record<
  ConnectivityState,
  { labelKey: string; icon: typeof Wifi; className: string; pulse: boolean }
> = {
  online: {
    labelKey: "online",
    icon: Wifi,
    className: "text-success",
    pulse: false,
  },
  offline: {
    labelKey: "offline",
    icon: WifiOff,
    className: "text-danger",
    pulse: false,
  },
  syncing: {
    labelKey: "syncing",
    icon: RefreshCw,
    className: "text-warning",
    pulse: true,
  },
  "sync-failed": {
    labelKey: "syncFailed",
    icon: TriangleAlert,
    className: "text-danger",
    pulse: false,
  },
};

export default function ConnectivityBadge({
  showLabel = true,
  className,
}: {
  showLabel?: boolean;
  className?: string;
}) {
  const t = useTranslations("common.states");
  const { state } = useConnectivity();
  const config = statusConfig[state];
  const Icon = config.icon;

  return (
    <span
      className={cn("inline-flex min-w-0 items-center gap-1.5", config.className, className)}
      data-connectivity={state}
      title={t(config.labelKey)}
    >
      <Icon
        size={13}
        className={cn("shrink-0", config.pulse && "animate-spin motion-reduce:animate-none")}
        aria-hidden
      />
      {showLabel ? (
        <span className="truncate text-micro font-semibold">{t(config.labelKey)}</span>
      ) : (
        <span className="sr-only">{t(config.labelKey)}</span>
      )}
    </span>
  );
}
