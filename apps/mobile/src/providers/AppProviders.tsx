import { QueryClientProvider } from "@tanstack/react-query";
import * as Network from "expo-network";
import { useEffect, useState, type ReactNode } from "react";
import { AppState, Text, useColorScheme, View } from "react-native";
import { BRAND, BrandLogo } from "@/components/BrandLogo";
import { ToastProvider } from "@/components/design-system";
import { getApiBaseUrl, setApiBaseUrl } from "@/lib/api";
import { hydrateDeviceId } from "@/lib/api/deviceHeaders";
import { discoverBackendUrl, resolveInitialBackendUrl } from "@/lib/backendDiscovery";
import { installUnhandledRejectionReporter, reportBootFailure } from "@/lib/bootSafety";
import { OfflineQueueBridge } from "@/features/offline";
import { RealtimeProvider } from "@/features/realtime/RealtimeProvider";
import { queryClient } from "@/lib/queryClient";
import { translate } from "@/lib/i18n";
import { registerForPushNotifications } from "@/lib/notifications";
import { readOfflineSession } from "@/lib/offlineSession";
import { hydrateTokens, resetTokenHydration } from "@/lib/secureTokenStorage";
import { useCartStore } from "@/stores/cart";
import { useLocalOrdersStore } from "@/stores/localOrders";
import { useNotificationStore } from "@/stores/notifications";
import { useOfflineStore } from "@/stores/offline";
import { usePreferencesStore } from "@/stores/preferences";
import { AccessProvider } from "./AccessProvider";
import { AuthProvider } from "./AuthProvider";
import { LocaleProvider } from "./LocaleProvider";
import { SyncProvider } from "./SyncProvider";
import { ThemeProvider } from "./ThemeProvider";

function Splash() {
  const scheme = useColorScheme();
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background">
      <BrandLogo
        variant="symbol"
        theme={scheme === "dark" ? "dark" : "light"}
        width={84}
        accessibilityLabel={BRAND.restaurantName}
      />
      <Text className="text-body font-semibold text-foreground">{translate("en", "app.name")}</Text>
    </View>
  );
}

function BootGate({
  children,
}: {
  children: (offlineAccess: boolean) => ReactNode;
}) {
  const [ready, setReady] = useState(false);
  const [offlineAccess, setOfflineAccess] = useState(false);

  useEffect(() => {
    let active = true;
    let networkSubscription: { remove: () => void } | null = null;
    let appStateSubscription: { remove: () => void } | null = null;
    let discoveryRun = 0;

    const removeUnhandledRejectionReporter = installUnhandledRejectionReporter();

    const applyBackend = async () => {
      const run = ++discoveryRun;
      let backendUrl: string;
      try {
        backendUrl = await discoverBackendUrl();
      } catch (error) {
        reportBootFailure("discover backend", error);
        return; // Keep the last known-good URL; discovery is best-effort.
      }
      if (!active || run !== discoveryRun) return;
      try {
        setApiBaseUrl(backendUrl);
      } catch (error) {
        reportBootFailure("apply backend URL", error);
      }
    };

    void (async () => {
      try {
        // One broken hydrator must not discard the rest of the persisted state.
        const bootResults = await Promise.allSettled([
          readOfflineSession(),
          hydrateTokens(),
          usePreferencesStore.getState().hydrate(),
          useCartStore.getState().hydrate(),
          useOfflineStore.getState().hydrate(),
          useNotificationStore.getState().hydrate(),
          useLocalOrdersStore.getState().hydrate(),
          // Local-only: never probe the network before rendering the login screen.
          resolveInitialBackendUrl(),
          hydrateDeviceId(),
        ]);
        if (!active) return;

        bootResults.forEach((result, index) => {
          if (result.status === "rejected") reportBootFailure(`boot step ${index}`, result.reason);
        });

        const offlineSession = bootResults[0];
        const initialBackend = bootResults[7];
        if (offlineSession?.status === "fulfilled") setOfflineAccess(offlineSession.value);
        const backendUrl =
          initialBackend?.status === "fulfilled" ? initialBackend.value : getApiBaseUrl();
        try {
          setApiBaseUrl(backendUrl);
        } catch (error) {
          reportBootFailure("set initial backend URL", error);
        }
      } catch (error) {
        // Final guard: a storage/native-module failure can never leave a blank splash.
        reportBootFailure("boot gate", error);
        if (active) setOfflineAccess(false);
      } finally {
        if (active) setReady(true);
      }

      void registerForPushNotifications().catch((error) =>
        reportBootFailure("push notification registration", error),
      );

      // Discovery runs after the UI is interactive and is time-boxed internally.
      void applyBackend().catch((error) => reportBootFailure("background discovery", error));

      try {
        networkSubscription = Network.addNetworkStateListener(() => {
          void applyBackend().catch((error) => reportBootFailure("network change", error));
        });
        appStateSubscription = AppState.addEventListener("change", (state) => {
          if (state !== "active") return;
          resetTokenHydration();
          void applyBackend().catch((error) => reportBootFailure("foreground discovery", error));
        });
      } catch (error) {
        reportBootFailure("subscribe to connectivity events", error);
      }
    })();

    return () => {
      active = false;
      networkSubscription?.remove();
      appStateSubscription?.remove();
      removeUnhandledRejectionReporter();
    };
  }, []);

  if (!ready) return <Splash />;
  return <>{children(offlineAccess)}</>;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <BootGate>
        {(offlineAccess) => (
          <LocaleProvider>
            <ThemeProvider>
              <AuthProvider initialOfflineAccess={offlineAccess}>
                <AccessProvider>
                  <ToastProvider>
                    <SyncProvider>
                      <OfflineQueueBridge />
                      <RealtimeProvider>{children}</RealtimeProvider>
                    </SyncProvider>
                  </ToastProvider>
                </AccessProvider>
              </AuthProvider>
            </ThemeProvider>
          </LocaleProvider>
        )}
      </BootGate>
    </QueryClientProvider>
  );
}
