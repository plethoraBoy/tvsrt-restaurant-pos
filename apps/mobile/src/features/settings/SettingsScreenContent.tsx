import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import {
  AppCard,
  Badge,
  Button,
  Chip,
  ConfirmationDialog,
  ConnectionBadge,
  Toast,
  haptic,
  type ToastTone,
} from "@/components/design-system";
import { presentQueueStatus } from "@/features/offline/conflictPresentation";
import { APPEARANCE_OPTIONS, DESKTOP_PRINTER, LANGUAGE_OPTIONS, serverHostLabel } from "@/lib/api/settings";
import { useAccess } from "@/providers/AccessProvider";
import { useLocale } from "@/providers/LocaleProvider";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { useSessionStore } from "@/store/session";
import { usePreferencesStore } from "@/stores/preferences";
import { useServerProbe } from "./hooks";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text className="text-label font-bold uppercase tracking-wide text-muted-foreground">{title}</Text>
      {children}
    </View>
  );
}

/** Server, printer placeholder, appearance, language and logout. */
export function SettingsScreenContent() {
  const palette = useResolvedPalette();
  const router = useRouter();
  const { localeDisplayName } = useLocale();
  const { permissions } = useAccess();
  const probe = useServerProbe();
  const serverUrl = useSessionStore((state) => state.serverUrl);
  const pairingToken = useSessionStore((state) => state.pairingToken);
  const user = useSessionStore((state) => state.user);
  const connectionStatus = useSessionStore((state) => state.connectionStatus);
  const pendingSync = useSessionStore((state) => state.pendingSync);
  const signOut = useSessionStore((state) => state.signOut);
  const forgetConnection = useSessionStore((state) => state.forgetConnection);
  const { appearance, locale, setAppearance, setLocale } = usePreferencesStore();
  const [notice, setNotice] = useState<{ message: string; tone: ToastTone } | null>(null);
  const [signOutOpen, setSignOutOpen] = useState(false);

  const notify = (message: string, tone: ToastTone = "info") => setNotice({ message, tone });

  const checkConnection = () => {
    haptic("selection");
    probe.mutate(
      { serverUrl, pairingToken },
      {
        onSuccess: () => {
          haptic("success");
          notify("Server is online.", "success");
        },
        onError: (error) => {
          haptic("error");
          notify(error instanceof Error ? error.message : "Couldn't reach the server.", "error");
        },
      },
    );
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace("/login");
  };

  const handleForget = async () => {
    await forgetConnection();
    router.replace("/connect");
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="mx-auto w-full max-w-[1100px] gap-4 px-4 pb-8 pt-3 md:px-6"
      showsVerticalScrollIndicator={false}
    >
      <View className="gap-0.5">
        <Text className="text-section font-extrabold text-foreground">Settings</Text>
        <Text className="text-caption text-muted-foreground" numberOfLines={1}>
          {user?.name ? `${user.name}${user.role ? ` · ${user.role}` : ""}` : "Device preferences"}
        </Text>
      </View>

      {notice ? (
        <Toast id={0} message={notice.message} tone={notice.tone} onDismiss={() => setNotice(null)} />
      ) : null}

      {/* Tablet: two columns of grouped sections; phone: a single stack. */}
      <View className="flex-col gap-4 md:flex-row md:items-start">
        <View className="min-w-0 flex-1 gap-4">
          <Section title="Server connection">
            <AppCard className="gap-3">
              <View className="min-h-12 flex-row items-center justify-between gap-2">
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text className="text-card-title font-bold text-foreground" numberOfLines={1}>
                    {serverHostLabel(serverUrl)}
                  </Text>
                  <Text className="text-caption text-muted-foreground" numberOfLines={1}>
                    {pairingToken ? "Pairing token saved" : "No pairing token configured"}
                  </Text>
                </View>
                <ConnectionBadge compact online={connectionStatus === "online"} />
              </View>
              <View className="flex-row flex-wrap gap-2">
                <Button
                  label="Check connection"
                  size="sm"
                  variant="outline"
                  onPress={checkConnection}
                  loading={probe.isPending}
                />
                <Button
                  label="Change server"
                  size="sm"
                  variant="secondary"
                  onPress={() => router.push("/connect")}
                  iconLeft={<MaterialCommunityIcons name="lan-connect" size={17} color={palette.foreground} />}
                />
                <Button label="Forget server" size="sm" variant="ghost" onPress={() => void handleForget()} />
              </View>
              <Text className="text-caption text-muted-foreground">
                The phone and desktop must be on the same Wi-Fi. Use the desktop QR code to re-pair after a network change.
              </Text>
            </AppCard>
          </Section>

          <Section title="Sync status">
            <AppCard className="gap-2">
              <View className="min-h-12 flex-row items-center gap-3">
                <View className="h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-muted">
                  <MaterialCommunityIcons name="sync" size={22} color={palette.mutedForeground} />
                </View>
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text className="text-card-title font-bold text-foreground">
                    {presentQueueStatus(pendingSync > 0 ? "PENDING" : "SYNCED", pendingSync).label}
                  </Text>
                  <Text className="text-caption text-muted-foreground" numberOfLines={2}>
                    {pendingSync > 0
                      ? `${pendingSync} sale${pendingSync === 1 ? "" : "s"} queued on this device.`
                      : "All recorded sales are synced."}
                  </Text>
                </View>
                <Badge label={String(pendingSync)} tone={pendingSync > 0 ? "warning" : "success"} />
              </View>
              <Text className="text-caption text-muted-foreground">
                Queued sales keep their original idempotency key and are retried automatically.
              </Text>
            </AppCard>
          </Section>

          <Section title="Printer">
            <AppCard className="gap-3">
              <View className="min-h-12 flex-row items-center gap-3">
                <View className="h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-muted">
                  <MaterialCommunityIcons name="printer-outline" size={22} color={palette.mutedForeground} />
                </View>
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text className="text-card-title font-bold text-foreground" numberOfLines={1}>
                    {DESKTOP_PRINTER.title}
                  </Text>
                  <Text className="text-caption text-muted-foreground" numberOfLines={1}>
                    {DESKTOP_PRINTER.status}
                  </Text>
                </View>
              </View>
              <Text className="text-body text-muted-foreground">{DESKTOP_PRINTER.description}</Text>
            </AppCard>
          </Section>
        </View>

        <View className="min-w-0 flex-1 gap-4">
          <Section title="Appearance">
            <AppCard className="flex-row flex-wrap gap-2">
              {APPEARANCE_OPTIONS.map((option) => (
                <Chip
                  key={option.value}
                  label={option.label}
                  selected={appearance === option.value}
                  onPress={() => {
                    void setAppearance(option.value);
                    notify(`Theme set to ${option.label}.`, "info");
                  }}
                />
              ))}
            </AppCard>
          </Section>

          <Section title="Language">
            <View className="gap-2">
              <AppCard className="flex-row flex-wrap gap-2">
                {LANGUAGE_OPTIONS.map((option) => (
                  <Chip
                    key={option.value}
                    label={option.label}
                    selected={locale === option.value}
                    onPress={() => {
                      void setLocale(option.value);
                      notify(`Language set to ${localeDisplayName}.`, "info");
                    }}
                  />
                ))}
              </AppCard>
            </View>
          </Section>

          <Section title="Account">
            <AppCard className="gap-2">
              <View className="min-h-12 flex-row items-center justify-between gap-2">
                <Text className="text-label text-muted-foreground">Name</Text>
                <Text className="text-label font-semibold text-foreground" numberOfLines={1}>
                  {user?.name ?? "Unknown"}
                </Text>
              </View>
              <View className="min-h-12 flex-row items-center justify-between gap-2">
                <Text className="text-label text-muted-foreground">Permissions</Text>
                <Text className="text-label tabular-nums text-foreground">{permissions?.length ?? 0} granted</Text>
              </View>
              <View className="my-1 h-px bg-border" />
              <Button
                label="Sign out"
                variant="danger"
                onPress={() => setSignOutOpen(true)}
                iconLeft={<MaterialCommunityIcons name="logout" size={18} color={palette.primaryForeground} />}
              />
            </AppCard>
          </Section>
          <ConfirmationDialog
            visible={signOutOpen}
            title="Sign out?"
            description="You will need your PIN to sign back in."
            confirmLabel="Sign out"
            tone="danger"
            onCancel={() => setSignOutOpen(false)}
            onConfirm={() => {
              setSignOutOpen(false);
              void handleSignOut();
            }}
          />
        </View>
      </View>
    </ScrollView>
  );
}
