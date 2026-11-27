import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Locale } from "@restaurant-pos/configuration";
import { FlashList, type ListRenderItem } from "@shopify/flash-list";
import { memo, useCallback, useMemo, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import {
  AppCard,
  AppInput,
  Badge,
  BottomSheet,
  Button,
  EmptyState,
  Skeleton,
  Tabs,
  haptic,
} from "@/components/design-system";
import { BarCodeScanner } from "@/features/sell/BarCodeScanner";
import { friendlyApiMessage } from "@/lib/api/errors";
import { findVariantBySku, type SellProduct } from "@/lib/api/products";
import { formatMoney, formatQuantity } from "@/lib/money";
import { useAccess } from "@/providers/AccessProvider";
import { useLocale } from "@/providers/LocaleProvider";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { PRODUCT_SECTION_PERMISSIONS } from "@/features/settings/screenAccess";
import { useIngredientStock, useStockProducts } from "./hooks";
import type { StockRow } from "./stock";

type Section = "items" | "ingredients" | "lookup";

/** Menu row: name + variant count on the left, price + availability on the right. */
const ProductRow = memo(function ProductRow({ item, locale }: { item: SellProduct; locale: Locale }) {
  return (
    <View
      className="min-h-16 w-full flex-row items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-3 py-2.5 shadow-sm"
      accessibilityRole="none"
      accessibilityLabel={`${item.name}, ${formatMoney(item.priceMinor, locale)}, ${item.available ? "available" : "unavailable"}`}
    >
      <View className="min-w-0 flex-1 gap-1">
        <Text className="text-card-title font-bold text-foreground" numberOfLines={1}>
          {item.name}
        </Text>
        <Text className="text-caption text-muted-foreground" numberOfLines={1}>
          {item.variants.length} {item.variants.length === 1 ? "variant" : "variants"}
          {item.variants.some((variant) => variant.sku) ? " · SKU labels enabled" : ""}
        </Text>
      </View>
      <View className="shrink-0 items-end gap-1">
        <Text className="text-price font-bold tabular-nums text-foreground">
          {formatMoney(item.priceMinor, locale)}
        </Text>
        <Badge label={item.available ? "Available" : "Unavailable"} tone={item.available ? "success" : "warning"} />
      </View>
    </View>
  );
});

/** Ingredient stock row: quantity is a count, never money. */
const StockRowItem = memo(function StockRowItem({ item, locale }: { item: StockRow; locale: Locale }) {
  return (
    <View
      className="min-h-16 w-full flex-row items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-3 py-2.5 shadow-sm"
      accessibilityRole="none"
      accessibilityLabel={`${item.name}, ${formatQuantity(item.quantity, locale)} ${item.unit ?? ""} in stock`}
    >
      <View className="min-w-0 flex-1 gap-1">
        <Text className="text-card-title font-bold text-foreground" numberOfLines={1}>
          {item.name}
        </Text>
        <Text className="text-caption text-muted-foreground" numberOfLines={1}>
          Minimum {formatQuantity(item.minStock, locale)} {item.unit ?? ""}
        </Text>
      </View>
      <View className="shrink-0 items-end gap-1">
        <Text className="text-price font-bold tabular-nums text-foreground">
          {formatQuantity(item.quantity, locale)} {item.unit ?? ""}
        </Text>
        {item.lowStock ? <Badge label="Low stock" tone="warning" dot /> : null}
      </View>
    </View>
  );
});

/** Two-line placeholder matching both virtualized list rows. */
function ListSkeleton() {
  return (
    <View className="gap-2 rounded-2xl border border-border bg-surface p-3">
      <View className="flex-row justify-between gap-3">
        <Skeleton width="45%" height={16} />
        <Skeleton width={72} height={20} />
      </View>
      <Skeleton width="62%" height={12} />
    </View>
  );
}

/** Quick stock view + SKU lookup, both gated by real backend grants. */
export function ProductsScreenContent() {
  const palette = useResolvedPalette();
  const { locale } = useLocale();
  const { can } = useAccess();
  const canStock = can(PRODUCT_SECTION_PERMISSIONS.stock);
  const canLookup = can(PRODUCT_SECTION_PERMISSIONS.lookup);
  const productsQuery = useStockProducts();
  const stockQuery = useIngredientStock();
  const [section, setSection] = useState<Section>("items");
  const [sku, setSku] = useState("");
  const [scanning, setScanning] = useState(false);

  const sections = useMemo(() => {
    const options: { key: Section; label: string }[] = [];
    if (canLookup) {
      options.push({ key: "items", label: "Items" }, { key: "lookup", label: "Barcode lookup" });
    }
    if (canStock) options.push({ key: "ingredients", label: "Ingredient stock" });
    return options;
  }, [canLookup, canStock]);
  const active: Section | undefined = sections.find((option) => option.key === section)?.key ?? sections[0]?.key;

  const products = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);
  const stockRows = useMemo(() => stockQuery.data ?? [], [stockQuery.data]);
  const lowStock = useMemo(() => stockRows.filter((row) => row.lowStock), [stockRows]);
  const match = useMemo(() => (sku.trim() ? findVariantBySku(products, sku) : null), [products, sku]);

  const renderProduct = useCallback<ListRenderItem<SellProduct>>(
    ({ item }) => <ProductRow item={item} locale={locale} />,
    [locale],
  );

  const renderStock = useCallback<ListRenderItem<StockRow>>(
    ({ item }) => <StockRowItem item={item} locale={locale} />,
    [locale],
  );

  const productKey = useCallback((item: SellProduct) => item.id, []);
  const stockKey = useCallback((item: StockRow) => item.id, []);

  if (!active) {
    return (
      <View className="flex-1 items-center justify-center bg-background px-4">
        <EmptyState
          title="Products aren't available"
          description="Your role needs menu.view or inventory.view to see this screen."
          icon={<MaterialCommunityIcons name="lock-outline" size={40} color={palette.mutedForeground} />}
        />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <View className="shrink-0 gap-3 px-4 pb-3 pt-3 md:px-6">
        <View className="gap-0.5">
          <Text className="text-section font-extrabold text-foreground">Products & stock</Text>
          <Text className="text-caption text-muted-foreground">Menu prices, ingredient levels and SKU lookup</Text>
        </View>
        <Tabs options={sections} value={active} onChange={(value) => setSection(value)} label="Product sections" />
      </View>

      {active === "items" ? (
        <View className="min-h-0 flex-1 px-4 md:px-6">
          <FlashList
            data={products}
            keyExtractor={productKey}
            renderItem={renderProduct}
            drawDistance={300}
            contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={productsQuery.isFetching} onRefresh={() => void productsQuery.refetch()} />
            }
            ListHeaderComponent={
              <Text className="mb-2 text-caption text-muted-foreground">
                Prices from /menu-items · {products.length} items
              </Text>
            }
            ListEmptyComponent={
              productsQuery.isLoading ? (
                <View className="gap-2" accessibilityRole="progressbar" accessibilityLabel="Loading products">
                  <ListSkeleton />
                  <ListSkeleton />
                  <ListSkeleton />
                </View>
              ) : productsQuery.isError ? (
                <EmptyState
                  title="Couldn't load products"
                  description={friendlyApiMessage(productsQuery.error)}
                  actionLabel="Try again"
                  onAction={() => void productsQuery.refetch()}
                  icon={<MaterialCommunityIcons name="wifi-off" size={40} color={palette.mutedForeground} />}
                  tone="warning"
                />
              ) : (
                <EmptyState
                  title="No menu items"
                  description="Add items on the desktop app to see them here."
                  icon={<MaterialCommunityIcons name="silverware-fork-knife" size={40} color={palette.mutedForeground} />}
                />
              )
            }
          />
        </View>
      ) : null}

      {active === "ingredients" ? (
        <View className="min-h-0 flex-1 px-4 md:px-6">
          <FlashList
            data={stockRows}
            keyExtractor={stockKey}
            renderItem={renderStock}
            drawDistance={300}
            contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={stockQuery.isFetching} onRefresh={() => void stockQuery.refetch()} />
            }
            ListHeaderComponent={
              <View className="mb-2 gap-1">
                <Text className="text-caption text-muted-foreground">
                  Live ingredient stock from /ingredients/inventory · {stockRows.length} records
                </Text>
                {lowStock.length ? (
                  <Badge
                    label={`${lowStock.length} low stock`}
                    tone="warning"
                    dot
                    accessibilityLabel={`${lowStock.length} ingredients low on stock`}
                  />
                ) : null}
              </View>
            }
            ListEmptyComponent={
              stockQuery.isLoading ? (
                <View className="gap-2" accessibilityRole="progressbar" accessibilityLabel="Loading stock">
                  <ListSkeleton />
                  <ListSkeleton />
                </View>
              ) : stockQuery.isError ? (
                <EmptyState
                  title="Couldn't load stock"
                  description={friendlyApiMessage(stockQuery.error)}
                  actionLabel="Try again"
                  onAction={() => void stockQuery.refetch()}
                  icon={<MaterialCommunityIcons name="wifi-off" size={40} color={palette.mutedForeground} />}
                  tone="warning"
                />
              ) : (
                <EmptyState
                  title="No stock records"
                  description="Ingredient levels appear here once stock is recorded."
                  icon={<MaterialCommunityIcons name="package-variant-closed" size={40} color={palette.mutedForeground} />}
                />
              )
            }
          />
        </View>
      ) : null}

      {active === "lookup" ? (
        <ScrollView
          className="min-h-0 flex-1"
          contentContainerClassName="mx-auto w-full max-w-[1100px] gap-4 px-4 pb-8 pt-1 md:px-6"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <AppCard className="gap-3">
            <AppInput
              label="SKU or barcode"
              value={sku}
              onChangeText={setSku}
              placeholder="e.g. DOSA-L"
              helperText="Matches MenuVariant.sku, ignoring case and spaces."
              endElement={<MaterialCommunityIcons name="barcode" size={20} color={palette.mutedForeground} />}
            />
            <Button
              label="Scan barcode"
              variant="outline"
              onPress={() => {
                haptic("selection");
                setScanning(true);
              }}
              iconLeft={<MaterialCommunityIcons name="barcode-scan" size={18} color={palette.foreground} />}
            />
          </AppCard>

          {match ? (
            <AppCard className="gap-2 border-success">
              <View className="min-h-12 flex-row items-center gap-2">
                <MaterialCommunityIcons name="check-circle-outline" size={20} color={palette.success} />
                <Badge label="Match found" tone="success" dot />
              </View>
              <Text className="text-title font-bold text-foreground">{match.product.name}</Text>
              <Text className="text-body text-muted-foreground">
                {match.variant.name} · SKU {match.variant.sku}
              </Text>
              <Text className="text-price font-bold tabular-nums text-foreground">
                {formatMoney(match.product.priceMinor + match.variant.priceDeltaMinor, locale)}
              </Text>
            </AppCard>
          ) : sku.trim() ? (
            <EmptyState
              title="No variant with that SKU"
              description="Try another code or scan the product label again."
              icon={<MaterialCommunityIcons name="barcode-off" size={40} color={palette.mutedForeground} />}
            />
          ) : (
            <EmptyState
              title="Look up a product"
              description="Type a variant SKU or scan a barcode to see its name and current price."
              icon={<MaterialCommunityIcons name="magnify" size={40} color={palette.mutedForeground} />}
            />
          )}
        </ScrollView>
      ) : null}

      <BottomSheet
        visible={scanning}
        onClose={() => setScanning(false)}
        title="Scan a product barcode"
        accessibilityLabel="Barcode lookup scanner"
        snapPoints={["65%"]}
      >
        {scanning ? (
          <BarCodeScanner
            onScan={(code) => {
              haptic("success");
              setSku(code);
              setScanning(false);
            }}
          />
        ) : null}
      </BottomSheet>
    </View>
  );
}
