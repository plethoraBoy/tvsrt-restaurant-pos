import { useEffect } from "react";
import { useSellUiStore } from "@/features/sell";
import PosScreen from "../../app/(app)/pos";

/** Cart tab: reuses the Sell screen and opens its cart sheet immediately. */
export function CartScreen() {
  const setCartOpen = useSellUiStore((state) => state.setCartOpen);

  useEffect(() => {
    setCartOpen(true);
    return () => setCartOpen(false);
  }, [setCartOpen]);

  return <PosScreen />;
}
