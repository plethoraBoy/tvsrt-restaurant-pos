import BottomSheetPrimitive, {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
} from "@gorhom/bottom-sheet";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useCallback, useMemo, type ReactNode } from "react";
import { Text, View } from "react-native";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { haptic } from "./haptics";
import { StyledSheetView } from "./lists";
import { PressableScale } from "./primitives";

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
  snapPoints?: (string | number)[];
  enablePanDownToClose?: boolean;
  accessibilityLabel?: string;
}

/**
 * Gesture-driven sheet built on @gorhom/bottom-sheet. Content uses remapped
 * NativeWind styles and bottom safe-area padding; the sheet never blocks the
 * UI with a spinner and haptics fire on snap changes.
 */
export function BottomSheet({
  visible,
  onClose,
  children,
  title,
  snapPoints: snapPointsProp,
  enablePanDownToClose = true,
  accessibilityLabel = "Bottom sheet",
}: BottomSheetProps) {
  const snapPoints = useMemo(() => snapPointsProp ?? ["50%", "90%"], [snapPointsProp]);
  const palette = useResolvedPalette();

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} pressBehavior="close" />
    ),
    [],
  );

  const handleChange = useCallback(
    (index: number) => {
      haptic("selection");
      if (index === -1) onClose();
    },
    [onClose],
  );

  return (
    <BottomSheetPrimitive
      index={visible ? 0 : -1}
      snapPoints={snapPoints}
      enablePanDownToClose={enablePanDownToClose}
      enableDynamicSizing={false}
      backdropComponent={renderBackdrop}
      onChange={handleChange}
      accessible
      accessibilityLabel={accessibilityLabel}
      handleIndicatorStyle={{ backgroundColor: palette.mutedForeground }}
    >
      <StyledSheetView className="flex-1 gap-3 px-4 pb-safe pt-2 md:px-6">
        {title ? (
          <View className="min-h-12 flex-row items-center justify-between gap-2">
            <Text className="flex-1 text-label font-semibold text-foreground" numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
            <PressableScale
              onPress={onClose}
              haptic="selection"
              accessibilityRole="button"
              accessibilityLabel="Close sheet"
              className="min-h-12 min-w-12 items-center justify-center rounded-sm hover:bg-muted focus:border-ring"
            >
              <MaterialCommunityIcons name="close" size={20} color={palette.mutedForeground} />
            </PressableScale>
          </View>
        ) : null}
        {children}
      </StyledSheetView>
    </BottomSheetPrimitive>
  );
}
