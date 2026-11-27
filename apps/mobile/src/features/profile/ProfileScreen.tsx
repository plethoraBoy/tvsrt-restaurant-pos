import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { AppCard, Badge, Button, ConfirmationDialog, PressableScale } from "@/components/design-system";
import { canUseScreen, type ScreenKey } from "@/features/settings/screenAccess";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { useSessionStore } from "@/store/session";

const MODULES: readonly {
  key: ScreenKey;
  label: string;
  route: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
}[] = [
  { key: "dashboard", label: "Dashboard", route: "/dashboard", icon: "view-dashboard-outline" },
  { key: "orders", label: "Orders", route: "/orders", icon: "receipt-outline" },
  { key: "tables", label: "Tables", route: "/tables", icon: "table-furniture" },
  { key: "kitchen", label: "Kitchen", route: "/kitchen", icon: "chef-hat" },
  { key: "customers", label: "Customers", route: "/customers", icon: "account-group-outline" },
  { key: "inventory", label: "Inventory", route: "/inventory", icon: "package-variant-closed" },
  { key: "reports", label: "Reports", route: "/reports", icon: "chart-bar" },
  { key: "shift", label: "Shift", route: "/shift", icon: "cash-register" },
];

/** Account summary and the full module directory behind the Profile tab. */
export function ProfileScreen() {
  const router = useRouter();
  const palette = useResolvedPalette();
  const user = useSessionStore((state) => state.user);
  const permissions = useSessionStore((state) => state.user?.permissions ?? null);
  const signOut = useSessionStore((state) => state.signOut);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const visible = MODULES.filter((module) => canUseScreen(permissions, module.key));

  return (
    <View className="flex-1 gap-4 px-4 py-4">
      <AppCard className="gap-2">
        <View className="flex-row items-center gap-3">
          <View className="h-14 w-14 items-center justify-center rounded-full bg-primary-light">
            <MaterialCommunityIcons name="account" size={28} color={palette.primary} />
          </View>
          <View className="min-w-0 flex-1 gap-0.5">
            <Text className="text-card-title font-bold text-foreground" numberOfLines={1}>
              {user?.name ?? "Team member"}
            </Text>
            <Text className="text-caption text-muted-foreground" numberOfLines={1}>
              {user?.username ?? user?.role ?? "POS user"}
            </Text>
          </View>
          <Badge label={user?.role ?? "User"} tone="primary" />
        </View>
        <Text className="text-caption text-muted-foreground">
          {permissions?.length ?? 0} permission{permissions?.length === 1 ? "" : "s"} granted by your server.
        </Text>
      </AppCard>

      <View className="gap-2">
        <Text className="text-label font-bold uppercase tracking-wide text-muted-foreground">Modules</Text>
        <View className="flex-row flex-wrap gap-2">
          {visible.map((module) => (
            <PressableScale
              key={module.key}
              onPress={() => router.push(module.route as never)}
              haptic="selection"
              accessibilityRole="button"
              accessibilityLabel={module.label}
              className="min-h-12 min-w-40 flex-1 flex-row items-center gap-2 rounded-xl border border-border bg-surface px-3"
            >
              <MaterialCommunityIcons name={module.icon} size={20} color={palette.primary} />
              <Text className="text-label font-semibold text-foreground">{module.label}</Text>
            </PressableScale>
          ))}
        </View>
        {visible.length === 0 ? (
          <AppCard>
            <Text className="text-body text-muted-foreground">
              No additional modules are granted for this account.
            </Text>
          </AppCard>
        ) : null}
      </View>

      <View className="flex-row gap-2">
        <View className="min-w-0 flex-1">
          <Button label="Open full settings" variant="outline" onPress={() => router.push("/settings")} block />
        </View>
        <View className="min-w-0 flex-1">
          <Button label="Sign out" variant="danger" onPress={() => setSignOutOpen(true)} block />
        </View>
      </View>

      <ConfirmationDialog
        visible={signOutOpen}
        title="Sign out?"
        description="You will need your PIN to sign back in."
        confirmLabel="Sign out"
        onCancel={() => setSignOutOpen(false)}
        onConfirm={() => {
          setSignOutOpen(false);
          void signOut().then(() => router.replace("/login"));
        }}
      />
    </View>
  );
}
