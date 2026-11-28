import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Button,
  Chip,
  ConnectionBadge,
  Input,
  NumericKeypad,
  haptic,
  useToast,
} from "@/components/design-system";
import { friendlyApiMessage } from "@/lib/api/errors";
import { safeBottomInset, safeTopInset } from "@/lib/safeArea";
import { useLocale } from "@/providers/LocaleProvider";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { useSessionStore } from "@/store/session";
import { usePinLogin } from "@/features/auth/usePinLogin";

export default function LoginScreen() {
  const router = useRouter();
  const toast = useToast();
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  const palette = useResolvedPalette();
  const login = usePinLogin();
  const serverUrl = useSessionStore((state) => state.serverUrl);
  const connectionStatus = useSessionStore((state) => state.connectionStatus);
  const recentUsers = useSessionStore((state) => state.recentUsers);
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);

  const selectUser = useCallback((name: string) => {
    haptic("selection");
    setUsername(name);
    setError(null);
    setPin("");
  }, []);

  const submit = useCallback(() => {
    login.mutate(
      { username, pin },
      {
        onSuccess: () => {
          toast.success(t("mobile.login.signedIn"));
          router.replace("/pos");
        },
        onError: (reason) => {
          const message = reason instanceof Error ? reason.message : friendlyApiMessage(reason);
          setError(message);
          setPin("");
        },
      },
    );
  }, [login, pin, router, t, toast, username]);

  const canSubmit = Boolean(username.trim()) && pin.length >= 4 && !login.isPending;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={8}
      className="flex-1 bg-background"
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        <View
          className="w-full max-w-onboarding self-center gap-5 px-4 md:px-6"
          style={{
            paddingTop: safeTopInset(insets.top) + 16,
            paddingBottom: safeBottomInset(insets.bottom) + 24,
          }}
        >
          <View className="gap-2">
            <View className="flex-row items-center gap-2">
              <View className="h-10 w-10 items-center justify-center rounded-lg bg-primary-light">
                <MaterialCommunityIcons name="account-lock-outline" size={20} color={palette.primary} />
              </View>
              <Text className="text-caption font-semibold uppercase tracking-wide text-primary">
                {t("mobile.login.step")}
              </Text>
            </View>
            <Text className="text-display font-extrabold text-foreground">{t("mobile.login.title")}</Text>
            <Text className="text-body text-muted-foreground" numberOfLines={1}>
              {serverUrl ?? t("mobile.login.noServer")}
            </Text>
            <View className="mt-2">
              <ConnectionBadge online={connectionStatus === "online"} />
            </View>
          </View>

          <View className="flex-col gap-4 md:flex-row md:items-start">
            <View className="gap-4 md:flex-1">
              {recentUsers.length ? (
                <View className="gap-2 rounded-lg border border-border bg-surface p-4 shadow-sm">
                  <Text className="text-label font-semibold text-foreground">{t("mobile.login.recentUsers")}</Text>
                  <View className="flex-row flex-wrap gap-2">
                    {recentUsers.map((user) => {
                      const label = user.username || user.name || user.id;
                      return (
                        <Chip
                          key={user.id || label}
                          label={label}
                          selected={username === label}
                          onPress={() => selectUser(label)}
                          icon={
                            <MaterialCommunityIcons
                              name="account-circle-outline"
                              size={18}
                              color={username === label ? palette.primary : palette.mutedForeground}
                            />
                          }
                        />
                      );
                    })}
                  </View>
                </View>
              ) : null}

              <Input
                label={t("mobile.login.username")}
                value={username}
                onChangeText={(value) => {
                  setUsername(value);
                  setError(null);
                }}
                placeholder={t("mobile.login.usernamePlaceholder")}
                autoCapitalize="none"
                autoCorrect={false}
                startElement={
                  <MaterialCommunityIcons name="account-outline" size={20} color={palette.mutedForeground} />
                }
                testID="pin-username"
              />
            </View>

            <View className="gap-3 rounded-lg border border-border bg-surface p-4 shadow-sm md:flex-1">
              <Text className="text-label font-semibold text-foreground">{t("mobile.login.pin")}</Text>
              <View
                accessible
                accessibilityRole="text"
                accessibilityLabel={
                  pin ? t("mobile.login.pinLength", { length: pin.length }) : t("mobile.login.noPin")
                }
                className="min-h-14 flex-row items-center justify-center gap-3 rounded-xl border border-border bg-background px-6"
              >
                <Text className="text-price-lg font-bold tabular-nums tracking-widest text-foreground">
                  {pin ? "•".repeat(pin.length) : "— — — —"}
                </Text>
              </View>

              <View className="items-center py-1">
                <NumericKeypad
                  value={pin}
                  onChange={(value) => {
                    setPin(value);
                    setError(null);
                  }}
                  decimal={false}
                  maxLength={8}
                  label={t("mobile.login.keypad")}
                  onConfirm={canSubmit ? submit : undefined}
                />
              </View>

              {error ? (
                <Text className="text-center text-label font-semibold text-danger" accessibilityRole="alert">
                  {error}
                </Text>
              ) : null}

              <Button
                label={t("mobile.login.signIn")}
                size="lg"
                block
                onPress={submit}
                disabled={!canSubmit}
                loading={login.isPending}
                testID="sign-in-button"
              />
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
