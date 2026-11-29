"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { ToastProvider } from "@restaurant-pos/ui";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useDesktopOfflineBanner, useDesktopShortcuts } from "@/hooks/useDesktopShortcuts";
import { createQueryClient } from "@/lib/query/client";
import { requestPersistentStorage } from "@/lib/offline/cache";
import { getWebSyncEngine } from "@/lib/offlineQueue";
import { applyThemeBuilder, useThemeBuilderStore } from "@/store/themeBuilderStore";
import { resolveTheme, useThemeModeAuthority, useThemeStore } from "@/store/themeStore";

export default function Providers({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const [queryClient] = useState(() => createQueryClient());
  const { preference, resolvedMode, applyPreference } = useThemeModeAuthority();
  const hydrateTheme = useThemeStore((state) => state.hydrate);
  const themeBuilderConfig = useThemeBuilderStore((state) => state.config);
  const themeBuilderPreview = useThemeBuilderStore((state) => state.previewConfig);
  const hydrateThemeBuilder = useThemeBuilderStore((state) => state.hydrate);
  const desktopOffline = useDesktopOfflineBanner();

  useDesktopShortcuts();

  useEffect(() => {
    hydrateTheme();
    hydrateThemeBuilder();
    void requestPersistentStorage();
  }, [hydrateTheme, hydrateThemeBuilder]);

  useEffect(() => {
    // The shared sync engine is app-wide, not a /settings concern: lease it
    // once here so queued orders/payments flush from every route. SyncStatus
    // leases the same engine again without creating a second timer.
    return getWebSyncEngine().start();
  }, []);

  useEffect(() => {
    applyPreference(preference);
    applyThemeBuilder(themeBuilderPreview ?? themeBuilderConfig, resolvedMode);
  }, [preference, resolvedMode, applyPreference, themeBuilderConfig, themeBuilderPreview]);

  useEffect(() => {
    if (preference !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      applyPreference("system");
      applyThemeBuilder(themeBuilderPreview ?? themeBuilderConfig, resolveTheme("system"));
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [preference, applyPreference, themeBuilderConfig, themeBuilderPreview]);

  return (
    <>
      {desktopOffline.available && !desktopOffline.online ? (
        <div
          data-pos-offline-banner
          role="status"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            zIndex: "var(--z-toast, 60)",
            padding: "var(--theme-card-padding, 12px)",
            background: "var(--danger-bg)",
            color: "var(--danger)",
            font: "var(--theme-font-size-body, 14px) var(--font-body, system-ui, sans-serif)",
            textAlign: "center",
          }}
        >
          {desktopOffline.pending > 0
            ? `${t("common.states.offline")} · ${t("offline.pending", { count: desktopOffline.pending })}`
            : t("common.states.offline")}
        </div>
      ) : null}
      <QueryClientProvider client={queryClient}>
        <ToastProvider
          label={t("common.toast.label")}
          closeLabel={t("common.actions.close")}
        >
          {children}
        </ToastProvider>
      </QueryClientProvider>
    </>
  );
}
