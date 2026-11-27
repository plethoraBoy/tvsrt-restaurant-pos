import "../../global.css";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { View } from "react-native";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { SessionBootstrap } from "@/features/auth/SessionBootstrap";
import { AppProviders } from "@/providers/AppProviders";
import { useAppTheme } from "@/providers/ThemeProvider";
import { themeVars } from "@/theme";

function RootNavigator() {
  const { resolvedTheme } = useAppTheme();
  return (
    <GestureHandlerRootView className="flex-1">
      <View
        className={resolvedTheme === "dark" ? "dark flex-1" : "flex-1"}
        style={themeVars(resolvedTheme)}
      >
        <StatusBar style={resolvedTheme === "dark" ? "light" : "dark"} />
        <Stack screenOptions={{ headerShown: false, animation: "fade" }} />
      </View>
    </GestureHandlerRootView>
  );
}

export default function RootLayout() {
  return (
    <AppErrorBoundary>
      {/* Screens read safe-area insets via useSafeAreaInsets/SafeAreaView.
          Without this provider the inset defaults are wrong on Android and
          push the whole POS shell hundreds of pixels down the screen. */}
      <SafeAreaProvider>
        <AppProviders>
          <SessionBootstrap>
            <RootNavigator />
          </SessionBootstrap>
        </AppProviders>
      </SafeAreaProvider>
    </AppErrorBoundary>
  );
}
