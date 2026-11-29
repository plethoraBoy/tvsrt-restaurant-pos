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
  Chip,
  EmptyState,
  Skeleton,
  Tabs,
  haptic,
} from "@/components/design-system";
import { BarCodeScanner } from "@/features/sell/BarCodeScanner";
import { useSellCategories } from "@/features/sell/hooks";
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

/** Menu ledger row: identity and variant count on the left, price and availability on the right. */
const ProductRow = memo(function ProductRow({ item, locale }: { item: SellProduct; locale: Locale }) {
  return (
    <View
      className="min-h-12 w-full flex-row items-center justify-between gap-3 border-b border-border py-2"
      accessibilityRole="none"
      accessibilityLabel={`${item.name}, ${formatMoney(item.priceMinor, locale)}, ${item.available ? "available" : "unavailable"}`}
    >
      <View className="min-w-0 flex-1 gap-0.5">
        <Text className="text-label font-semibold text-foreground" numberOfLines={1}>
          {item.name}
        </Text>
        <Text className="text-micro text-muted-foreground" numberOfLines={1}>
          {item.variants.length} {item.variants.length === 1 ? "variant" : "variants"}
          {item.variants.some((variant) => variant.sku) ? " · SKU labels enabled" : ""}
        </Text>
      </View>
      <View className="shrink-0 flex-row items-center gap-2">
        <Text className="text-total font-semibold tabular-nums text-foreground">
          {formatMoney(item.priceMinor, locale)}
        </Text>
        <Badge label={item.available ? "Available" : "Unavailable"} tone={item.available ? "success" : "warning"} />
      </View>
    </View>
  );
});

/** Ingredient stock ledger row: quantity is a count, never money. */
const StockRowItem = memo(function StockRowItem({ item, locale }: { item: StockRow; locale: Locale }) {
  return (
    <View
      className="min-h-12 w-full flex-row items-center justify-between gap-3 border-b border-border py-2"
      accessibilityRole="none"
      accessibilityLabel={`${item.name}, ${formatQuantity(item.quantity, locale)} ${item.unit ?? ""} in stock`}
    >
      <View className="min-w-0 flex-1 gap-0.5">
        <Text className="text-label font-semibold text-foreground" numberOfLines={1}>
          {item.name}
        </Text>
        <Text className="text-micro text-muted-foreground" numberOfLines={1}>
          Minimum {formatQuantity(item.minStock, locale)} {item.unit ?? ""}
        </Text>
      </View>
      <View className="shrink-0 flex-row items-center gap-2">
        <Text className="text-total font-semibold tabular-nums text-foreground">
          {formatQuantity(item.quantity, locale)} {item.unit ?? ""}
        </Text>
        {item.lowStock ? <Badge label="Low stock" tone="warning" dot /> : null}
      </View>
    </View>
  );
});

/** Two-line placeholder matching both virtualized ledger rows. */
function ListSkeleton() {
  return (
    <View className="min-h-12 gap-2 border-b border-border py-2">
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
  const categoriesQuery = useSellCategories();
  const stockQuery = useIngredientStock();
  const [section, setSection] = useState<Section>("items");
  const [categoryId, setCategoryId] = useState("all");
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
  const categoryOptions = useMemo(
    () => [
      { id: "all", name: "All" },
      ...(categoriesQuery.data ?? []).filter((category) => category.active),
    ],
    [categoriesQuery.data],
  );
  const visibleProducts = useMemo(
    () => (categoryId === "all" ? products : products.filter((item) => item.categoryId === categoryId)),
    [categoryId, products],
  );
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
      <View className="shrink-0 gap-2 border-b border-border px-3 pb-3 pt-3 md:px-4">
        <View className="gap-0.5">
          <Text className="text-eyebrow font-semibold uppercase text-primary">Catalog workbench</Text>
          <Text className="text-section font-semibold text-foreground">Products & stock</Text>
          <Text className="text-micro text-muted-foreground">Menu prices, ingredient levels and SKU lookup</Text>
        </View>
        <Tabs options={sections} value={active} onChange={(value) => setSection(value)} label="Product sections" />
      </View>

      {active === "items" ? (
        <>
          <View className="shrink-0 gap-2 border-b border-border px-3 pb-2 pt-2 md:px-4">
            <Text className="text-micro text-muted-foreground" accessibilityRole="header">Categories</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="flex-row gap-2"
              accessibilityRole="tablist"
              accessibilityLabel="Product categories"
            >
              {categoryOptions.map((category) => (
                <Chip
                  key={category.id}
                  label={category.name}
                  selected={categoryId === category.id}
                  onPress={() => setCategoryId(category.id)}
                  accessibilityLabel={`Category ${category.name}`}
                />
              ))}
            </ScrollView>
          </View>
          <View className="min-h-0 flex-1 px-3 md:px-4">
            <FlashList
              data={visibleProducts}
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
                <Text className="mb-2 text-micro text-muted-foreground">
                  {visibleProducts.length} items
                  {categoryId !== "all" ? ` in ${categoryOptions.find((category) => category.id === categoryId)?.name ?? "category"}` : ""}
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
        </>
      ) : null}

      {active === "ingredients" ? (
        <View className="min-h-0 flex-1 px-3 md:px-4">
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
                  {stockRows.length} ingredient records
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
          contentContainerClassName="mx-auto w-full max-w-content gap-3 px-3 pb-8 pt-2 md:px-4"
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
              <Text className="text-title font-semibold text-foreground">{match.product.name}</Text>
              <Text className="text-body text-muted-foreground">
                {match.variant.name} · SKU {match.variant.sku}
              </Text>
              <Text className="text-price font-semibold tabular-nums text-foreground">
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
