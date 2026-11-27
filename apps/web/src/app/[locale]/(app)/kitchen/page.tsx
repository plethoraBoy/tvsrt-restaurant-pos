"use client";

import KitchenBoard from "@/components/kitchen/KitchenBoard";
import { useAuthStore } from "@/store/authStore";

export default function KitchenPage() {
  const branchId = useAuthStore((state) => state.user?.branchId);
  return <KitchenBoard key={branchId} branchId={branchId} />;
}
