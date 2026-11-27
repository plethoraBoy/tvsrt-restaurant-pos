import type { HTMLAttributes } from "react";
import { Card } from "@restaurant-pos/ui";
import { cn } from "@/lib/cn";

export const summaryCardClass = "space-y-1 p-4 text-sm";

export function SummaryCard({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <Card className={cn(summaryCardClass, className)} {...props} />;
}
