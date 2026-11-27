"use client";

import { Skeleton } from "@restaurant-pos/ui";
import { cn } from "@/lib/cn";

/** Shown while the code-split POS terminal chunk is downloading. */
export default function PosTerminalSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn("flex min-h-dvh w-full flex-col gap-3 overflow-hidden p-4", className)}
      role="status"
      aria-label="Loading point of sale"
    >
      <div className="flex shrink-0 items-center gap-3">
        <Skeleton className="size-10 shrink-0 rounded-[var(--radius-md)]" aria-hidden />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-4 w-40 max-w-full" aria-hidden />
          <Skeleton className="h-3 w-56 max-w-full" aria-hidden />
        </div>
        <Skeleton className="size-11 shrink-0" aria-hidden />
      </div>
      <Skeleton className="h-16 w-full shrink-0 rounded-[var(--radius-md)]" aria-hidden />
      <div className="grid min-h-0 flex-1 gap-2 overflow-hidden lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-2">
          <Skeleton className="h-10 w-full" aria-hidden />
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="h-24 rounded-[var(--radius-md)]" aria-hidden />
            ))}
          </div>
        </div>
        <Skeleton className="hidden h-full rounded-[var(--radius-md)] lg:block" aria-hidden />
      </div>
      <span className="sr-only">Loading point of sale</span>
    </div>
  );
}
