import { MaterialCommunityIcons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Button,
  ConnectionBadge,
  Input,
  haptic,
  useToast,
} from "@/components/design-system";
import { useConnection } from "@/features/connection/useConnection";
import { friendlyApiMessage } from "@/lib/api/errors";
import { lanUrlHint, normalizeLanUrl, parsePairingPayload } from "@/lib/api/url";
import { safeBottomInset, safeTopInset } from "@/lib/safeArea";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { useSessionStore } from "@/store/session";

export default function ConnectScreen() {
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const palette = useResolvedPalette();
  const connection = useConnection();
  const status = useSessionStore((state) => state.connectionStatus);
  const [address, setAddress] = useState("");
  const [pairingToken, setPairingToken] = useState("");
  const [addressError, setAddressError] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const lastScan = useRef(0);

  const handleScanned = useCallback(
    (result: { data: string }) => {
      const now = Date.now();
      if (now - lastScan.current < 2000) return;
      lastScan.current = now;
      haptic("selection");
      try {
        const parsed = parsePairingPayload(result.data);
        setAddress(parsed.serverUrl);
        setPairingToken(parsed.token ?? "");
        setAddressError(null);
        toast.success("QR code captured. Review the details, then connect.");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "That QR code could not be read.");
      }
    },
    [toast],
  );

  const connect = useCallback(() => {
    let serverUrl: string;
    try {
      serverUrl = normalizeLanUrl(address);
      setAddressError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "That server address is not valid.";
      setAddressError(message);
      haptic("error");
      toast.error(message);
      return;
    }
    connection.mutate(
      { serverUrl, pairingToken },
      {
        onSuccess: () => router.replace("/login"),
        onError: (error) => toast.error(error instanceof Error ? error.message : friendlyApiMessage(error)),
      },
    );
  }, [address, connection, pairingToken, router, toast]);

  const cameraAvailable = Platform.OS !== "web" && permission?.granted;
  const showCameraRequest = Platform.OS !== "web" && permission && !permission.granted;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={8}
      className="flex-1 bg-background"
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        <View
          className="w-full max-w-[720px] self-center gap-4 px-4 md:px-6"
          style={{
            paddingTop: safeTopInset(insets.top) + 16,
            paddingBottom: safeBottomInset(insets.bottom) + 24,
          }}
        >
          <View className="gap-2">
            <View className="flex-row items-center gap-2">
              <View className="h-10 w-10 items-center justify-center rounded-lg bg-primary-light">
                <MaterialCommunityIcons name="lan-connect" size={20} color={palette.primary} />
              </View>
              <Text className="text-caption font-semibold uppercase tracking-wide text-primary">Step 1 of 2</Text>
            </View>
            <Text className="text-display font-extrabold text-foreground">Connect to your register</Text>
            <Text className="text-body text-muted-foreground">
              Scan the QR code on the desktop app, or enter its local network address.
            </Text>
            <View className="mt-2">
              <ConnectionBadge online={status === "online"} />
            </View>
          </View>

          <View className="flex-col gap-4 md:flex-row md:items-start">
            <View className="md:flex-1">
              <View className="overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
                {cameraAvailable ? (
                  <CameraView
                    className="h-60 w-full"
                    barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                    onBarcodeScanned={handleScanned}
                  />
                ) : (
                  <View className="min-h-40 items-center justify-center gap-3 px-4 py-6">
                    <MaterialCommunityIcons name="qrcode-scan" size={40} color={palette.mutedForeground} />
                    <Text className="text-center text-label text-muted-foreground">
                      {showCameraRequest
                        ? "Camera access is off. Scanning is optional — manual entry works too."
                        : "Camera is unavailable here. Enter the address below."}
                    </Text>
                    {showCameraRequest ? (
                      <Button
                        label="Enable camera"
                        variant="secondary"
                        size="sm"
                        onPress={() => void requestPermission()}
                      />
                    ) : null}
                  </View>
                )}
              </View>
            </View>

            <View className="md:flex-1">
              <View className="gap-4 rounded-lg border border-border bg-surface p-4 shadow-sm">
                <Input
                  label="Server address"
                  value={address}
                  onChangeText={setAddress}
                  placeholder="192.168.1.20:3000"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  returnKeyType="go"
                  onSubmitEditing={connect}
                  error={addressError}
                  helperText={`Saved as ${lanUrlHint(address)}`}
                  startElement={
                    <MaterialCommunityIcons name="server-network" size={20} color={palette.mutedForeground} />
                  }
                  testID="server-address"
                />
                <Input
                  label="Pairing token"
                  value={pairingToken}
                  onChangeText={setPairingToken}
                  placeholder="Shared secret (if required)"
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry
                  helperText="Optional. Leave blank if the server has no POS_PAIRING_TOKEN."
                  startElement={
                    <MaterialCommunityIcons name="key-outline" size={20} color={palette.mutedForeground} />
                  }
                  testID="pairing-token"
                />
                <Button
                  label="Connect"
                  size="lg"
                  block
                  onPress={connect}
                  loading={connection.isPending}
                  testID="connect-button"
                />
              </View>
            </View>
          </View>

          <View className="flex-row items-start gap-2">
            <MaterialCommunityIcons name="information-outline" size={16} color={palette.mutedForeground} />
            <Text className="min-w-0 flex-1 text-caption text-muted-foreground">
              mDNS discovery is not enabled in this build. Use the QR code or type the address. Both devices must be on
              the same Wi-Fi network.
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
