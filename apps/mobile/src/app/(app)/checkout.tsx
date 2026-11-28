import { useRouter } from "expo-router";
import { CheckoutScreen } from "@/features/checkout";

/** Standalone checkout route (the Sell screen also hosts it inline). */
export default function CheckoutRoute() {
  const router = useRouter();
  return <CheckoutScreen onBack={() => router.back()} />;
}
