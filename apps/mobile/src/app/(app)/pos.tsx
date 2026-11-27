import { MaterialCommunityIcons } from "@expo/vector-icons";
import { FlashList, type ListRenderItem } from "@shopify/flash-list";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, Text, useWindowDimensions, View } from "react-native";
import {
  AppInput,
  Badge,
  BottomSheet,
  Button,
  Chip,
  ConfirmationDialog,
  EmptyState,
  NumericKeypad,
  PressableScale,
  ProductCard,
  SearchBar,
  SkeletonCard,
  StatusBadge,
  ToastProvider,
  useToast,
} from "@/components/design-system";
import {
  BarCodeScanner,
  CartPanel,
  CartSummaryBar,
  calculateSellTotals,
  cartPresentationForWidth,
  parseMoneyInputToMinor,
  productColumnsForWidth,
  toCartLine,
  useSellCategories,
  useSellProducts,
  useSellUiStore,
} from "@/features/sell";
import { CheckoutScreen } from "@/features/checkout";
import { OfflineQueueBridge } from "@/features/offline";
import {
  filterProducts,
  findVariantBySku,
  type SellCategory,
  type SellProduct,
  type SellVariant,
} from "@/lib/api/products";
import { friendlyApiMessage } from "@/lib/api/errors";
import { formatMoney } from "@/lib/money";
import { useAccess } from "@/providers/AccessProvider";
import { useLocale } from "@/providers/LocaleProvider";
import { useSessionStore } from "@/store/session";
import { useCartStore } from "@/stores/cart";
import { useResolvedPalette } from "@/theme/useResolvedPalette";

const ALL_CATEGORY = "all";
const SHEET_SNAPS = { cart: ["92%"], scan: ["85%"], detail: ["55%"], discount: ["58%"] };

type DiscountTarget = { kind: "line"; key: string } | { kind: "bill" };

function minorToInput(minor: number): string {
  return minor > 0 ? (minor / 100).toFixed(2) : "";
}

/** Product-grid skeleton: same tile shape as the real grid, virtualized. */
const SkeletonGrid = memo(function SkeletonGrid({ columns }: { columns: 2 | 3 | 4 }) {
  const tiles = useMemo(() => Array.from({ length: 9 }, (_, index) => index), []);
  const renderTile = useCallback(({ item }: { item: number }) => <SkeletonCard key={item} />, []);
  const keyExtractor = useCallback((index: number) => String(index), []);
  return (
    <FlashList
      className="min-h-0 flex-1"
      data={tiles}
      keyExtractor={keyExtractor}
      renderItem={renderTile}
      numColumns={columns}
      scrollEnabled={false}
      accessibilityLabel="Loading products"
    />
  );
});

/** The Sell screen itself; wrapped in the design-system toast provider below. */
function SellScreen() {
  const toast = useToast();
  const { locale } = useLocale();
  const palette = useResolvedPalette();
  const { can } = useAccess();
  const { width } = useWindowDimensions();
  const columns = productColumnsForWidth(width);
  const presentation = cartPresentationForWidth(width);

  const connectionStatus = useSessionStore((state) => state.connectionStatus);
  const productsQuery = useSellProducts();
  const categoriesQuery = useSellCategories();

  const cart = useCartStore();
  const changeQuantity = useCartStore((state) => state.changeQuantity);
  const removeLine = useCartStore((state) => state.removeLine);
  const setCharge = useCartStore((state) => state.setCharge);
  const setCartOpen = useSellUiStore((state) => state.setCartOpen);
  const setScannerOpen = useSellUiStore((state) => state.setScannerOpen);
  const setPendingRemoveKey = useSellUiStore((state) => state.setPendingRemoveKey);
  const setLineDiscount = useSellUiStore((state) => state.setLineDiscount);
  const clearLineDiscount = useSellUiStore((state) => state.clearLineDiscount);
  const cartOpen = useSellUiStore((state) => state.cartOpen);
  const scannerOpen = useSellUiStore((state) => state.scannerOpen);
  const pendingRemoveKey = useSellUiStore((state) => state.pendingRemoveKey);
  const lineDiscounts = useSellUiStore((state) => state.lineDiscounts);
  const serverTotals = useSellUiStore((state) => state.serverTotals);

  const [categoryId, setCategoryId] = useState(ALL_CATEGORY);
  const [search, setSearch] = useState("");
  const [detailProduct, setDetailProduct] = useState<SellProduct | null>(null);
  const [discountTarget, setDiscountTarget] = useState<DiscountTarget | null>(null);
  const [discountDraft, setDiscountDraft] = useState("");
  const [stage, setStage] = useState<"sell" | "checkout">("sell");

  const products = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);
  const categories = useMemo<SellCategory[]>(
    () =>
      (categoriesQuery.data ?? [])
        .filter((category) => category.active)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [categoriesQuery.data],
  );
  const categoryOptions = useMemo(
    () => [{ id: ALL_CATEGORY, name: "All" }, ...categories],
    [categories],
  );
  const visibleProducts = useMemo(
    () => filterProducts(products, { categoryId, query: search }),
    [products, categoryId, search],
  );
  const totals = useMemo(
    () =>
      calculateSellTotals({
        lines: cart.lines,
        billDiscountMinor: cart.charges.orderDiscountMinor,
        lineDiscounts,
        serverTotals,
      }),
    [cart.lines, cart.charges.orderDiscountMinor, lineDiscounts, serverTotals],
  );
  const canApplyDiscount = can("settings.manage");
  const pendingRemoveLine = cart.lines.find((line) => line.key === pendingRemoveKey) ?? null;

  useEffect(() => {
    if (presentation === "panel") setCartOpen(false);
  }, [presentation, setCartOpen]);

  const addProduct = useCallback(
    (product: SellProduct, variant: SellVariant | null = null) => {
      // Zustand applies the line immediately; persistence happens in the store.
      void useCartStore.getState().addLine(toCartLine(product, variant, 1));
      toast.success(`${product.name} added to cart`);
    },
    [toast],
  );

  const handleQuickAdd = useCallback(
    (id: string) => {
      const product = products.find((entry) => entry.id === id);
      if (product) addProduct(product);
    },
    [addProduct, products],
  );
  const handleProductPress = useCallback(
    (id: string) => setDetailProduct(products.find((entry) => entry.id === id) ?? null),
    [products],
  );
  const handleScan = useCallback(
    (code: string) => {
      setScannerOpen(false);
      const match = findVariantBySku(products, code);
      if (!match) {
        toast.error(`No product found for code ${code}`);
        return;
      }
      addProduct(match.product, match.variant);
    },
    [addProduct, products, setScannerOpen, toast],
  );

  const handleIncrease = useCallback((key: string) => void changeQuantity(key, 1), [changeQuantity]);
  const handleDecrease = useCallback((key: string) => void changeQuantity(key, -1), [changeQuantity]);
  const handleRemoveRequest = useCallback((key: string) => setPendingRemoveKey(key), [setPendingRemoveKey]);
  const handleConfirmRemove = useCallback(() => {
    if (!pendingRemoveKey) return;
    void removeLine(pendingRemoveKey);
    clearLineDiscount(pendingRemoveKey);
    setPendingRemoveKey(null);
  }, [clearLineDiscount, pendingRemoveKey, removeLine, setPendingRemoveKey]);

  const openLineDiscount = useCallback(
    (key: string) => {
      setDiscountTarget({ kind: "line", key });
      setDiscountDraft(minorToInput(lineDiscounts[key] ?? 0));
    },
    [lineDiscounts],
  );
  const openBillDiscount = useCallback(() => {
    setDiscountTarget({ kind: "bill" });
    setDiscountDraft(minorToInput(cart.charges.orderDiscountMinor));
  }, [cart.charges.orderDiscountMinor]);
  const applyDiscount = useCallback(() => {
    if (!discountTarget) return;
    // Text is rupees; the store only ever receives integer minor units.
    const minor = parseMoneyInputToMinor(discountDraft);
    if (discountTarget.kind === "bill") void setCharge("orderDiscountMinor", minor);
    else setLineDiscount(discountTarget.key, minor);
    setDiscountTarget(null);
    toast.success("Discount applied");
  }, [discountDraft, discountTarget, setCharge, setLineDiscount, toast]);
  const clearDiscount = useCallback(() => {
    if (!discountTarget) return;
    if (discountTarget.kind === "bill") void setCharge("orderDiscountMinor", 0);
    else clearLineDiscount(discountTarget.key);
    setDiscountTarget(null);
    toast.show("Discount cleared", "info");
  }, [clearLineDiscount, discountTarget, setCharge, toast]);

  const handleHold = useCallback(() => {
    if (cart.hold()) toast.show("Bill held. Resume it any time from the cart.", "info");
  }, [cart, toast]);
  const handleResume = useCallback(() => {
    if (cart.resume()) toast.success("Held bill restored");
  }, [cart, toast]);
  const handleClear = useCallback(() => {
    void cart.clear();
    useSellUiStore.getState().reset();
    toast.show("Bill cleared", "info");
  }, [cart, toast]);
  const handleCartPress = useCallback(() => {
    if (presentation === "sheet") setCartOpen(true);
  }, [presentation, setCartOpen]);
  const handleCheckout = useCallback(() => setStage("checkout"), []);

  const renderProduct = useCallback<ListRenderItem<SellProduct>>(
    ({ item }) => (
      <View className="p-1">
        <ProductCard
          id={item.id}
          name={item.name}
          priceMinor={item.priceMinor}
          description={item.description ?? undefined}
          imageUri={item.imageUri}
          badge={item.badge}
          soldOut={!item.available}
          onPress={handleProductPress}
          onQuickAdd={handleQuickAdd}
        />
      </View>
    ),
    [handleProductPress, handleQuickAdd],
  );
  const productKeyExtractor = useCallback((product: SellProduct) => product.id, []);

  const emptyState = useMemo(
    () => (
      <EmptyState
        title="No products found"
        description={
          search || categoryId !== ALL_CATEGORY
            ? "Try a different search or category."
            : "Products appear here as soon as they are added to the menu."
        }
        actionLabel={search || categoryId !== ALL_CATEGORY ? "Clear filters" : "Refresh"}
        onAction={() => {
          if (search || categoryId !== ALL_CATEGORY) {
            setSearch("");
            setCategoryId(ALL_CATEGORY);
          } else {
            void productsQuery.refetch();
          }
        }}
        icon={<MaterialCommunityIcons name="silverware-fork-knife" size={40} color={palette.mutedForeground} />}
      />
    ),
    [categoryId, palette.mutedForeground, productsQuery, search],
  );
  const errorState = useMemo(
    () => (
      <EmptyState
        title="Couldn't load the menu"
        description={friendlyApiMessage(productsQuery.error)}
        actionLabel="Retry"
        onAction={() => void productsQuery.refetch()}
        tone="danger"
        icon={<MaterialCommunityIcons name="alert-circle-outline" size={40} color={palette.danger} />}
      />
    ),
    [palette.danger, productsQuery],
  );

  // The shell owns tab navigation, so checkout is a stage inside Sell rather
  // than a router push that the shell would ignore.
  if (stage === "checkout") {
    return <CheckoutScreen onBack={() => setStage("sell")} />;
  }

  const cartPanel = (
    <CartPanel
      lines={cart.lines}
      totals={totals}
      lineDiscounts={lineDiscounts}
      canApplyDiscount={canApplyDiscount}
      billDiscountMinor={cart.charges.orderDiscountMinor}
      customerName={cart.customerName ?? null}
      held={cart.held !== null}
      locale={locale}
      onIncrease={handleIncrease}
      onDecrease={handleDecrease}
      onRemove={handleRemoveRequest}
      onLineDiscount={openLineDiscount}
      onBillDiscount={openBillDiscount}
      onHold={handleHold}
      onResume={handleResume}
      onClear={handleClear}
      onCheckout={handleCheckout}
    />
  );

  return (
    <View className="flex-1 bg-background">
      {cart.held ? (
        <View className="mx-4 mt-3 min-h-12 flex-row items-center gap-2 rounded-xl border border-warning bg-surface px-3 py-2">
          <MaterialCommunityIcons name="pause-circle-outline" size={18} color={palette.warning} />
          <Text className="min-w-0 flex-1 text-label text-foreground">A bill is on hold.</Text>
          <Button label="Resume" size="sm" onPress={handleResume} />
        </View>
      ) : null}

      {connectionStatus === "offline" ? (
        <View
          className="mx-4 mt-3 min-h-12 flex-row items-center gap-2 rounded-xl border border-warning bg-surface px-3 py-2"
          accessibilityRole="alert"
          accessibilityLabel="Offline menu notice"
        >
          <MaterialCommunityIcons name="wifi-off" size={18} color={palette.warning} />
          <Text className="min-w-0 flex-1 text-label text-foreground">Offline. The menu may be out of date.</Text>
          <StatusBadge status="offline" compact />
        </View>
      ) : null}

      <View className="min-h-0 flex-1 flex-row">
        {presentation === "panel" ? (
          <View
            className="w-40 shrink-0 gap-2 border-r border-border bg-surface px-3 py-3"
            accessibilityRole="navigation"
            accessibilityLabel="Product categories"
          >
            <Text className="text-caption font-semibold text-muted-foreground" accessibilityRole="header">
              Categories
            </Text>
            <ScrollView className="min-h-0 flex-1" showsVerticalScrollIndicator={false}>
              <View className="gap-2">
                {categoryOptions.map((category) => (
                  <Chip
                    key={category.id}
                    label={category.name}
                    selected={categoryId === category.id}
                    onPress={() => setCategoryId(category.id)}
                    accessibilityLabel={`Category ${category.name}`}
                  />
                ))}
              </View>
            </ScrollView>
          </View>
        ) : null}

        <View className="min-h-0 min-w-0 flex-1">
          {presentation === "sheet" ? (
            <View className="gap-3 px-4 pt-3">
              <View className="flex-row items-center gap-2">
                <View className="min-w-0 flex-1">
                  <SearchBar
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Search products"
                    accessibilityLabel="Search products"
                  />
                </View>
                <PressableScale
                  onPress={() => setScannerOpen(true)}
                  haptic="selection"
                  accessibilityRole="button"
                  accessibilityLabel="Scan barcode"
                  className="h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-surface"
                >
                  <MaterialCommunityIcons name="barcode-scan" size={20} color={palette.foreground} />
                </PressableScale>
                <PressableScale
                  onPress={() => void productsQuery.refetch()}
                  haptic="selection"
                  accessibilityRole="button"
                  accessibilityLabel="Refresh products"
                  className="h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-surface"
                >
                  <MaterialCommunityIcons name="refresh" size={20} color={palette.foreground} />
                </PressableScale>
              </View>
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
          ) : (
            <View className="flex-row items-center gap-2 px-6 pt-3">
              <View className="min-w-0 flex-1">
                <SearchBar
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search products"
                  accessibilityLabel="Search products"
                />
              </View>
              <PressableScale
                onPress={() => setScannerOpen(true)}
                haptic="selection"
                accessibilityRole="button"
                accessibilityLabel="Scan barcode"
                className="h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-surface"
              >
                <MaterialCommunityIcons name="barcode-scan" size={20} color={palette.foreground} />
              </PressableScale>
              <PressableScale
                onPress={() => void productsQuery.refetch()}
                haptic="selection"
                accessibilityRole="button"
                accessibilityLabel="Refresh products"
                className="h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-surface"
              >
                <MaterialCommunityIcons name="refresh" size={20} color={palette.foreground} />
              </PressableScale>
            </View>
          )}

          <View className="min-h-0 flex-1 px-4 pt-3 md:px-6">
            {productsQuery.isPending ? (
              <SkeletonGrid columns={columns} />
            ) : productsQuery.isError ? (
              errorState
            ) : (
              <FlashList
                className="min-h-0 flex-1"
                data={visibleProducts}
                keyExtractor={productKeyExtractor}
                renderItem={renderProduct}
                numColumns={columns}
                drawDistance={300}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                ListEmptyComponent={emptyState}
                ListFooterComponent={<View className="h-32 md:h-8" />}
              />
            )}
          </View>
        </View>

        {presentation === "panel" ? (
          <View
            className="min-w-[320px] w-[34%] max-w-[440px] shrink-0 border-l border-border bg-surface px-4 py-3"
            accessibilityRole="complementary"
            accessibilityLabel="Cart panel"
          >
            {cartPanel}
          </View>
        ) : null}
      </View>

      <CartSummaryBar
        itemCount={totals.itemCount}
        totalMinor={totals.totalMinor}
        held={cart.held !== null}
        locale={locale}
        onPress={handleCartPress}
        onCheckout={handleCheckout}
      />

      {/* Phone cart: the tablet keeps the same body in the persistent pane. */}
      <BottomSheet
        visible={presentation === "sheet" && cartOpen}
        onClose={() => setCartOpen(false)}
        title="Cart"
        snapPoints={SHEET_SNAPS.cart}
        accessibilityLabel="Cart sheet"
      >
        {cartPanel}
      </BottomSheet>

      {/* Barcode scanner: mounted only while open so the camera is released */}
      <BottomSheet
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        title="Scan a barcode"
        snapPoints={SHEET_SNAPS.scan}
        accessibilityLabel="Barcode scanner sheet"
      >
        <Text className="text-body text-muted-foreground">
          Point the camera at a product code (QR, EAN, UPC or Code 128). The sheet closes on a scan.
        </Text>
        {scannerOpen ? <BarCodeScanner onScan={handleScan} /> : null}
      </BottomSheet>

      {/* Product detail */}
      <BottomSheet
        visible={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        title={detailProduct?.name ?? "Product"}
        snapPoints={SHEET_SNAPS.detail}
        accessibilityLabel="Product details"
      >
        {detailProduct ? (
          <View className="flex-1 gap-3">
            <Text className="text-price font-bold tabular-nums text-foreground" accessibilityRole="text">
              {formatMoney(detailProduct.priceMinor, locale)}
            </Text>
            {detailProduct.description ? (
              <Text className="text-body text-muted-foreground" numberOfLines={4}>
                {detailProduct.description}
              </Text>
            ) : null}
            {!detailProduct.available ? (
              <Badge label="Sold out" tone="danger" dot accessibilityLabel="This product is sold out" />
            ) : null}
            <Button
              label={`Add to cart · ${formatMoney(detailProduct.priceMinor, locale)}`}
              disabled={!detailProduct.available}
              onPress={() => {
                addProduct(detailProduct);
                setDetailProduct(null);
              }}
            />
          </View>
        ) : null}
      </BottomSheet>

      {/* Line or bill discount entry */}
      <BottomSheet
        visible={Boolean(discountTarget)}
        onClose={() => setDiscountTarget(null)}
        title={discountTarget?.kind === "bill" ? "Bill discount" : "Line discount"}
        snapPoints={SHEET_SNAPS.discount}
        accessibilityLabel="Discount sheet"
      >
        <AppInput
          label="Discount amount"
          value={discountDraft}
          onChangeText={setDiscountDraft}
          placeholder="0.00"
          keyboardType="decimal-pad"
          accessibilityLabel="Discount amount in rupees"
          helperText="Enter rupees; the cart stores integer minor units."
        />
        <NumericKeypad value={discountDraft} onChange={setDiscountDraft} label="Discount amount" />
        <View className="flex-row gap-2">
          <View className="min-w-32 flex-1">
            <Button label="Apply" onPress={applyDiscount} />
          </View>
          <View className="min-w-32 flex-1">
            <Button label="Clear" variant="secondary" onPress={clearDiscount} />
          </View>
        </View>
      </BottomSheet>

      {/* Destructive remove confirmation */}
      <ConfirmationDialog
        visible={Boolean(pendingRemoveKey)}
        title="Remove item?"
        description={pendingRemoveLine ? `Remove ${pendingRemoveLine.name} from this bill?` : "Remove this line?"}
        confirmLabel="Remove"
        cancelLabel="Cancel"
        tone="danger"
        onConfirm={handleConfirmRemove}
        onCancel={() => setPendingRemoveKey(null)}
      />
    </View>
  );
}

export default function PosScreen() {
  return (
    <ToastProvider>
      <OfflineQueueBridge />
      <SellScreen />
    </ToastProvider>
  );
}
