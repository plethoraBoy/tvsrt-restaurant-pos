import { MaterialCommunityIcons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions, type BarcodeType } from "expo-camera";
import { useCallback, useRef } from "react";
import { Text, View } from "react-native";
import { EmptyState, LoadingDots } from "@/components/design-system";
import { useResolvedPalette } from "@/theme/useResolvedPalette";

/** QR + the common retail symbologies used for SKU labels. */
export const SELL_BARCODE_TYPES: readonly BarcodeType[] = ["qr", "ean13", "ean8", "upc_a", "upc_e", "code128"];

export interface BarCodeScannerProps {
  onScan: (code: string) => void;
}

/**
 * expo-camera barcode scanner. It is mounted only while the scan sheet is
 * visible, so the camera is released as soon as a code is read or the sheet
 * closes. The first scan wins; duplicate frames cannot add twice.
 */
export function BarCodeScanner({ onScan }: BarCodeScannerProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const scanned = useRef(false);
  const palette = useResolvedPalette();

  const handleScanned = useCallback(
    ({ data }: { data: string }) => {
      if (scanned.current || !data) return;
      scanned.current = true;
      onScan(data);
    },
    [onScan],
  );

  const enableCamera = useCallback(() => {
    void requestPermission();
  }, [requestPermission]);

  if (!permission) {
    return (
      <View
        className="min-h-80 flex-1 items-center justify-center gap-3 rounded-2xl border border-border bg-muted"
        accessibilityRole="progressbar"
        accessibilityLabel="Starting camera"
      >
        <LoadingDots colorClass="bg-primary" />
        <Text className="text-label text-muted-foreground">Starting camera…</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View className="min-h-80 flex-1 justify-center rounded-2xl border border-border bg-muted">
        <EmptyState
          title="Camera access is off"
          description="Allow camera access to scan product codes, or add products from the list instead."
          actionLabel="Enable camera"
          onAction={enableCamera}
          tone="warning"
          icon={<MaterialCommunityIcons name="camera-off-outline" size={40} color={palette.warning} />}
        />
      </View>
    );
  }

  return (
    <View
      className="min-h-80 flex-1 overflow-hidden rounded-2xl border border-border bg-muted"
      accessibilityRole="adjustable"
      accessibilityLabel="Barcode scanner"
    >
      <CameraView
        className="min-h-80 flex-1"
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: [...SELL_BARCODE_TYPES] }}
        onBarcodeScanned={handleScanned}
      />
    </View>
  );
}
