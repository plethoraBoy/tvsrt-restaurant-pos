import { useRouter } from "expo-router";
import { ToastProvider } from "@/components/design-system";
import { CheckoutScreen } from "@/features/checkout";

/** Standalone checkout route (the Sell screen also hosts it inline). */
export default function CheckoutRoute() {
  const router = useRouter();
  return (
    <ToastProvider>
      <CheckoutScreen onBack={() => router.back()} />
    </ToastProvider>
  );
}
