import { Component, type ErrorInfo, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BRAND } from "@/components/BrandLogo";
import { captureMobileException } from "@/lib/monitoring";

interface State {
  error: Error | null;
}

/** Last-resort JS error boundary with a readable native failure screen. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`${BRAND.applicationName} fatal render error`, error, info.componentStack);
    captureMobileException(error, { operation: "mobile.render.error" });
  }

  private reset = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
        <ScrollView contentContainerClassName="flex-grow justify-center gap-3 px-5 py-6">
          <Text className="text-caption font-bold uppercase tracking-widest text-primary">
            {BRAND.applicationName}
          </Text>
          <Text className="text-section font-extrabold text-foreground">The app hit an unexpected error</Text>
          <Text className="text-body text-muted-foreground">
            Share the details below with support. Your data has not been deleted.
          </Text>
          <View className="gap-2 rounded-2xl border border-border bg-surface p-4">
            <Text className="text-caption font-bold text-danger">ERROR</Text>
            <Text className="text-label text-foreground">{error.message || String(error)}</Text>
            {error.stack ? (
              <>
                <Text className="mt-2 text-caption font-bold text-muted-foreground">STACK</Text>
                <Text className="text-caption text-muted-foreground" selectable>
                  {error.stack}
                </Text>
              </>
            ) : null}
          </View>
          <Pressable
            className="min-h-primary items-center justify-center rounded-xl bg-primary px-6 py-3"
            onPress={this.reset}
            accessibilityRole="button"
            accessibilityLabel="Try again"
          >
            <Text className="text-center text-label font-bold text-primary-foreground">Try again</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }
}
